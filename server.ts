import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import * as mammoth from 'mammoth';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please verify your secret in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403/.test(raw)) {
    return {
      status: 403,
      message: 'API key was rejected by Gemini. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message: 'Gemini quota limit reached. Wait a moment and retry, or check billing tier in Settings > Secrets.',
    };
  }
  if (/GEMINI_API_KEY is not configured/.test(raw)) {
    return { status: 500, message: raw };
  }
  return { status: 502, message: `Gemini request failed: ${raw.slice(0, 260)}` };
}

function extractUrlsFromText(text: string): string[] {
  const regex = /\b(?:https?:\/\/|www\.)[^\s<>()[\]{}"'`,;]+/gi;
  const matches = text.match(regex) || [];
  const seen = new Set<string>();
  const results: string[] = [];
  for (const raw of matches) {
    const trimmed = raw.replace(/[.)]+$/, '');
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(normalized);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        if (!seen.has(parsed.href)) {
          seen.add(parsed.href);
          results.push(parsed.href);
        }
      }
    } catch {
      // Ignore malformed URLs
    }
  }
  return results.slice(0, 12);
}

function extractEmailsFromText(text: string): string[] {
  const matches = text.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g) || [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of matches) {
    const lower = m.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      out.push(m);
    }
  }
  return out;
}

// SSRF protection helpers
function isPrivateOrReservedIPv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && (b === 168 || b === 0)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  return false;
}

function isPrivateOrReservedIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true;
  if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('ff')) return true;
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) return isPrivateOrReservedIPv4(mapped);
  }
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === 'metadata.google.internal' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIPv4(lower)) return isPrivateOrReservedIPv4(lower);
  if (net.isIPv6(lower)) return isPrivateOrReservedIPv6(lower);
  return false;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https links can be verified');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Links containing embedded credentials are blocked');
  }
  const hostname = parsed.hostname;
  if (isBlockedHostname(hostname)) {
    throw new Error('Internal or private network addresses are not permitted');
  }
  if (!net.isIP(hostname)) {
    const records = await dns.lookup(hostname, { all: true, verbatim: true });
    if (!records.length) throw new Error('Domain could not be resolved');
    for (const rec of records) {
      if (rec.family === 4 && isPrivateOrReservedIPv4(rec.address)) {
        throw new Error('Domain resolves to a private IP address');
      }
      if (rec.family === 6 && isPrivateOrReservedIPv6(rec.address)) {
        throw new Error('Domain resolves to a private IPv6 address');
      }
    }
  }
  return parsed;
}

function extractTitleFromHtml(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return '';
  return match[1]
    .replace(/\s+/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim()
    .slice(0, 120);
}

async function safeFetchWithRedirects(startUrl: string, maxRedirects = 2) {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const response = await fetch(safeUrl.href, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(5500),
      headers: {
        'User-Agent': 'SkillSaboot-LinkVerifier/1.0 (+evidence-check)',
        Accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
      },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location || hop === maxRedirects) return { response, finalUrl: safeUrl.href };
      currentUrl = new URL(location, safeUrl.href).href;
      continue;
    }
    return { response, finalUrl: safeUrl.href };
  }
  throw new Error('Too many redirects');
}

async function readSnippet(response: globalThis.Response, maxBytes = 65536): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let total = 0;
  let text = '';
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      total += value.byteLength;
      text += decoder.decode(value, { stream: true });
    }
    await reader.cancel().catch(() => {});
  } catch {
    // Ignore abort after snippet cap
  }
  return text;
}

