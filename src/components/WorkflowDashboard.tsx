import { useRef, useState, type DragEvent } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Mail,
  MessageSquareText,
  UploadCloud,
  Zap,
} from 'lucide-react';
import type {
  ActivityEvent,
  BulkQueueItem,
  CandidateRecord,
  JobRole,
  OutreachDraft,
  RankedCandidateScore,
} from '../types';
import { exportPipelineCsv, formatTimeAgo } from '../lib/ranking';

interface WorkflowDashboardProps {
  role: JobRole;
  rankedCandidates: Array<{ candidate: CandidateRecord; score: RankedCandidateScore }>;
  outreachDrafts: OutreachDraft[];
  activities: ActivityEvent[];
  bulkQueue: BulkQueueItem[];
  bulkRunning: boolean;
  verifyingAll: boolean;
  gmailConnected: boolean;
  onUploadFiles: (files: File[]) => void;
  onBulkPasteResumes: (rawText: string) => void;
  onUpdateShortlistPercent: (pct: number) => void;
  onRunAutoShortlist: () => Promise<void>;
  onViewJobDetails: () => void;
  onViewSelected: () => void;
  onViewQuestions: () => void;
  onViewEmails: () => void;
  onSendAllRejections: () => void;
  onClearSampleData: () => void;
}

