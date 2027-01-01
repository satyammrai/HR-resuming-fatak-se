/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { Menu } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  SEED_ACTIVITY,
  SEED_CANDIDATES,
  SEED_OUTREACH,
  SEED_ROLES,
} from './data/seedData';
import {
  fileToBase64,
  screenCandidateResume,
  screenResumeFile,
  verifyCandidateLinks,
  type ScreenCandidateResponse,
} from './lib/api';
import {
  connectGmailAccount,
  disconnectGmailAccount,
  getCachedGmailToken,
  initGmailAuth,
  isValidEmailAddress,
  sendEmailViaGmail,
} from './lib/gmail';
import {
  buildProjectQuestionsEmail,
  buildValidatedRejectionEmail,
  calculateCandidateRank,
  makeId,
} from './lib/ranking';
import type {
  ActivityEvent,
  BulkQueueItem,
  CandidateRecord,
  EvidenceStatus,
  JobRole,
  OutreachDraft,
  OutreachOutcome,
  QuestionRound,
  WorkspaceView,
} from './types';
import { CandidateDrawer } from './components/CandidateDrawer';
import { GmailAuthButton } from './components/GmailAuthButton';
import { OutreachQueueView } from './components/OutreachQueueView';
import { PipelineView } from './components/PipelineView';
import { QuestionRoundsView } from './components/QuestionRoundsView';
import { RoleWeightsView } from './components/RoleWeightsView';
import { SendConfirmModal } from './components/SendConfirmModal';
import { Sidebar } from './components/Sidebar';
import { WorkflowDashboard } from './components/WorkflowDashboard';

const STORAGE_KEY = 'skillsaboot_bulk_v2';

interface StoredWorkspace {
  roles: JobRole[];
  candidates: CandidateRecord[];
  outreach: OutreachDraft[];
  activities: ActivityEvent[];
  activeRoleId: string;
}

function loadInitialWorkspace(): StoredWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredWorkspace>;
      if (Array.isArray(parsed.roles) && parsed.roles.length > 0) {
        return {
          roles: parsed.roles,
          candidates: Array.isArray(parsed.candidates) ? parsed.candidates : [],
          outreach: Array.isArray(parsed.outreach) ? parsed.outreach : [],
          activities: Array.isArray(parsed.activities) ? parsed.activities : [],
          activeRoleId:
            typeof parsed.activeRoleId === 'string' &&
            parsed.roles.some((r) => r.id === parsed.activeRoleId)
              ? parsed.activeRoleId
              : parsed.roles[0].id,
        };
      }
    }
  } catch {
    // Fallback to seed workspace
  }
  return {
    roles: SEED_ROLES,
    candidates: SEED_CANDIDATES,
    outreach: SEED_OUTREACH,
    activities: SEED_ACTIVITY,
    activeRoleId: SEED_ROLES[0].id,
  };
}

function toCandidateRecord(
  result: ScreenCandidateResponse,
  roleId: string,
  sourceFileName: string
): CandidateRecord {
  return {
    id: makeId('cand'),
    roleId,
    name: result.name?.trim() || sourceFileName.replace(/\.(pdf|docx|txt|md)$/i, ''),
    email: result.email?.trim() || '',
    location: result.location || 'Unspecified',
    currentRole: result.currentRole || 'Applicant',
    yearsExperience: result.yearsExperience || '—',
    summary: result.summary || '',
    stage: 'new',
    sourceFileName,
    resumeText: result.resumeText || result.resumeExcerpt || '',
    projects: result.projects || [],
    highlights: result.highlights || [],
    gaps: result.gaps || [],
    rejectionReason: result.rejectionReason || '',
    skillEvidence: result.skillEvidence || [],
    links: (result.extractedLinks || []).map((l) => ({
      id: makeId('lnk'),
      url: l.url,
      type: l.type,
      label: l.label,
      verificationStatus: 'unchecked' as const,
    })),
    questionRound: {
      roundType: 'technical',
      status: 'not_started',
      updatedAt: new Date().toISOString(),
      questions: (result.suggestedQuestions || []).slice(0, 4).map((q) => ({
        id: makeId('q'),
        prompt: q.prompt,
        targetSkill: q.targetSkill,
        rationale: q.rationale,
        strongAnswerSignal: q.strongAnswerSignal,
        candidateResponse: '',
        score: null,
        reviewerNote: '',
      })),
    },
    addedAt: new Date().toISOString(),
    notes: '',
  };
}