async function verifySingleUrl(rawUrl: string) {
  const checkedAt = new Date().toISOString();
  const candidateHref = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
  let parsed: URL;
  try {
    parsed = await assertSafePublicUrl(candidateHref);
  } catch (err) {
    return {
      url: rawUrl,
      normalizedUrl: candidateHref,
      verificationStatus: 'broken' as const,
      statusCode: null,
      statusLabel: err instanceof Error ? err.message : 'Invalid URL',
      pageTitle: '',
      signalSummary: 'Blocked or invalid URL before request was sent.',
      checkedAt,
    };
  }

  if (parsed.hostname === 'github.com' || parsed.hostname === 'www.github.com') {
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length === 1 && /^[A-Za-z0-9-]+$/.test(parts[0])) {
      try {
        const ghRes = await fetch(`https://api.github.com/users/${encodeURIComponent(parts[0])}`, {
          signal: AbortSignal.timeout(4500),
          headers: {
            'User-Agent': 'SkillSaboot-LinkVerifier/1.0',
            Accept: 'application/vnd.github+json',
          },
        });
        if (ghRes.ok) {
          const data = (await ghRes.json()) as {
            login?: string;
            name?: string;
            public_repos?: number;
            followers?: number;
            bio?: string;
          };
          return {
            url: rawUrl,
            normalizedUrl: parsed.href,
            verificationStatus: 'verified' as const,
            statusCode: ghRes.status,
            statusLabel: 'HTTP 200 · GitHub Profile Verified',
            pageTitle: `${data.name || data.login} (@${data.login})`,
            signalSummary: `${data.public_repos ?? 0} public repos · ${data.followers ?? 0} followers${data.bio ? ` · ${data.bio.slice(0, 70)}` : ''}`,
            checkedAt,
          };
        }
        if (ghRes.status === 404) {
          return {
            url: rawUrl,
            normalizedUrl: parsed.href,
            verificationStatus: 'broken' as const,
            statusCode: 404,
            statusLabel: 'HTTP 404 · Profile Not Found',
            pageTitle: '',
            signalSummary: 'GitHub returned 404 for this username.',
            checkedAt,
          };
        }
      } catch {
        // Fall through
      }
    } else if (parts.length >= 2 && /^[A-Za-z0-9_.-]+$/.test(parts[0]) && /^[A-Za-z0-9_.-]+$/.test(parts[1])) {
      try {
        const repoName = parts[1].replace(/\.git$/i, '');
        const ghRes = await fetch(
          `https://api.github.com/repos/${encodeURIComponent(parts[0])}/${encodeURIComponent(repoName)}`,
          {
            signal: AbortSignal.timeout(4500),
            headers: {
              'User-Agent': 'SkillSaboot-LinkVerifier/1.0',
              Accept: 'application/vnd.github+json',
            },
          }
        );
        if (ghRes.ok) {
          const repo = (await ghRes.json()) as {
            full_name?: string;
            stargazers_count?: number;
            language?: string;
            pushed_at?: string;
          };
          const pushed = repo.pushed_at ? new Date(repo.pushed_at).toISOString().slice(0, 10) : 'unknown';
          return {
            url: rawUrl,
            normalizedUrl: parsed.href,
            verificationStatus: 'verified' as const,
            statusCode: ghRes.status,
            statusLabel: 'HTTP 200 · Repository Verified',
            pageTitle: repo.full_name || `${parts[0]}/${repoName}`,
            signalSummary: `${repo.language || 'Code'} · ${repo.stargazers_count ?? 0} stars · Last push ${pushed}`,
            checkedAt,
          };
        }
      } catch {
        // Fall through
      }
    }
  }

  try {
    const { response, finalUrl } = await safeFetchWithRedirects(parsed.href, 2);
    const contentType = response.headers.get('content-type') || '';
    const snippet = contentType.includes('text/html') ? await readSnippet(response) : '';
    const pageTitle = snippet ? extractTitleFromHtml(snippet) : '';

    if (response.ok) {
      return {
        url: rawUrl,
        normalizedUrl: finalUrl,
        verificationStatus: 'verified' as const,
        statusCode: response.status,
        statusLabel: `HTTP ${response.status} · Reachable`,
        pageTitle,
        signalSummary: pageTitle
          ? `Live page loaded (${parsed.hostname}).`
          : `Responded with HTTP ${response.status} (${contentType.split(';')[0] || 'document'}).`,
        checkedAt,
      };
    }

    if ([401, 403, 405, 429, 999].includes(response.status)) {
      return {
        url: rawUrl,
        normalizedUrl: finalUrl,
        verificationStatus: 'warning' as const,
        statusCode: response.status,
        statusLabel: `HTTP ${response.status} · Access Restricted`,
        pageTitle,
        signalSummary: 'Host blocks automated checks or requires login. Open manually to confirm.',
        checkedAt,
      };
    }

    return {
      url: rawUrl,
      normalizedUrl: finalUrl,
      verificationStatus: 'broken' as const,
      statusCode: response.status,
      statusLabel: `HTTP ${response.status} · Unavailable`,
      pageTitle,
      signalSummary: `Remote server returned error status ${response.status}.`,
      checkedAt,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Connection failed';
    const isTimeout = /timeout|abort/i.test(msg);
    return {
      url: rawUrl,
      normalizedUrl: parsed.href,
      verificationStatus: isTimeout ? ('warning' as const) : ('broken' as const),
      statusCode: null,
      statusLabel: isTimeout ? 'Timed Out' : 'Unreachable',
      pageTitle: '',
      signalSummary: isTimeout
        ? 'Site did not respond within 5.5s.'
        : `Could not reach host: ${msg.slice(0, 120)}`,
      checkedAt,
    };
  }
}