export function WorkflowDashboard({
  role,
  rankedCandidates,
  outreachDrafts,
  activities,
  bulkQueue,
  bulkRunning,
  verifyingAll,
  gmailConnected,
  onUploadFiles,
  onBulkPasteResumes,
  onUpdateShortlistPercent,
  onRunAutoShortlist,
  onViewJobDetails,
  onViewSelected,
  onViewQuestions,
  onViewEmails,
  onSendAllRejections,
  onClearSampleData,
}: WorkflowDashboardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteInput, setPasteInput] = useState('');

  const totalCount = rankedCandidates.length;
  const selectedList = rankedCandidates.filter(
    (x) => x.candidate.stage === 'shortlisted' || x.candidate.stage === 'question_round'
  );
  const rejectedList = rankedCandidates.filter((x) => x.candidate.stage === 'rejected');

  const roleDrafts = outreachDrafts.filter((d) => d.roleId === role.id);
  const rejectionDrafts = roleDrafts.filter((d) => d.outcome === 'reject');
  const sentRejections = rejectionDrafts.filter((d) => d.approvalStatus === 'sent').length;
  const unsentRejections = rejectionDrafts.filter((d) => d.approvalStatus !== 'sent').length;

  const emailsExtractedCount = rankedCandidates.filter(
    (x) => x.candidate.email && x.candidate.email.includes('@')
  ).length;
  const verifiedLinksCount = rankedCandidates.reduce(
    (sum, x) =>
      sum + x.candidate.links.filter((l) => l.verificationStatus === 'verified').length,
    0
  );

  // Sample project questions preview from top selected candidate
  const sampleQuestions = selectedList
    .flatMap((x) => x.candidate.questionRound.questions.map((q) => q.prompt))
    .slice(0, 3);

  // Sample validated rejection reason preview
  const sampleRejectionCandidate = rejectedList[0]?.candidate || null;

  // Bulk queue progress math
  const queueTotal = bulkQueue.length;
  const queueDone = bulkQueue.filter((q) => q.status === 'done' || q.status === 'error').length;
  const queueErrors = bulkQueue.filter((q) => q.status === 'error').length;

  // SVG Donut ring calculation
  const pct = Math.max(5, Math.min(50, role.shortlistPercent || 10));
  const targetShortlistCount =
    totalCount > 0 ? Math.max(1, Math.ceil((totalCount * pct) / 100)) : 0;
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).slice(0, 50);
    onUploadFiles(files);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    handleFilesSelected(e.dataTransfer.files);
  };

  const roleActivities = activities.filter((a) => a.roleId === role.id).slice(0, 4);

  return (
    <div className="space-y-5">
      {/* Welcome Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-amber-200/70 bg-gradient-to-r from-[#FBE2C6] via-[#F9D8C8] to-[#F5CFCB] px-6 py-6 sm:px-8">
        <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-indigo-950 sm:text-3xl">
              Welcome, Hiring Manager!
            </h1>
            <p className="mt-1 text-sm text-indigo-950/75">
              Upload 30–50 resumes together, verify & shortlist the top {pct}%, ask project
              questions, and email everyone with clear reasons.
            </p>
          </div>
          {totalCount > 0 && (
            <button
              type="button"
              onClick={onClearSampleData}
              className="self-start rounded-lg border border-indigo-950/15 bg-white/75 px-3.5 py-2 text-xs font-medium text-indigo-950 hover:bg-white whitespace-nowrap shrink-0 cursor-pointer sm:self-center"
            >
              Clear All Resumes
            </button>
          )}
        </div>
      </section>

      {/* Job Details Card */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-medium text-slate-500">Job Details</p>
            <h2 className="font-display text-lg font-bold text-indigo-950">{role.title}</h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {role.location} · {role.employmentType} · {role.skills.length} weighted skills
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onViewJobDetails}
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-indigo-100/80 px-5 py-2.5 text-xs font-semibold text-indigo-900 transition-colors hover:bg-indigo-200/80 whitespace-nowrap shrink-0 cursor-pointer"
        >
          View Job Description
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </section>

      {/* STEP 1: Upload Resumes (Bulk 30-50+) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 font-mono text-sm font-bold text-white">
              1
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-indigo-950">Upload Resumes</h2>
              <p className="text-xs text-slate-500">
                Upload 30–50 resumes at once (PDF, DOCX, TXT, or MD) — exact CV emails and projects
                are extracted automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowPasteBox((v) => !v)}
            className="text-xs font-medium text-indigo-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showPasteBox ? 'Hide Paste Box' : 'Paste Text Instead'}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors lg:col-span-8 ${
              dragActive
                ? 'border-indigo-500 bg-indigo-50/70'
                : 'border-indigo-200 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <UploadCloud className="h-9 w-9 text-indigo-500" aria-hidden="true" />
            <p className="mt-2.5 text-sm font-bold text-indigo-950">Drag & Drop Resumes Here</p>
            <p className="my-1 text-xs text-slate-400">or</p>
            <span className="inline-flex items-center gap-2 rounded-lg bg-indigo-950 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-900">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Choose Files
            </span>
            <p className="mt-3 text-xs text-slate-500">
              Supports PDF, DOCX, TXT, MD · Up to 50 files per batch · Max 5 MB each
            </p>
          </div>

          {/* Upload Status Box */}
          <div
            className={`flex flex-col items-center justify-center rounded-xl px-5 py-6 text-center lg:col-span-4 ${
              bulkRunning
                ? 'border border-indigo-200 bg-indigo-50/80'
                : totalCount > 0
                  ? 'border border-emerald-200 bg-emerald-50/90'
                  : 'border border-slate-200 bg-slate-50'
            }`}
          >
            {bulkRunning ? (
              <>
                <Loader2 className="h-9 w-9 animate-spin text-indigo-600" aria-hidden="true" />
                <p className="mt-3 font-display text-base font-bold text-indigo-950 tabular-nums">
                  Screening {queueDone} / {queueTotal}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Extracting CV emails, projects & skill evidence…
                </p>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-indigo-100">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-300"
                    style={{
                      width: `${queueTotal > 0 ? Math.round((queueDone / queueTotal) * 100) : 0}%`,
                    }}
                  />
                </div>
              </>
            ) : (
              <>
                <CheckCircle2
                  className={`h-10 w-10 ${
                    totalCount > 0 ? 'text-emerald-600' : 'text-slate-300'
                  }`}
                  aria-hidden="true"
                />
                <p className="mt-3 font-display text-lg font-bold text-indigo-950 tabular-nums">
                  {totalCount} Resume{totalCount === 1 ? '' : 's'} Ready
                </p>
                <p className="mt-1 text-xs text-slate-600 tabular-nums">
                  {emailsExtractedCount} CV email{emailsExtractedCount === 1 ? '' : 's'} captured
                  {queueErrors > 0 ? ` · ${queueErrors} failed` : ''}
                </p>
              </>
            )}
          </div>
        </div>

        {/* Optional Bulk Text Paste */}
        {showPasteBox && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <label htmlFor="bulk-paste-input" className="mb-1.5 block text-xs font-semibold text-slate-800">
              Paste one or multiple resumes (separate multiple CVs with a line containing <code>---</code>)
            </label>
            <textarea
              id="bulk-paste-input"
              rows={6}
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder={`Name: Satya Rai\nEmail: satya.dcee@gmail.com\nProjects: ...\n---\nName: Next Candidate\nEmail: candidate2@example.com\n...`}
              className="w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteBox(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkRunning || pasteInput.trim().length < 25}
                onClick={() => {
                  onBulkPasteResumes(pasteInput);
                  setPasteInput('');
                  setShowPasteBox(false);
                }}
                className="rounded-lg bg-indigo-950 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-900 disabled:opacity-50 cursor-pointer"
              >
                Screen Pasted Resumes
              </button>
            </div>
          </div>
        )}

        {/* Per-file status strip if errors or active queue */}
        {bulkQueue.length > 0 && (
          <div className="mt-4 max-h-40 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
            {bulkQueue.slice(0, 50).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-medium text-slate-800 truncate">{item.fileName}</span>
                  {item.candidateEmail && (
                    <span className="ml-2 font-mono text-slate-500">{item.candidateEmail}</span>
                  )}
                  {item.status === 'error' && item.message && (
                    <p className="text-red-700">{item.message}</p>
                  )}
                </div>
                <span
                  className={`font-medium shrink-0 ${
                    item.status === 'done'
                      ? 'text-emerald-700'
                      : item.status === 'error'
                        ? 'text-red-700'
                        : item.status === 'processing'
                          ? 'text-indigo-700'
                          : 'text-slate-400'
                  }`}
                >
                  {item.status === 'done'
                    ? 'Verified'
                    : item.status === 'error'
                      ? 'Failed'
                      : item.status === 'processing'
                        ? 'Screening…'
                        : 'Queued'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* STEP 2: Auto-Shortlist Top 10% */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 font-mono text-sm font-bold text-white">
              2
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-indigo-950">
                Auto-Shortlist Top {pct}%
              </h2>
              <p className="text-xs text-slate-500">
                Ranks every CV against your Job Description, verifies live GitHub/portfolio links,
                and auto-prepares project questions & rejection reasons.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 shrink-0">
            {[10, 15, 20, 25].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => onUpdateShortlistPercent(value)}
                className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold tabular-nums cursor-pointer ${
                  pct === value
                    ? 'bg-white text-indigo-950 shadow-xs'
                    : 'text-slate-500 hover:text-indigo-900'
                }`}
              >
                {value}%
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-6">
            {/* Donut Progress Ring */}
            <div className="relative h-20 w-20 shrink-0">
              <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90" aria-hidden="true">
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  stroke="#DCFCE7"
                  strokeWidth="8"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  stroke="#16A34A"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center font-mono text-sm font-bold text-indigo-950 tabular-nums">
                {pct}%
              </span>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">Top Candidates Selected</p>
              <p className="font-mono text-2xl font-bold text-indigo-950 tabular-nums">
                {selectedList.length} / {totalCount}
              </p>
              <p className="text-xs text-slate-500">
                Target shortlist at {pct}%: {targetShortlistCount} candidate
                {targetShortlistCount === 1 ? '' : 's'}
              </p>
            </div>

            <div className="hidden h-12 w-px bg-slate-200 sm:block" aria-hidden="true" />

            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
              <div className="text-xs leading-relaxed text-slate-700">
                <p className="font-semibold text-indigo-950">
                  {verifiedLinksCount} link{verifiedLinksCount === 1 ? '' : 's'} verified live
                </p>
                <p className="text-slate-500">
                  {emailsExtractedCount} of {totalCount} CVs have valid email addresses
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void onRunAutoShortlist()}
              disabled={verifyingAll || bulkRunning || totalCount === 0}
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-950 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-900 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              {verifyingAll && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              {verifyingAll ? 'Verifying…' : `Verify & Shortlist Top ${pct}%`}
            </button>
            <button
              type="button"
              onClick={onViewSelected}
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100/80 px-5 py-2.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-200/80 whitespace-nowrap cursor-pointer"
            >
              View Selected ({selectedList.length})
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* STEP 3: Ask Project Related Questions */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-start gap-3.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 font-mono text-sm font-bold text-white">
            3
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-indigo-950">
              Ask Project Related Questions
            </h2>
            <p className="text-xs text-slate-500">
              3–4 tailored questions tied directly to each shortlisted candidate’s own projects.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3.5 rounded-xl bg-indigo-50/70 px-5 py-4 shrink-0">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                <MessageSquareText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs text-slate-600">Shortlisted Ready</p>
                <p className="font-display text-lg font-bold text-indigo-950 tabular-nums">
                  {selectedList.length} Candidate{selectedList.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            <ul className="space-y-2 text-xs text-slate-700">
              {(sampleQuestions.length > 0
                ? sampleQuestions
                : [
                    'Run auto-shortlist to generate 3–4 project-specific questions for each top candidate.',
                  ]
              ).map((q, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span className="line-clamp-2 max-w-md leading-relaxed">{q}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={onViewQuestions}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-amber-300 px-5 py-2.5 text-xs font-bold text-indigo-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            View & Send Questions
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* STEP 4: Notify Other Candidates with Validated Reason */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-start gap-3.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 font-mono text-sm font-bold text-white">
            4
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-indigo-950">
              Notify Other Candidates with Reason
            </h2>
            <p className="text-xs text-slate-500">
              Emails go directly to each candidate’s CV email with a validated skill-gap reason and
              encouragement for future opportunities.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3.5 rounded-xl bg-indigo-50/70 px-5 py-4 shrink-0">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                <Mail className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs text-slate-600">Not Selected</p>
                <p className="font-display text-lg font-bold text-indigo-950 tabular-nums">
                  {rejectedList.length} / {totalCount}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 shrink-0">
              <CheckCircle2
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  sentRejections > 0 ? 'text-emerald-600' : 'text-indigo-400'
                }`}
                aria-hidden="true"
              />
              <div className="text-xs">
                <p className="font-semibold text-indigo-950 tabular-nums">
                  {sentRejections} sent · {unsentRejections} ready
                </p>
                <p className="text-slate-500">
                  {gmailConnected ? 'Gmail connected' : 'Connect Gmail to send live'}
                </p>
              </div>
            </div>

            <div className="min-w-0 flex-1 rounded-xl bg-indigo-50/75 px-4 py-3 text-xs leading-relaxed text-indigo-950">
              <p className="font-semibold text-indigo-900">
                {sampleRejectionCandidate
                  ? `Preview → ${sampleRejectionCandidate.email || 'no CV email'}`
                  : 'Example validated reason'}
              </p>
              <p className="mt-1 line-clamp-2 text-slate-700">
                {sampleRejectionCandidate?.rejectionReason ||
                  '“After reviewing your projects against the role requirements, we prioritized candidates with stronger demonstrated experience in the core stack. We will keep your profile on file for future opportunities.”'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {unsentRejections > 0 && gmailConnected && (
              <button
                type="button"
                onClick={onSendAllRejections}
                className="inline-flex items-center gap-1.5 rounded-full bg-indigo-950 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-900 whitespace-nowrap cursor-pointer"
              >
                Send All ({unsentRejections})
              </button>
            )}
            <button
              type="button"
              onClick={onViewEmails}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-indigo-200 bg-white px-5 py-2.5 text-xs font-semibold text-indigo-950 hover:bg-indigo-50 whitespace-nowrap cursor-pointer"
            >
              Review Emails
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Bottom Row: Recent Activity + Final Report */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Zap className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="font-display text-base font-bold text-indigo-950">Recent Activity</h2>
          </div>
          {roleActivities.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              Actions like bulk uploads, shortlisting, and Gmail sends will appear here.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {roleActivities.map((act) => (
                <li key={act.id} className="flex items-center justify-between gap-4 py-2.5 text-xs">
                  <span className="text-slate-700">{act.text}</span>
                  <span className="shrink-0 font-mono text-slate-400 tabular-nums">
                    {formatTimeAgo(act.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-emerald-50/90 p-6 lg:col-span-5">
          <div>
            <h2 className="font-display text-lg font-bold text-indigo-950">
              {sentRejections > 0 && selectedList.length > 0
                ? 'Hiring Round On Track!'
                : 'Export Full Screening Report'}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
              Download every candidate’s rank, exact CV email, match score, validated rejection
              reason, project questions, and email status as a CSV file.
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportPipelineCsv(role, rankedCandidates, outreachDrafts)}
            disabled={totalCount === 0}
            className="mt-5 inline-flex items-center justify-center gap-2 self-start rounded-full bg-indigo-950 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-900 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Final Report
          </button>
        </section>
      </div>
    </div>
  );
}