const VIEW_LABELS: Record<WorkspaceView, string> = {
  dashboard: 'Dashboard',
  jobs: 'Jobs',
  candidates: 'Candidates',
  questions: 'Questions',
  emails: 'Emails',
};

export default function App() {
  const [initial] = useState(loadInitialWorkspace);
  const [roles, setRoles] = useState<JobRole[]>(initial.roles);
  const [candidates, setCandidates] = useState<CandidateRecord[]>(initial.candidates);
  const [outreach, setOutreach] = useState<OutreachDraft[]>(initial.outreach);
  const [activities, setActivities] = useState<ActivityEvent[]>(initial.activities);
  const [activeRoleId, setActiveRoleId] = useState<string>(initial.activeRoleId);

  const [activeView, setActiveView] = useState<WorkspaceView>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedDrawerCandidateId, setSelectedDrawerCandidateId] = useState<string | null>(null);
  const [questionCandidateId, setQuestionCandidateId] = useState<string | null>(null);
  const [outreachPreset, setOutreachPreset] = useState<{
    candidateId: string | null;
    outcome?: OutreachOutcome;
  }>({ candidateId: null });

  // Bulk processing state
  const [bulkQueue, setBulkQueue] = useState<BulkQueueItem[]>([]);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [verifyingAll, setVerifyingAll] = useState(false);

  // Gmail OAuth state (token stays strictly in memory inside src/lib/gmail.ts)
  const [gmailUser, setGmailUser] = useState<User | null>(null);
  const [gmailConnected, setGmailConnected] = useState(false);
  const [gmailConnecting, setGmailConnecting] = useState(false);

  // Explicit confirmation modal before ANY Gmail send
  const [confirmDrafts, setConfirmDrafts] = useState<OutreachDraft[]>([]);
  const [sendingGmail, setSendingGmail] = useState(false);

  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ roles, candidates, outreach, activities, activeRoleId })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [roles, candidates, outreach, activities, activeRoleId]);

  useEffect(() => {
    const unsubscribe = initGmailAuth(
      (user) => {
        setGmailUser(user);
        setGmailConnected(true);
      },
      () => {
        setGmailUser(null);
        setGmailConnected(false);
      }
    );
    return unsubscribe;
  }, []);

  const showNotice = (text: string, tone: 'success' | 'error' = 'success') => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  const logActivity = (roleId: string, text: string, tone: ActivityEvent['tone'] = 'info') => {
    setActivities((prev) => [
      { id: makeId('act'), roleId, text, tone, timestamp: new Date().toISOString() },
      ...prev.slice(0, 29),
    ]);
  };

  const activeRole = useMemo(
    () => roles.find((r) => r.id === activeRoleId) || roles[0],
    [roles, activeRoleId]
  );

  const roleCandidates = useMemo(
    () => candidates.filter((c) => c.roleId === activeRole.id),
    [candidates, activeRole.id]
  );

  const rankedCandidates = useMemo(() => {
    return roleCandidates
      .map((candidate) => ({
        candidate,
        score: calculateCandidateRank(candidate, activeRole),
      }))
      .sort((a, b) => b.score.compositeScore - a.score.compositeScore);
  }, [roleCandidates, activeRole]);

  const sidebarCounts = useMemo(() => {
    const selected = roleCandidates.filter(
      (c) => c.stage === 'shortlisted' || c.stage === 'question_round'
    ).length;
    const questionsPending = roleCandidates.filter(
      (c) =>
        (c.stage === 'shortlisted' || c.stage === 'question_round') &&
        c.questionRound.questions.some((q) => q.score === null)
    ).length;
    const emailsUnsent = outreach.filter(
      (d) => d.roleId === activeRole.id && d.approvalStatus !== 'sent'
    ).length;
    return {
      candidates: roleCandidates.length,
      selected,
      questionsPending,
      emailsUnsent,
    };
  }, [roleCandidates, outreach, activeRole.id]);

  const drawerCandidate = useMemo(
    () => candidates.find((c) => c.id === selectedDrawerCandidateId) || null,
    [candidates, selectedDrawerCandidateId]
  );

  // Connect / Disconnect Gmail
  const handleConnectGmail = async () => {
    setGmailConnecting(true);
    try {
      const { user } = await connectGmailAccount();
      setGmailUser(user);
      setGmailConnected(true);
      showNotice(`Gmail connected (${user.email}). Ready to send candidate emails.`);
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.',
        'error'
      );
    } finally {
      setGmailConnecting(false);
    }
  };

  const handleDisconnectGmail = async () => {
    await disconnectGmailAccount();
    setGmailUser(null);
    setGmailConnected(false);
    showNotice('Gmail disconnected.');
  };

  // Bulk Upload Handler (up to 50 PDF/DOCX/TXT/MD resumes with concurrency = 3)
  const handleBulkUploadFiles = async (files: File[]) => {
    if (files.length === 0 || bulkRunning) return;
    const roleSnapshot = activeRole;
    const items: BulkQueueItem[] = files.slice(0, 50).map((f) => ({
      id: makeId('bq'),
      fileName: f.name,
      status: 'queued',
    }));

    setBulkQueue(items);
    setBulkRunning(true);

    let successCount = 0;
    let cursor = 0;
    const concurrency = Math.min(3, files.length);

    const worker = async () => {
      while (cursor < items.length) {
        const myIndex = cursor++;
        const file = files[myIndex];
        const qItem = items[myIndex];

        setBulkQueue((prev) =>
          prev.map((x) => (x.id === qItem.id ? { ...x, status: 'processing' } : x))
        );

        try {
          const lower = file.name.toLowerCase();
          if (
            !lower.endsWith('.pdf') &&
            !lower.endsWith('.docx') &&
            !lower.endsWith('.txt') &&
            !lower.endsWith('.md')
          ) {
            throw new Error('Unsupported format (use PDF, DOCX, TXT, or MD)');
          }
          if (file.size > 5 * 1024 * 1024) {
            throw new Error('File exceeds 5 MB limit');
          }

          const base64 = await fileToBase64(file);
          const result = await screenResumeFile({
            fileName: file.name,
            contentBase64: base64,
            jobTitle: roleSnapshot.title,
            jobDescription: roleSnapshot.description,
            requiredSkills: roleSnapshot.skills.map((s) => ({
              name: s.name,
              weight: s.weight,
              required: s.required,
            })),
          });

          const record = toCandidateRecord(result, roleSnapshot.id, file.name);
          setCandidates((prev) => [record, ...prev]);
          successCount += 1;

          setBulkQueue((prev) =>
            prev.map((x) =>
              x.id === qItem.id
                ? {
                    ...x,
                    status: 'done',
                    candidateName: record.name,
                    candidateEmail: record.email,
                  }
                : x
            )
          );
        } catch (err) {
          setBulkQueue((prev) =>
            prev.map((x) =>
              x.id === qItem.id
                ? {
                    ...x,
                    status: 'error',
                    message: err instanceof Error ? err.message : 'Failed to screen file',
                  }
                : x
            )
          );
        }
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    setBulkRunning(false);
    logActivity(
      roleSnapshot.id,
      `Screened ${successCount} of ${items.length} uploaded resume${items.length === 1 ? '' : 's'}`,
      successCount > 0 ? 'success' : 'warning'
    );
    showNotice(
      `Screened ${successCount} of ${items.length} resumes. Click "Verify & Shortlist Top ${roleSnapshot.shortlistPercent}%" next.`
    );
  };

  // Bulk Paste Handler (multiple resumes separated by ---)
  const handleBulkPasteResumes = async (rawText: string) => {
    const blocks = rawText
      .split(/\n\s*---+\s*\n/)
      .map((b) => b.trim())
      .filter((b) => b.length >= 25)
      .slice(0, 50);

    if (blocks.length === 0) {
      showNotice('Paste at least 25 characters of resume text.', 'error');
      return;
    }

    const roleSnapshot = activeRole;
    const items: BulkQueueItem[] = blocks.map((_, idx) => ({
      id: makeId('bq'),
      fileName: `Pasted CV #${idx + 1}`,
      status: 'queued',
    }));
    setBulkQueue(items);
    setBulkRunning(true);

    let successCount = 0;
    for (let i = 0; i < blocks.length; i++) {
      const qItem = items[i];
      setBulkQueue((prev) =>
        prev.map((x) => (x.id === qItem.id ? { ...x, status: 'processing' } : x))
      );
      try {
        const result = await screenCandidateResume({
          jobTitle: roleSnapshot.title,
          jobDescription: roleSnapshot.description,
          requiredSkills: roleSnapshot.skills.map((s) => ({
            name: s.name,
            weight: s.weight,
            required: s.required,
          })),
          resumeText: blocks[i],
        });
        const record = toCandidateRecord(result, roleSnapshot.id, qItem.fileName);
        setCandidates((prev) => [record, ...prev]);
        successCount += 1;
        setBulkQueue((prev) =>
          prev.map((x) =>
            x.id === qItem.id
              ? {
                  ...x,
                  status: 'done',
                  candidateName: record.name,
                  candidateEmail: record.email,
                }
              : x
          )
        );
      } catch (err) {
        setBulkQueue((prev) =>
          prev.map((x) =>
            x.id === qItem.id
              ? {
                  ...x,
                  status: 'error',
                  message: err instanceof Error ? err.message : 'Failed to screen pasted CV',
                }
              : x
          )
        );
      }
    }

    setBulkRunning(false);
    logActivity(roleSnapshot.id, `Screened ${successCount} pasted resume(s)`, 'success');
    showNotice(`Added ${successCount} screened candidate(s).`);
  };

  // Step 2: Verify Links + Auto-Shortlist Top % + Auto-build Project Questions & Validated Rejection Emails
  const handleRunAutoShortlist = async () => {
    if (roleCandidates.length === 0) return;
    setVerifyingAll(true);
    try {
      // 1) Verify all unique links across this role's candidates
      const uniqueUrls = Array.from(
        new Set(roleCandidates.flatMap((c) => c.links.map((l) => l.url)))
      );
      const linkResultMap = new Map<
        string,
        Awaited<ReturnType<typeof verifyCandidateLinks>>['results'][number]
      >();
      for (let i = 0; i < uniqueUrls.length; i += 10) {
        const chunk = uniqueUrls.slice(i, i + 10);
        try {
          const { results } = await verifyCandidateLinks(chunk);
          for (const r of results) linkResultMap.set(r.url, r);
        } catch {
          // Continue even if one batch fails
        }
      }

      const updatedCandidates = candidates.map((cand) => {
        if (cand.roleId !== activeRole.id) return cand;
        const verifiedLinks = cand.links.map((lnk) => {
          const match = linkResultMap.get(lnk.url);
          if (!match) return lnk;
          return {
            ...lnk,
            normalizedUrl: match.normalizedUrl,
            verificationStatus: match.verificationStatus,
            statusCode: match.statusCode,
            statusLabel: match.statusLabel,
            pageTitle: match.pageTitle,
            signalSummary: match.signalSummary,
            checkedAt: match.checkedAt,
          };
        });
        return { ...cand, links: verifiedLinks };
      });

      // 2) Rank deterministically and split Top % vs Not Selected
      const scored = updatedCandidates
        .filter((c) => c.roleId === activeRole.id)
        .map((candidate) => ({
          candidate,
          score: calculateCandidateRank(candidate, activeRole),
        }))
        .sort((a, b) => b.score.compositeScore - a.score.compositeScore);

      const pct = Math.max(5, Math.min(50, activeRole.shortlistPercent || 10));
      const topN = Math.max(1, Math.ceil((scored.length * pct) / 100));
      const selectedIds = new Set(scored.slice(0, topN).map((x) => x.candidate.id));

      const finalCandidates = updatedCandidates.map((cand) => {
        if (cand.roleId !== activeRole.id) return cand;
        return {
          ...cand,
          stage: selectedIds.has(cand.id)
            ? cand.stage === 'question_round'
              ? ('question_round' as const)
              : ('shortlisted' as const)
            : ('rejected' as const),
          reviewedAt: new Date().toISOString(),
        };
      });

      setCandidates(finalCandidates);

      // 3) Auto-generate drafts for any unsent candidate (exact CV email!)
      const existingUnsentByCand = new Map<string, OutreachDraft>();
      for (const d of outreach) {
        if (d.roleId === activeRole.id && d.approvalStatus !== 'sent') {
          existingUnsentByCand.set(d.candidateId, d);
        }
      }
      const alreadySentIds = new Set(
        outreach
          .filter((d) => d.roleId === activeRole.id && d.approvalStatus === 'sent')
          .map((d) => d.candidateId)
      );

      const newDrafts: OutreachDraft[] = [];
      const keepDraftIds = new Set<string>();

      for (const { candidate, score } of scored) {
        if (alreadySentIds.has(candidate.id)) continue;
        const isSelected = selectedIds.has(candidate.id);
        const existing = existingUnsentByCand.get(candidate.id);
        const expectedOutcome: OutreachOutcome = isSelected ? 'question_round' : 'reject';

        if (existing && existing.outcome === expectedOutcome) {
          keepDraftIds.add(existing.id);
          continue;
        }

        const mailContent = isSelected
          ? buildProjectQuestionsEmail(candidate, activeRole)
          : buildValidatedRejectionEmail(candidate, activeRole, score);

        newDrafts.push({
          id: makeId('out'),
          candidateId: candidate.id,
          roleId: activeRole.id,
          recipientEmail: mailContent.recipientEmail,
          outcome: expectedOutcome,
          tone: isSelected ? 'warm' : 'concise',
          subject: mailContent.subject,
          body: mailContent.body,
          approvalStatus: 'draft',
          updatedAt: new Date().toISOString(),
        });
      }

      setOutreach((prev) => {
        const preserved = prev.filter(
          (d) =>
            d.roleId !== activeRole.id ||
            d.approvalStatus === 'sent' ||
            keepDraftIds.has(d.id)
        );
        return [...newDrafts, ...preserved];
      });

      const rejectedCount = Math.max(0, scored.length - topN);
      logActivity(
        activeRole.id,
        `Shortlisted top ${topN} (${pct}%) & drafted ${rejectedCount} validated rejection emails`,
        'success'
      );
      showNotice(
        `Verified & shortlisted top ${topN} of ${scored.length}. Prepared ${topN} project-question drafts and ${rejectedCount} rejection drafts.`
      );
    } finally {
      setVerifyingAll(false);
    }
  };

  // Helper to build any missing drafts without re-running link verification
  const handleGenerateMissingDrafts = () => {
    const hasDraft = new Set(
      outreach.filter((d) => d.roleId === activeRole.id).map((d) => d.candidateId)
    );
    const additions: OutreachDraft[] = [];
    for (const { candidate, score } of rankedCandidates) {
      if (hasDraft.has(candidate.id)) continue;
      const isSelected =
        candidate.stage === 'shortlisted' || candidate.stage === 'question_round';
      const content = isSelected
        ? buildProjectQuestionsEmail(candidate, activeRole)
        : buildValidatedRejectionEmail(candidate, activeRole, score);
      additions.push({
        id: makeId('out'),
        candidateId: candidate.id,
        roleId: activeRole.id,
        recipientEmail: content.recipientEmail,
        outcome: isSelected ? 'question_round' : 'reject',
        tone: 'warm',
        subject: content.subject,
        body: content.body,
        approvalStatus: 'draft',
        updatedAt: new Date().toISOString(),
      });
    }
    if (additions.length === 0) {
      showNotice('All candidates already have email drafts prepared.');
      return;
    }
    setOutreach((prev) => [...additions, ...prev]);
    logActivity(activeRole.id, `Created ${additions.length} email draft(s) from CV emails`, 'info');
    showNotice(`Created ${additions.length} email draft(s).`);
  };

  // Explicit Gmail Send Confirmation Execution
  const handleConfirmSendGmail = async () => {
    const token = getCachedGmailToken();
    if (!token) {
      setConfirmDrafts([]);
      showNotice('Please connect Gmail first to send emails.', 'error');
      return;
    }

    const targets = confirmDrafts.filter((d) => isValidEmailAddress(d.recipientEmail || ''));
    if (targets.length === 0) {
      setConfirmDrafts([]);
      return;
    }

    setSendingGmail(true);
    let sentCount = 0;
    let failedCount = 0;

    for (const draft of targets) {
      try {
        const res = await sendEmailViaGmail({
          accessToken: token,
          to: draft.recipientEmail,
          subject: draft.subject,
          body: draft.body,
          replyTo: gmailUser?.email || undefined,
        });
        sentCount += 1;
        setOutreach((prev) =>
          prev.map((d) =>
            d.id === draft.id
              ? {
                  ...d,
                  approvalStatus: 'sent',
                  sentAt: new Date().toISOString(),
                  gmailMessageId: res.id,
                  sendError: undefined,
                  updatedAt: new Date().toISOString(),
                }
              : d
          )
        );
        if (draft.outcome === 'question_round') {
          setCandidates((prev) =>
            prev.map((c) =>
              c.id === draft.candidateId
                ? {
                    ...c,
                    stage: 'question_round',
                    questionRound: { ...c.questionRound, status: 'sent' },
                  }
                : c
            )
          );
        }
      } catch (err) {
        failedCount += 1;
        const msg = err instanceof Error ? err.message : 'Failed to send';
        setOutreach((prev) =>
          prev.map((d) => (d.id === draft.id ? { ...d, sendError: msg } : d))
        );
        if (/expired|permission/i.test(msg)) {
          setGmailConnected(false);
          break;
        }
      }
    }

    setSendingGmail(false);
    setConfirmDrafts([]);
    if (sentCount > 0) {
      logActivity(
        activeRole.id,
        `Sent ${sentCount} email${sentCount === 1 ? '' : 's'} via Gmail${
          failedCount > 0 ? ` (${failedCount} failed)` : ''
        }`,
        failedCount > 0 ? 'warning' : 'success'
      );
      showNotice(
        `Sent ${sentCount} email${sentCount === 1 ? '' : 's'} directly via Gmail${
          failedCount > 0 ? ` · ${failedCount} failed` : ''
        }.`,
        failedCount > 0 ? 'error' : 'success'
      );
    } else if (failedCount > 0) {
      showNotice('Could not send emails. Check Gmail connection and recipient addresses.', 'error');
    }
  };

  const handleVerifyCandidateLinks = async (candidateId: string) => {
    const target = candidates.find((c) => c.id === candidateId);
    if (!target || target.links.length === 0) return;
    try {
      const { results } = await verifyCandidateLinks(target.links.map((l) => l.url));
      const byUrl = new Map(results.map((r) => [r.url, r]));
      setCandidates((prev) =>
        prev.map((cand) => {
          if (cand.id !== candidateId) return cand;
          return {
            ...cand,
            links: cand.links.map((lnk) => {
              const res = byUrl.get(lnk.url);
              if (!res) return lnk;
              return {
                ...lnk,
                normalizedUrl: res.normalizedUrl,
                verificationStatus: res.verificationStatus,
                statusCode: res.statusCode,
                statusLabel: res.statusLabel,
                pageTitle: res.pageTitle,
                signalSummary: res.signalSummary,
                checkedAt: res.checkedAt,
              };
            }),
          };
        })
      );
      showNotice(`Verified ${results.length} link(s) for ${target.name}.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Link check failed.', 'error');
    }
  };

  const handleOverrideSkill = (
    candidateId: string,
    skillName: string,
    override: EvidenceStatus | null
  ) => {
    setCandidates((prev) =>
      prev.map((cand) => {
        if (cand.id !== candidateId) return cand;
        const exists = cand.skillEvidence.some(
          (e) => e.skill.trim().toLowerCase() === skillName.trim().toLowerCase()
        );
        const nextEvidence = exists
          ? cand.skillEvidence.map((e) =>
              e.skill.trim().toLowerCase() === skillName.trim().toLowerCase()
                ? { ...e, manualOverride: override }
                : e
            )
          : [
              ...cand.skillEvidence,
              {
                skill: skillName,
                status: 'missing' as const,
                manualOverride: override,
                evidenceQuote: '',
                context: 'Assessed by HR reviewer.',
              },
            ];
        return { ...cand, skillEvidence: nextEvidence };
      })
    );
  };

  return (
    <div className="flex min-h-screen bg-[#F6F7FB] text-slate-900">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        roles={roles}
        activeRoleId={activeRole.id}
        onSelectRole={(id) => {
          setActiveRoleId(id);
          setSelectedDrawerCandidateId(null);
        }}
        counts={sidebarCounts}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-indigo-100/80 bg-white/90 px-4 backdrop-blur-xs sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden truncate text-slate-500 sm:inline">{activeRole.title}</span>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-indigo-950">
                {VIEW_LABELS[activeView]}
              </span>
            </div>
          </div>

          <GmailAuthButton
            user={gmailUser}
            connected={gmailConnected}
            loading={gmailConnecting}
            onConnect={() => void handleConnectGmail()}
            onDisconnect={() => void handleDisconnectGmail()}
            compact
          />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8">
          {activeView === 'dashboard' && (
            <WorkflowDashboard
              role={activeRole}
              rankedCandidates={rankedCandidates}
              outreachDrafts={outreach}
              activities={activities}
              bulkQueue={bulkQueue}
              bulkRunning={bulkRunning}
              verifyingAll={verifyingAll}
              gmailConnected={gmailConnected}
              onUploadFiles={(files) => void handleBulkUploadFiles(files)}
              onBulkPasteResumes={(text) => void handleBulkPasteResumes(text)}
              onUpdateShortlistPercent={(pct) =>
                setRoles((prev) =>
                  prev.map((r) => (r.id === activeRole.id ? { ...r, shortlistPercent: pct } : r))
                )
              }
              onRunAutoShortlist={handleRunAutoShortlist}
              onViewJobDetails={() => setActiveView('jobs')}
              onViewSelected={() => setActiveView('candidates')}
              onViewQuestions={() => setActiveView('questions')}
              onViewEmails={() => setActiveView('emails')}
              onSendAllRejections={() => {
                const draftsToSend = outreach.filter(
                  (d) =>
                    d.roleId === activeRole.id &&
                    d.outcome === 'reject' &&
                    d.approvalStatus !== 'sent'
                );
                if (draftsToSend.length > 0) setConfirmDrafts(draftsToSend);
              }}
              onClearSampleData={() => {
                setCandidates((prev) => prev.filter((c) => c.roleId !== activeRole.id));
                setOutreach((prev) => prev.filter((d) => d.roleId !== activeRole.id));
                setBulkQueue([]);
                logActivity(activeRole.id, 'Cleared resumes for fresh batch upload', 'info');
                showNotice('Cleared current batch. Ready to upload your 30–50 resumes.');
              }}
            />
          )}

          {activeView === 'jobs' && (
            <RoleWeightsView
              role={activeRole}
              rankedCandidates={rankedCandidates}
              onUpdateRole={(updated) =>
                setRoles((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
              }
              onCreateRole={(newRole) => {
                setRoles((prev) => [...prev, newRole]);
                setActiveRoleId(newRole.id);
                showNotice(`Created job "${newRole.title}".`);
              }}
              onResetDemoData={() => {
                setRoles(SEED_ROLES);
                setCandidates(SEED_CANDIDATES);
                setOutreach(SEED_OUTREACH);
                setActivities(SEED_ACTIVITY);
                setActiveRoleId(SEED_ROLES[0].id);
                setBulkQueue([]);
                showNotice('Restored sample workspace.');
              }}
            />
          )}

          {activeView === 'candidates' && (
            <PipelineView
              role={activeRole}
              rankedCandidates={rankedCandidates}
              outreachDrafts={outreach}
              onSelectCandidate={(id) => setSelectedDrawerCandidateId(id)}
              onGoToDashboard={() => setActiveView('dashboard')}
              onRunAutoShortlist={handleRunAutoShortlist}
              verifyingAll={verifyingAll}
            />
          )}

          {activeView === 'questions' && (
            <QuestionRoundsView
              role={activeRole}
              candidates={roleCandidates}
              selectedCandidateId={questionCandidateId}
              onSelectCandidateId={setQuestionCandidateId}
              onUpdateQuestionRound={(candId, round: QuestionRound) =>
                setCandidates((prev) =>
                  prev.map((c) => (c.id === candId ? { ...c, questionRound: round } : c))
                )
              }
              onOpenOutreachForRound={(candId) => {
                const cand = candidates.find((c) => c.id === candId);
                if (cand) {
                  const hasQDraft = outreach.some(
                    (d) =>
                      d.roleId === activeRole.id &&
                      d.candidateId === candId &&
                      d.outcome === 'question_round' &&
                      d.approvalStatus !== 'sent'
                  );
                  if (!hasQDraft) {
                    const built = buildProjectQuestionsEmail(cand, activeRole);
                    setOutreach((prev) => [
                      {
                        id: makeId('out'),
                        candidateId: candId,
                        roleId: activeRole.id,
                        recipientEmail: built.recipientEmail,
                        outcome: 'question_round',
                        tone: 'warm',
                        subject: built.subject,
                        body: built.body,
                        approvalStatus: 'draft',
                        updatedAt: new Date().toISOString(),
                      },
                      ...prev,
                    ]);
                  }
                }
                setOutreachPreset({ candidateId: candId, outcome: 'question_round' });
                setActiveView('emails');
              }}
            />
          )}

          {activeView === 'emails' && (
            <OutreachQueueView
              role={activeRole}
              candidates={roleCandidates}
              drafts={outreach}
              gmailConnected={gmailConnected}
              onConnectGmail={() => void handleConnectGmail()}
              preselectedCandidateId={outreachPreset.candidateId}
              preselectedOutcome={outreachPreset.outcome}
              onSaveDraft={(draft) => {
                setOutreach((prev) => [draft, ...prev]);
                showNotice('Draft saved.');
              }}
              onUpdateDraft={(draftId, patch) =>
                setOutreach((prev) =>
                  prev.map((d) => (d.id === draftId ? { ...d, ...patch } : d))
                )
              }
              onDeleteDraft={(draftId) => {
                setOutreach((prev) => prev.filter((d) => d.id !== draftId));
                showNotice('Draft deleted.');
              }}
              onRequestSendDrafts={(draftsToSend) => setConfirmDrafts(draftsToSend)}
              onGenerateMissingDrafts={handleGenerateMissingDrafts}
            />
          )}
        </main>
      </div>

      {drawerCandidate && (
        <CandidateDrawer
          candidate={drawerCandidate}
          role={activeRole}
          onClose={() => setSelectedDrawerCandidateId(null)}
          onUpdateCandidate={(candId, patch) =>
            setCandidates((prev) => prev.map((c) => (c.id === candId ? { ...c, ...patch } : c)))
          }
          onOverrideSkill={handleOverrideSkill}
          onVerifyLinks={handleVerifyCandidateLinks}
          onOpenQuestions={(candId) => {
            setSelectedDrawerCandidateId(null);
            setQuestionCandidateId(candId);
            setActiveView('questions');
          }}
          onDraftOutreach={(candId, outcome) => {
            setSelectedDrawerCandidateId(null);
            setOutreachPreset({ candidateId: candId, outcome });
            setActiveView('emails');
          }}
          onDeleteCandidate={(candId) => {
            setCandidates((prev) => prev.filter((c) => c.id !== candId));
            setOutreach((prev) => prev.filter((d) => d.candidateId !== candId));
            showNotice('Candidate removed.');
          }}
        />
      )}

      <SendConfirmModal
        open={confirmDrafts.length > 0}
        drafts={confirmDrafts}
        sending={sendingGmail}
        senderEmail={gmailUser?.email || ''}
        onCancel={() => setConfirmDrafts([])}
        onConfirm={() => void handleConfirmSendGmail()}
      />

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-5 bottom-5 z-50 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-md ${
            notice.tone === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-indigo-900 bg-indigo-950 text-white'
          }`}
        >
          {notice.text}
        </div>
      )}
    </div>
  );
}