const SCREEN_JSON_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    email: { type: 'string' },
    location: { type: 'string' },
    currentRole: { type: 'string' },
    yearsExperience: { type: 'string' },
    summary: { type: 'string' },
    resumeExcerpt: { type: 'string' },
    projects: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          techStack: { type: 'string' },
          description: { type: 'string' },
        },
        required: ['name', 'techStack', 'description'],
      },
    },
    extractedLinks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          type: { type: 'string', enum: ['github', 'linkedin', 'portfolio', 'other'] },
          label: { type: 'string' },
        },
        required: ['url', 'type', 'label'],
      },
    },
    skillEvidence: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          skill: { type: 'string' },
          status: { type: 'string', enum: ['verified', 'partial', 'missing'] },
          evidenceQuote: { type: 'string' },
          context: { type: 'string' },
          estimatedYears: { type: 'string' },
        },
        required: ['skill', 'status', 'evidenceQuote', 'context'],
      },
    },
    highlights: { type: 'array', items: { type: 'string' } },
    gaps: { type: 'array', items: { type: 'string' } },
    rejectionReason: { type: 'string' },
    suggestedQuestions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          prompt: { type: 'string' },
          targetSkill: { type: 'string' },
          rationale: { type: 'string' },
          strongAnswerSignal: { type: 'string' },
        },
        required: ['prompt', 'targetSkill', 'rationale', 'strongAnswerSignal'],
      },
    },
  },
  required: [
    'name',
    'email',
    'location',
    'currentRole',
    'yearsExperience',
    'summary',
    'resumeExcerpt',
    'projects',
    'extractedLinks',
    'skillEvidence',
    'highlights',
    'gaps',
    'rejectionReason',
    'suggestedQuestions',
  ],
};

