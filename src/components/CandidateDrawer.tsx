import { useState } from 'react';
import {
  ExternalLink,
  Loader2,
  MailPlus,
  MessageSquareText,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CandidateRecord,
  CandidateStage,
  EvidenceStatus,
  JobRole,
  OutreachOutcome,
} from '../types';
import { isSafeHttpUrl } from '../lib/api';
import { calculateCandidateRank, getEffectiveStatus } from '../lib/ranking';
import { EvidenceStatusText, LinkStatusText } from './StatusText';

interface CandidateDrawerProps {
  candidate: CandidateRecord;
  role: JobRole;
  onClose: () => void;
  onUpdateCandidate: (candidateId: string, patch: Partial<CandidateRecord>) => void;
  onOverrideSkill: (candidateId: string, skillName: string, override: EvidenceStatus | null) => void;
  onVerifyLinks: (candidateId: string) => Promise<void>;
  onOpenQuestions: (candidateId: string) => void;
  onDraftOutreach: (candidateId: string, outcome: OutreachOutcome) => void;
  onDeleteCandidate: (candidateId: string) => void;
}

export function CandidateDrawer({
  candidate,
  role,
  onClose,
  onUpdateCandidate,
  onOverrideSkill,
  onVerifyLinks,
  onOpenQuestions,
  onDraftOutreach,
  onDeleteCandidate,
}: CandidateDrawerProps) {
  const [tab, setTab] = useState<'evidence' | 'links' | 'resume'>('evidence');
  const [verifying, setVerifying] = useState(false);

  const score = calculateCandidateRank(candidate, role);

  const handleVerify = async () => {
    setVerifying(true);
    try {
      await onVerifyLinks(candidate.id);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Evidence review for ${candidate.name}`}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold text-indigo-950">{candidate.name}</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {candidate.currentRole} · {candidate.location}
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <label htmlFor="drawer-cv-email" className="text-xs font-medium text-slate-600 shrink-0">
                CV Email:
              </label>
              <input
                id="drawer-cv-email"
                type="email"
                value={candidate.email}
                onChange={(e) => onUpdateCandidate(candidate.id, { email: e.target.value })}
                placeholder="satya.dcee@gmail.com"
                className="w-full max-w-xs rounded-md border border-slate-300 px-2.5 py-1 font-mono text-xs text-indigo-950 focus:border-indigo-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex items-start gap-3 shrink-0">
            <div className="text-right">
              <p className="text-xs text-slate-500">Score</p>
              <p className="font-mono text-2xl font-bold text-indigo-950 tabular-nums">
                {score.compositeScore}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3">
          <div className="flex items-center gap-2">
            <label htmlFor="drawer-stage" className="text-xs font-medium text-slate-600">
              Status
            </label>
            <select
              id="drawer-stage"
              value={candidate.stage}
              onChange={(e) =>
                onUpdateCandidate(candidate.id, {
                  stage: e.target.value as CandidateStage,
                  reviewedAt: new Date().toISOString(),
                })
              }
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
            >
              <option value="new">Pending</option>
              <option value="shortlisted">Selected (Top %)</option>
              <option value="question_round">Questions Sent</option>
              <option value="hold">On Hold</option>
              <option value="rejected">Not Selected</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenQuestions(candidate.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
            >
              <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
              Questions ({candidate.questionRound.questions.length})
            </button>
            <button
              type="button"
              onClick={() =>
                onDraftOutreach(
                  candidate.id,
                  candidate.stage === 'rejected' ? 'reject' : 'question_round'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-950 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-900 whitespace-nowrap cursor-pointer"
            >
              <MailPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {candidate.stage === 'rejected' ? 'Rejection Email' : 'Questions Email'}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-6 border-b border-slate-200 px-6">
          {(
            [
              { id: 'evidence', label: 'Evidence & Reason' },
              { id: 'links', label: `Links (${candidate.links.length})` },
              { id: 'resume', label: 'CV Text' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`border-b-2 py-3 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? 'border-indigo-700 text-indigo-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {tab === 'evidence' && (
            <>
              <p className="text-sm leading-relaxed text-slate-700">{candidate.summary}</p>

              {/* Validated Rejection Reason */}
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
                <label
                  htmlFor="drawer-rejection-reason"
                  className="mb-1.5 block text-xs font-semibold text-indigo-950"
                >
                  Validated Rejection Reason (used if not selected)
                </label>
                <textarea
                  id="drawer-rejection-reason"
                  rows={2}
                  value={candidate.rejectionReason}
                  onChange={(e) =>
                    onUpdateCandidate(candidate.id, { rejectionReason: e.target.value })
                  }
                  placeholder="Specific gap vs job description…"
                  className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-800 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              {candidate.projects.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold text-slate-900">
                    Projects on CV
                  </h3>
                  <div className="space-y-2">
                    {candidate.projects.map((p, i) => (
                      <div key={i} className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs">
                        <p className="font-semibold text-indigo-950">
                          {p.name} <span className="font-normal text-slate-500">· {p.techStack}</span>
                        </p>
                        <p className="mt-0.5 text-slate-700">{p.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h3 className="mb-2 text-xs font-semibold text-slate-900">
                  Skill evidence & HR overrides
                </h3>
                <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                  {score.breakdown.map((row) => {
                    const evidenceItem = candidate.skillEvidence.find(
                      (e) => e.skill.trim().toLowerCase() === row.skill.trim().toLowerCase()
                    );
                    const effective = evidenceItem
                      ? getEffectiveStatus(evidenceItem.status, evidenceItem.manualOverride)
                      : row.effectiveStatus;
                    return (
                      <div key={row.skill} className="py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium text-slate-900">
                            {row.skill}
                            <span className="ml-2 font-mono text-xs text-slate-400">
                              {row.pointsEarned}/{row.pointsPossible} wt
                            </span>
                          </span>
                          <div className="flex items-center gap-1 rounded border border-slate-200 bg-slate-50 p-0.5">
                            {(['verified', 'partial', 'missing'] as const).map((option) => (
                              <button
                                key={option}
                                type="button"
                                onClick={() =>
                                  onOverrideSkill(
                                    candidate.id,
                                    row.skill,
                                    evidenceItem?.status === option ? null : option
                                  )
                                }
                                className={`rounded px-2 py-0.5 text-[11px] font-medium capitalize cursor-pointer ${
                                  effective === option
                                    ? option === 'verified'
                                      ? 'bg-emerald-700 text-white'
                                      : option === 'partial'
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-red-700 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {option}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="mt-1">
                          <EvidenceStatusText status={effective} overridden={row.isOverridden} />
                        </div>
                        {evidenceItem?.evidenceQuote && (
                          <p className="mt-1 text-xs text-slate-600">
                            “{evidenceItem.evidenceQuote}”
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'links' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-600">
                  Verifies GitHub profiles, repos, and portfolio links from the server.
                </p>
                <button
                  type="button"
                  onClick={() => void handleVerify()}
                  disabled={verifying || candidate.links.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  {verifying ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Verify Links
                </button>
              </div>
              {candidate.links.length === 0 ? (
                <p className="text-xs text-slate-500">No links extracted from this CV.</p>
              ) : (
                <ul className="divide-y divide-slate-200 border-t border-b border-slate-200">
                  {candidate.links.map((lnk) => {
                    const safeHref = isSafeHttpUrl(lnk.normalizedUrl || lnk.url)
                      ? lnk.normalizedUrl || lnk.url
                      : '';
                    return (
                      <li key={lnk.id} className="space-y-1 py-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{lnk.label}</span>
                          <LinkStatusText status={lnk.verificationStatus} />
                        </div>
                        {safeHref ? (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-indigo-700 hover:underline break-all"
                          >
                            {lnk.url}
                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                          </a>
                        ) : (
                          <p className="font-mono text-slate-600 break-all">{lnk.url}</p>
                        )}
                        {lnk.signalSummary && (
                          <p className="text-slate-500">{lnk.signalSummary}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {tab === 'resume' && (
            <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
              {candidate.resumeText || 'No raw text stored.'}
            </pre>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3.5">
          <button
            type="button"
            onClick={() => {
              onDeleteCandidate(candidate.id);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:underline cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Remove Candidate
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
