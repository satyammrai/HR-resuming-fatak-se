import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Loader2, Mail, Send, Sparkles } from 'lucide-react';
import type {
  CandidateRecord,
  JobRole,
  OutreachDraft,
  OutreachOutcome,
} from '../types';
import { generateOutreachDraft } from '../lib/api';
import { isValidEmailAddress } from '../lib/gmail';
import { formatRelativeDate, makeId } from '../lib/ranking';
import { OutreachStatusText } from './StatusText';

interface OutreachQueueViewProps {
  role: JobRole;
  candidates: CandidateRecord[];
  drafts: OutreachDraft[];
  gmailConnected: boolean;
  onConnectGmail: () => void;
  preselectedCandidateId: string | null;
  preselectedOutcome?: OutreachOutcome;
  onSaveDraft: (draft: OutreachDraft) => void;
  onUpdateDraft: (draftId: string, patch: Partial<OutreachDraft>) => void;
  onDeleteDraft: (draftId: string) => void;
  onRequestSendDrafts: (draftsToSend: OutreachDraft[]) => void;
  onGenerateMissingDrafts: () => void;
}

type MailFilter = 'all' | 'question_round' | 'reject' | 'sent';

export function OutreachQueueView({
  role,
  candidates,
  drafts,
  gmailConnected,
  onConnectGmail,
  preselectedCandidateId,
  preselectedOutcome,
  onSaveDraft,
  onUpdateDraft,
  onDeleteDraft,
  onRequestSendDrafts,
  onGenerateMissingDrafts,
}: OutreachQueueViewProps) {
  const roleDrafts = useMemo(
    () => drafts.filter((d) => d.roleId === role.id),
    [drafts, role.id]
  );

  const [filter, setFilter] = useState<MailFilter>('all');
  const [activeDraftId, setActiveDraftId] = useState<string | null>(roleDrafts[0]?.id || null);

  const [composerCandidateId, setComposerCandidateId] = useState<string>(
    preselectedCandidateId || candidates[0]?.id || ''
  );
  const [outcome, setOutcome] = useState<OutreachOutcome>(preselectedOutcome || 'reject');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedCandidateId) setComposerCandidateId(preselectedCandidateId);
    if (preselectedOutcome) setOutcome(preselectedOutcome);
  }, [preselectedCandidateId, preselectedOutcome]);

  const filteredDrafts = useMemo(() => {
    return roleDrafts.filter((d) => {
      if (filter === 'sent') return d.approvalStatus === 'sent';
      if (filter === 'question_round') return d.outcome === 'question_round' || d.outcome === 'shortlist';
      if (filter === 'reject') return d.outcome === 'reject';
      return true;
    });
  }, [roleDrafts, filter]);

  const activeDraft =
    filteredDrafts.find((d) => d.id === activeDraftId) || filteredDrafts[0] || null;
  const activeCandidate = activeDraft
    ? candidates.find((c) => c.id === activeDraft.candidateId) || null
    : null;

  const readyUnsent = useMemo(
    () =>
      filteredDrafts.filter(
        (d) => d.approvalStatus !== 'sent' && isValidEmailAddress(d.recipientEmail || '')
      ),
    [filteredDrafts]
  );

  const handleGenerateAiDraft = async () => {
    const cand = candidates.find((c) => c.id === composerCandidateId);
    if (!cand) return;
    setError(null);
    setGenerating(true);
    try {
      const response = await generateOutreachDraft({
        jobTitle: role.title,
        companyName: role.companyName,
        senderName: role.senderName,
        candidateName: cand.name,
        outcome,
        tone: 'warm',
        evidenceHighlights: cand.highlights.slice(0, 4),
        gaps: cand.gaps.slice(0, 3),
        rejectionReason: outcome === 'reject' ? cand.rejectionReason : undefined,
        questions:
          outcome === 'question_round'
            ? cand.questionRound.questions.map((q) => q.prompt).slice(0, 4)
            : [],
      });

      const created: OutreachDraft = {
        id: makeId('out'),
        candidateId: cand.id,
        roleId: role.id,
        recipientEmail: cand.email || '',
        outcome,
        tone: 'warm',
        subject: response.subject,
        body: response.body,
        approvalStatus: 'draft',
        updatedAt: new Date().toISOString(),
      };
      onSaveDraft(created);
      setActiveDraftId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate email draft.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async (draft: OutreachDraft) => {
    try {
      await navigator.clipboard.writeText(
        `To: ${draft.recipientEmail}\nSubject: ${draft.subject}\n\n${draft.body}`
      );
      setCopiedId(draft.id);
      setTimeout(() => setCopiedId((prev) => (prev === draft.id ? null : prev)), 2000);
    } catch {
      setError('Clipboard blocked. Please select and copy manually.');
    }
  };

  const mailtoUrl = (draft: OutreachDraft) => {
    if (!isValidEmailAddress(draft.recipientEmail || '')) return '#';
    const params = new URLSearchParams({
      subject: draft.subject,
      body: draft.body,
    });
    return `mailto:${encodeURIComponent(draft.recipientEmail.trim())}?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-indigo-950">
            Emails & CV Notifications
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Every email goes straight to the exact email extracted from that candidate’s CV—project
            questions for selected candidates and validated reasons with future opportunities for
            everyone else.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onGenerateMissingDrafts}
            disabled={candidates.length === 0}
            className="rounded-full border border-indigo-200 bg-white px-4 py-2 text-xs font-semibold text-indigo-950 hover:bg-indigo-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            Auto-Build Missing Drafts
          </button>
          {gmailConnected ? (
            <button
              type="button"
              onClick={() => onRequestSendDrafts(readyUnsent)}
              disabled={readyUnsent.length === 0}
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-950 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-900 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Send All Shown ({readyUnsent.length})
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectGmail}
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-950 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-900 whitespace-nowrap cursor-pointer"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Connect Gmail to Send
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 w-fit">
        {(
          [
            { id: 'all', label: `All (${roleDrafts.length})` },
            {
              id: 'question_round',
              label: `Selected Questions (${
                roleDrafts.filter((d) => d.outcome === 'question_round' || d.outcome === 'shortlist')
                  .length
              })`,
            },
            {
              id: 'reject',
              label: `Rejections (${roleDrafts.filter((d) => d.outcome === 'reject').length})`,
            },
            {
              id: 'sent',
              label: `Sent (${roleDrafts.filter((d) => d.approvalStatus === 'sent').length})`,
            },
          ] as Array<{ id: MailFilter; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              filter === t.id
                ? 'bg-indigo-100 text-indigo-950'
                : 'text-slate-500 hover:text-indigo-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Quick AI Custom Draft Generator */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-5">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Regenerate custom draft for candidate
            </label>
            <select
              value={composerCandidateId}
              onChange={(e) => setComposerCandidateId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.email || 'no CV email'})
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-4">
            <label className="mb-1 block text-xs font-medium text-slate-600">Email type</label>
            <select
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as OutreachOutcome)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="question_round">Project Questions (Selected)</option>
              <option value="reject">Rejection + Validated Reason & Future Roles</option>
              <option value="shortlist">Interview Invite</option>
              <option value="hold">On Hold Update</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <button
              type="button"
              onClick={() => void handleGenerateAiDraft()}
              disabled={generating || !composerCandidateId}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              {generating ? 'Writing…' : 'Write with Gemini'}
            </button>
          </div>
        </div>
        {error && <p className="mt-2.5 text-xs text-red-700">{error}</p>}
      </div>

      {/* Queue + Editor */}
      {filteredDrafts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
          No email drafts match this filter yet. Click “Auto-Build Missing Drafts” or run
          Auto-Shortlist on the Dashboard.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-4">
            <div className="max-h-[600px] overflow-y-auto rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              {filteredDrafts.map((draft) => {
                const cand = candidates.find((c) => c.id === draft.candidateId);
                const isActive = activeDraft?.id === draft.id;
                const validEmail = isValidEmailAddress(draft.recipientEmail || '');
                return (
                  <button
                    key={draft.id}
                    type="button"
                    onClick={() => setActiveDraftId(draft.id)}
                    className={`w-full px-4 py-3.5 text-left transition-colors cursor-pointer ${
                      isActive ? 'bg-indigo-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-indigo-950">
                        {cand?.name || 'Candidate'}
                      </span>
                      <OutreachStatusText status={draft.approvalStatus} />
                    </div>
                    <p
                      className={`mt-0.5 truncate font-mono text-xs ${
                        validEmail ? 'text-slate-600' : 'text-red-700'
                      }`}
                    >
                      {draft.recipientEmail || 'Missing CV email!'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {draft.outcome === 'reject'
                        ? 'Rejection + Reason'
                        : draft.outcome === 'question_round'
                          ? 'Project Questions'
                          : 'Update'}{' '}
                      · {formatRelativeDate(draft.updatedAt)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="xl:col-span-8">
            {activeDraft && (
              <div className="rounded-2xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
                  <div>
                    <p className="text-sm font-bold text-indigo-950">
                      {activeCandidate?.name || 'Candidate'}
                    </p>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                      <OutreachStatusText status={activeDraft.approvalStatus} />
                      {activeDraft.sentAt && (
                        <span>· Sent {formatRelativeDate(activeDraft.sentAt)}</span>
                      )}
                      {activeDraft.sendError && (
                        <span className="text-red-700">· {activeDraft.sendError}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopy(activeDraft)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedId === activeDraft.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copiedId === activeDraft.id ? 'Copied' : 'Copy'}
                    </button>
                    {isValidEmailAddress(activeDraft.recipientEmail || '') && (
                      <a
                        href={mailtoUrl(activeDraft)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        Mail App
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteDraft(activeDraft.id)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <div className="space-y-4 p-6">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      To (exact CV email)
                    </label>
                    <input
                      type="email"
                      value={activeDraft.recipientEmail}
                      onChange={(e) =>
                        onUpdateDraft(activeDraft.id, {
                          recipientEmail: e.target.value,
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      placeholder="satya.dcee@gmail.com"
                      className={`w-full rounded-lg border px-3 py-2 font-mono text-sm focus:outline-none ${
                        isValidEmailAddress(activeDraft.recipientEmail || '')
                          ? 'border-slate-300 text-indigo-950 focus:border-indigo-600'
                          : 'border-red-300 bg-red-50/40 text-red-900 focus:border-red-500'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Subject
                    </label>
                    <input
                      type="text"
                      value={activeDraft.subject}
                      onChange={(e) =>
                        onUpdateDraft(activeDraft.id, {
                          subject: e.target.value,
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Message Body
                    </label>
                    <textarea
                      rows={11}
                      value={activeDraft.body}
                      onChange={(e) =>
                        onUpdateDraft(activeDraft.id, {
                          body: e.target.value,
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
                    {activeDraft.approvalStatus !== 'sent' && (
                      <>
                        {gmailConnected ? (
                          <button
                            type="button"
                            disabled={!isValidEmailAddress(activeDraft.recipientEmail || '')}
                            onClick={() => onRequestSendDrafts([activeDraft])}
                            className="inline-flex items-center gap-1.5 rounded-full bg-indigo-950 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-900 disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            Send to {activeDraft.recipientEmail || 'CV email'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onConnectGmail}
                            className="inline-flex items-center gap-1.5 rounded-full bg-indigo-950 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-900 cursor-pointer"
                          >
                            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                            Connect Gmail to Send
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