function normalizeScreenOutput(
  rawData: Record<string, any>,
  requiredSkills: Array<{ name: string; weight: number; required: boolean }>,
  regexUrls: string[],
  regexEmails: string[],
  fallbackText: string
) {
  const emailFromModel = typeof rawData.email === 'string' ? rawData.email.trim() : '';
  const email = emailFromModel && emailFromModel.includes('@') ? emailFromModel : regexEmails[0] || '';

  const seenUrls = new Set<string>((rawData.extractedLinks || []).map((l: { url: string }) => l.url));
  const mergedLinks = [...(rawData.extractedLinks || [])];
  for (const u of regexUrls) {
    if (!seenUrls.has(u)) {
      const lower = u.toLowerCase();
      const type = lower.includes('github.com')
        ? 'github'
        : lower.includes('linkedin.com')
          ? 'linkedin'
          : 'portfolio';
      mergedLinks.push({
        url: u,
        type,
        label: type === 'github' ? 'GitHub' : type === 'linkedin' ? 'LinkedIn' : 'Portfolio Link',
      });
    }
  }

  const evidenceByLower = new Map<string, any>();
  for (const item of rawData.skillEvidence || []) {
    evidenceByLower.set(String(item.skill).trim().toLowerCase(), item);
  }
  const normalizedEvidence = requiredSkills.map((rs) => {
    const match = evidenceByLower.get(rs.name.trim().toLowerCase());
    if (match) return { ...match, skill: rs.name };
    return {
      skill: rs.name,
      status: 'missing' as const,
      evidenceQuote: '',
      context: 'Not found in supplied resume.',
      estimatedYears: '',
    };
  });

  const resumeText = fallbackText || rawData.resumeExcerpt || '';
  return {
    ...rawData,
    email,
    resumeText,
    extractedLinks: mergedLinks.slice(0, 10),
    skillEvidence: normalizedEvidence,
    projects: Array.isArray(rawData.projects) ? rawData.projects.slice(0, 6) : [],
    suggestedQuestions: Array.isArray(rawData.suggestedQuestions)
      ? rawData.suggestedQuestions.slice(0, 4)
      : [],
  };
}

// Schemas
const skillSchema = z.object({
  name: z.string().min(1).max(80),
  weight: z.number().min(1).max(5),
  required: z.boolean(),
});

const extractTextSchema = z.object({
  fileName: z.string().min(1).max(200),
  contentBase64: z.string().min(1).max(7_500_000),
});

const screenCandidateSchema = z.object({
  jobTitle: z.string().min(1).max(200),
  jobDescription: z.string().max(12_000).default(''),
  requiredSkills: z.array(skillSchema).min(1).max(25),
  resumeText: z.string().min(20).max(60_000),
  candidateNameHint: z.string().max(120).optional(),
});

const screenFileSchema = z.object({
  fileName: z.string().min(1).max(240),
  contentBase64: z.string().min(1).max(7_500_000), // ~5MB file
  jobTitle: z.string().min(1).max(200),
  jobDescription: z.string().max(12_000).default(''),
  requiredSkills: z.array(skillSchema).min(1).max(25),
});

const verifyLinksSchema = z.object({
  urls: z.array(z.string().min(3).max(500)).min(1).max(12),
});

const generateQuestionsSchema = z.object({
  jobTitle: z.string().min(1).max(200),
  roundType: z.enum(['technical', 'verification', 'behavioral']),
  candidateName: z.string().min(1).max(120),
  requiredSkills: z.array(z.string().min(1).max(80)).max(20),
  projects: z
    .array(
      z.object({
        name: z.string().max(160),
        techStack: z.string().max(240),
        description: z.string().max(600),
      })
    )
    .max(8)
    .default([]),
  gaps: z.array(z.string().max(300)).max(15),
  skillEvidence: z
    .array(
      z.object({
        skill: z.string(),
        status: z.enum(['verified', 'partial', 'missing']),
        evidenceQuote: z.string().max(600),
      })
    )
    .max(25),
});

const draftOutreachSchema = z.object({
  jobTitle: z.string().min(1).max(200),
  companyName: z.string().min(1).max(120),
  senderName: z.string().min(1).max(120),
  candidateName: z.string().min(1).max(120),
  outcome: z.enum(['shortlist', 'question_round', 'hold', 'reject']),
  tone: z.enum(['concise', 'warm', 'direct']).default('concise'),
  evidenceHighlights: z.array(z.string().max(400)).max(8),
  gaps: z.array(z.string().max(400)).max(8),
  rejectionReason: z.string().max(600).optional(),
  questions: z.array(z.string().max(400)).max(6).default([]),
});

