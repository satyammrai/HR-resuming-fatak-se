import type {
  CandidateLink,
  CandidateProject,
  EvidenceStatus,
  OutreachOutcome,
  RoleSkill,
  SkillEvidenceItem,
} from '../types';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${response.status})`);
  }
  return data as T;
}

export interface ScreenCandidateResponse {
  name: string;
  email: string;
  location: string;
  currentRole: string;
  yearsExperience: string;
  summary: string;
  resumeExcerpt?: string;
  resumeText?: string;
  projects: CandidateProject[];
  extractedLinks: Array<{ url: string; type: 'github' | 'linkedin' | 'portfolio' | 'other'; label: string }>;
  skillEvidence: SkillEvidenceItem[];
  highlights: string[];
  gaps: string[];
  rejectionReason: string;
  suggestedQuestions: Array<{
    prompt: string;
    targetSkill: string;
    rationale: string;
    strongAnswerSignal: string;
  }>;
}

export interface VerifiedLinkResult {
  url: string;
  normalizedUrl: string;
  verificationStatus: CandidateLink['verificationStatus'];
  statusCode: number | null;
  statusLabel: string;
  pageTitle: string;
  signalSummary: string;
  checkedAt: string;
}

export function screenResumeFile(payload: {
  fileName: string;
  contentBase64: string;
  jobTitle: string;
  jobDescription: string;
  requiredSkills: Array<Pick<RoleSkill, 'name' | 'weight' | 'required'>>;
}) {
  return postJson<ScreenCandidateResponse>('/api/screen-resume-file', payload);
}

export function screenCandidateResume(payload: {
  jobTitle: string;
  jobDescription: string;
  requiredSkills: Array<Pick<RoleSkill, 'name' | 'weight' | 'required'>>;
  resumeText: string;
  candidateNameHint?: string;
}) {
  return postJson<ScreenCandidateResponse>('/api/screen-candidate', payload);
}

export function verifyCandidateLinks(urls: string[]) {
  return postJson<{ results: VerifiedLinkResult[] }>('/api/verify-links', { urls });
}

export function generateTailoredQuestions(payload: {
  jobTitle: string;
  roundType: 'technical' | 'verification' | 'behavioral';
  candidateName: string;
  requiredSkills: string[];
  projects: CandidateProject[];
  gaps: string[];
  skillEvidence: Array<{ skill: string; status: EvidenceStatus; evidenceQuote: string }>;
}) {
  return postJson<{
    questions: Array<{
      prompt: string;
      targetSkill: string;
      rationale: string;
      strongAnswerSignal: string;
    }>;
  }>('/api/generate-questions', payload);
}

export function generateOutreachDraft(payload: {
  jobTitle: string;
  companyName: string;
  senderName: string;
  candidateName: string;
  outcome: OutreachOutcome;
  tone: 'concise' | 'warm' | 'direct';
  evidenceHighlights: string[];
  gaps: string[];
  rejectionReason?: string;
  questions: string[];
}) {
  return postJson<{ subject: string; body: string }>('/api/draft-outreach', payload);
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Unable to read file'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