const SYSTEM_SCREEN_PROMPT =
  'You are an evidence-first hiring analyst. Extract structured facts strictly from the supplied resume. Never fabricate experience, emails, quotes, projects, or links. ' +
  '1) Extract the EXACT email address printed on the CV into "email". ' +
  '2) Extract up to 5 real projects into "projects" with name, techStack, and concise description. ' +
  '3) Evaluate every requested skill once: "verified" MUST include a verbatim quote from the resume; "partial" for listed-only or adjacent tech; "missing" when absent. ' +
  '4) Write a concise, fair, factual "rejectionReason" (1–2 sentences) explaining the exact validated skill or experience gap vs the job description in case this candidate is not shortlisted. ' +
  '5) Write 3–4 tailored project-related questions in "suggestedQuestions" referencing the candidate\'s actual projects or work (never generic trivia). ' +
  '6) Copy a clean plain-text excerpt of the resume into "resumeExcerpt".';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/extract-text', async (req: Request, res: Response) => {
    const parsed = extractTextSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid upload payload.' });
      return;
    }

    const { fileName, contentBase64 } = parsed.data;
    const ext = path.extname(fileName).toLowerCase();
    if (!new Set(['.docx', '.txt', '.md']).has(ext)) {
      res.status(400).json({ error: 'Use .docx, .txt, or .md for text extraction (PDFs are supported directly in bulk screening).' });
      return;
    }

    try {
      const buffer = Buffer.from(contentBase64, 'base64');
      if (buffer.byteLength > 5 * 1024 * 1024) {
        res.status(413).json({ error: 'File exceeds the 5 MB upload limit.' });
        return;
      }

      const rawText =
        ext === '.docx'
          ? (await mammoth.extractRawText({ buffer })).value || ''
          : buffer.toString('utf-8');

      const cleaned = rawText.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      if (!cleaned) {
        res.status(422).json({ error: 'No readable text found in this file.' });
        return;
      }

      res.json({
        fileName: path.basename(fileName),
        text: cleaned.slice(0, 50_000),
        extractedUrls: extractUrlsFromText(cleaned),
        extractedEmails: extractEmailsFromText(cleaned),
        wordCount: cleaned.split(/\s+/).filter(Boolean).length,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to read resume file.';
      res.status(422).json({ error: `Failed to parse document: ${message}` });
    }
  });

  app.post('/api/screen-resume-file', async (req: Request, res: Response) => {
    const parsed = screenFileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid resume file payload.' });
      return;
    }

    const { fileName, contentBase64, jobTitle, jobDescription, requiredSkills } = parsed.data;
    const ext = path.extname(fileName).toLowerCase();
    const allowed = new Set(['.pdf', '.docx', '.txt', '.md']);
    if (!allowed.has(ext)) {
      res.status(400).json({ error: `Unsupported file "${path.basename(fileName)}". Upload PDF, DOCX, TXT, or MD.` });
      return;
    }

    const buffer = Buffer.from(contentBase64, 'base64');
    if (buffer.byteLength > 5 * 1024 * 1024) {
      res.status(413).json({ error: `"${path.basename(fileName)}" exceeds 5 MB limit.` });
      return;
    }

    const skillListText = requiredSkills
      .map((s) => `- ${s.name} (${s.required ? 'Must-have' : 'Preferred'}, weight ${s.weight}/5)`)
      .join('\n');

    try {
      const ai = getGeminiClient();
      let extractedText = '';
      let regexUrls: string[] = [];
      let regexEmails: string[] = [];
      let interactionInput: any;

      if (ext === '.pdf') {
        interactionInput = [
          {
            type: 'document',
            mime_type: 'application/pdf',
            data: contentBase64,
          },
          {
            type: 'text',
            text: [
              `Target Role: ${jobTitle}`,
              jobDescription ? `Job Description:\n${jobDescription}` : '',
              `Skills to Evaluate:\n${skillListText}`,
              `Source File: ${path.basename(fileName)}`,
              'Read the attached PDF resume carefully. Return the structured JSON assessment evaluating EVERY requested skill once, extracting the exact CV email, projects, links, validated rejection reason, and 3–4 project-specific questions.',
            ]
              .filter(Boolean)
              .join('\n\n'),
          },
        ];
      } else {
        const rawText =
          ext === '.docx'
            ? (await mammoth.extractRawText({ buffer })).value || ''
            : buffer.toString('utf-8');
        extractedText = rawText.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
        if (extractedText.length < 20) {
          res.status(422).json({ error: `"${path.basename(fileName)}" had too little readable text.` });
          return;
        }
        regexUrls = extractUrlsFromText(extractedText);
        regexEmails = extractEmailsFromText(extractedText);
        interactionInput = [
          `Target Role: ${jobTitle}`,
          jobDescription ? `Job Description:\n${jobDescription}` : '',
          `Skills to Evaluate:\n${skillListText}`,
          `Emails detected: ${regexEmails.length ? regexEmails.join(', ') : 'None detected'}`,
          `URLs detected: ${regexUrls.length ? regexUrls.join(', ') : 'None detected'}`,
          `Resume Text:\n"""\n${extractedText.slice(0, 45_000)}\n"""`,
          'Return the structured JSON assessment evaluating EVERY requested skill once.',
        ]
          .filter(Boolean)
          .join('\n\n');
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: SYSTEM_SCREEN_PROMPT,
        input: interactionInput,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SCREEN_JSON_SCHEMA,
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: `Empty response while screening ${path.basename(fileName)}.` });
        return;
      }

      const parsedOutput = JSON.parse(rawJson);
      if (ext === '.pdf' && parsedOutput.resumeExcerpt) {
        regexUrls = extractUrlsFromText(String(parsedOutput.resumeExcerpt));
        regexEmails = extractEmailsFromText(String(parsedOutput.resumeExcerpt));
      }

      res.json(
        normalizeScreenOutput(
          parsedOutput,
          requiredSkills,
          regexUrls,
          regexEmails,
          extractedText
        )
      );
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/verify-links', async (req: Request, res: Response) => {
    const parsed = verifyLinksSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide between 1 and 12 valid URLs to verify.' });
      return;
    }
    const results = await Promise.all(parsed.data.urls.map((u) => verifySingleUrl(u)));
    res.json({ results });
  });

  app.post('/api/screen-candidate', async (req: Request, res: Response) => {
    const parsed = screenCandidateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please include role skills and at least 20 characters of resume text.' });
      return;
    }

    const { jobTitle, jobDescription, requiredSkills, resumeText, candidateNameHint } = parsed.data;
    const regexUrls = extractUrlsFromText(resumeText);
    const regexEmails = extractEmailsFromText(resumeText);

    try {
      const ai = getGeminiClient();
      const skillListText = requiredSkills
        .map((s) => `- ${s.name} (${s.required ? 'Must-have' : 'Preferred'}, weight ${s.weight}/5)`)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: SYSTEM_SCREEN_PROMPT,
        input: [
          `Target Role: ${jobTitle}`,
          jobDescription ? `Role Context:\n${jobDescription}` : '',
          `Skills to Evaluate:\n${skillListText}`,
          candidateNameHint ? `Candidate Name Hint: ${candidateNameHint}` : '',
          `Emails detected: ${regexEmails.length ? regexEmails.join(', ') : 'None detected'}`,
          `URLs detected in text: ${regexUrls.length ? regexUrls.join(', ') : 'None detected'}`,
          `Resume Text:\n"""\n${resumeText.slice(0, 45_000)}\n"""`,
          'Return the structured JSON assessment evaluating EVERY skill listed above once.',
        ]
          .filter(Boolean)
          .join('\n\n'),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SCREEN_JSON_SCHEMA,
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Gemini returned an empty screening response.' });
        return;
      }

      res.json(
        normalizeScreenOutput(
          JSON.parse(rawJson),
          requiredSkills,
          regexUrls,
          regexEmails,
          resumeText
        )
      );
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/generate-questions', async (req: Request, res: Response) => {
    const parsed = generateQuestionsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question round request.' });
      return;
    }

    const { jobTitle, roundType, candidateName, requiredSkills, projects, gaps, skillEvidence } =
      parsed.data;
    try {
      const ai = getGeminiClient();
      const projectText =
        projects.length > 0
          ? projects
              .map((p) => `- ${p.name} (${p.techStack}): ${p.description}`)
              .join('\n')
          : 'No standalone project cards extracted; reference work experience bullets.';

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You write 4 crisp, practical, project-related screening questions tied directly to the candidate\'s own built projects, stack, and technical trade-offs—never generic trivia. Each question should take 2–3 sentences to answer.',
        input: [
          `Role: ${jobTitle}`,
          `Round Type: ${roundType}`,
          `Candidate: ${candidateName}`,
          `Candidate Projects:\n${projectText}`,
          `Target Skills: ${requiredSkills.join(', ')}`,
          `Identified Gaps: ${gaps.length ? gaps.join('; ') : 'None flagged'}`,
          `Evidence Snapshot:\n${skillEvidence
            .map((e) => `- ${e.skill}: ${e.status} (${e.evidenceQuote || 'no quote'})`)
            .join('\n')}`,
          'Generate 3 to 4 concrete project-related questions with target skill, rationale, and strong answer signal.',
        ].join('\n\n'),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    prompt: { type: 'string' },
                    targetSkill: { type: 'string' },
                    rationale: { type: 'string' },
                    strongAnswerSignal: { type: 'string' },
                  },
                  required: ['prompt', 'targetSkill', 'rationale', 'strongAnswerSignal'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Gemini returned an empty question set.' });
        return;
      }
      res.json(JSON.parse(rawJson));
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/draft-outreach', async (req: Request, res: Response) => {
    const parsed = draftOutreachSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid outreach draft request.' });
      return;
    }

    const {
      jobTitle,
      companyName,
      senderName,
      candidateName,
      outcome,
      tone,
      evidenceHighlights,
      gaps,
      rejectionReason,
      questions,
    } = parsed.data;

    try {
      const ai = getGeminiClient();
      const outcomeInstruction = {
        shortlist:
          'Congratulate them warmly on advancing to the top shortlisted group and invite them to reply with their availability for a 30-minute conversation. Reference 1–2 real strengths from their work.',
        question_round:
          'Congratulate them on being shortlisted in the top group for this role and ask them to reply with short answers to the 3–4 project-related questions included below.',
        hold:
          'Send a transparent update letting them know their application remains under active review.',
        reject:
          'Send a respectful, specific rejection email addressed personally. Acknowledge one real strength from their resume, state the validated reason why they were not selected for this role clearly and kindly, and invite them to stay connected for future opportunities that fit their strengths.',
      }[outcome];

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You write concise, human, respectful hiring emails ready to send to the candidate\'s email address. Never claim an AI rejected them, never use corporate buzzword fluff, and always be constructive on rejections with a clear mention of future opportunities.',
        input: [
          `Company: ${companyName}`,
          `Sender: ${senderName}`,
          `Role: ${jobTitle}`,
          `Candidate: ${candidateName}`,
          `Outcome: ${outcome}`,
          `Tone: ${tone}`,
          `Instruction: ${outcomeInstruction}`,
          `Evidence Highlights: ${evidenceHighlights.length ? evidenceHighlights.join(' | ') : 'General alignment'}`,
          rejectionReason ? `Validated Reason: ${rejectionReason}` : '',
          `Gaps noted: ${gaps.length ? gaps.join(' | ') : 'None noted'}`,
          questions.length
            ? `Project-related questions to include verbatim:\n${questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n'),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              subject: { type: 'string' },
              body: { type: 'string' },
            },
            required: ['subject', 'body'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Gemini returned an empty outreach draft.' });
        return;
      }
      res.json(JSON.parse(rawJson));
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkillSaboot server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
