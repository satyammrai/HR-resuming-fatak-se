import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import type {
  CandidateRecord,
  CandidateStage,
  JobRole,
  OutreachDraft,
  RankedCandidateScore,
} from '../types';
import { stageLabel } from '../lib/ranking';
import { LinkStatusText, OutreachStatusText } from './StatusText';

interface PipelineViewProps {
  role: JobRole;
  rankedCandidates: Array<{ candidate: CandidateRecord; score: RankedCandidateScore }>;
  outreachDrafts: OutreachDraft[];
  onSelectCandidate: (candidateId: string) => void;
  onGoToDashboard: () => void;
  onRunAutoShortlist: () => Promise<void>;
  verifyingAll: boolean;
}

type SortKey = 'composite' | 'skill' | 'name';
type StageFilter = 'all' | CandidateStage;

const STAGE_TABS: Array<{ id: StageFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'shortlisted', label: 'Selected (Top %)' },
  { id: 'rejected', label: 'Not Selected' },
  { id: 'question_round', label: 'Questions Sent' },
  { id: 'new', label: 'Pending' },
];

export function PipelineView({
  role,
  rankedCandidates,
  outreachDrafts,
  onSelectCandidate,
  onGoToDashboard,
  onRunAutoShortlist,
  verifyingAll,
}: PipelineViewProps) {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('composite');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const outreachByCandidate = useMemo(() => {
    const map = new Map<string, OutreachDraft>();
    for (const draft of outreachDrafts) {
      const existing = map.get(draft.candidateId);
      if (!existing || draft.updatedAt > existing.updatedAt) map.set(draft.candidateId, draft);
    }
    return map;
  }, [outreachDrafts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rankedCandidates.filter(({ candidate }) => {
      if (stageFilter !== 'all' && candidate.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        candidate.name.toLowerCase().includes(q) ||
        candidate.email.toLowerCase().includes(q) ||
        candidate.rejectionReason.toLowerCase().includes(q) ||
        candidate.projects.some((p) => p.name.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'composite') cmp = a.score.compositeScore - b.score.compositeScore;
      else if (sortKey === 'skill') cmp = a.score.skillScore - b.score.skillScore;
      else cmp = a.candidate.name.localeCompare(b.candidate.name);
      return sortDir === 'desc' ? -cmp : cmp;
    });
  }, [rankedCandidates, search, stageFilter, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'desc' ? (
      <ArrowDown className="ml-1 inline h-3 w-3" aria-hidden="true" />
    ) : (
      <ArrowUp className="ml-1 inline h-3 w-3" aria-hidden="true" />
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-indigo-950">
            Candidates ({rankedCandidates.length})
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ranked deterministically for <strong>{role.title}</strong>. Click any row to view CV
            email, projects, quotes, overrides, and rejection reason.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void onRunAutoShortlist()}
            disabled={verifyingAll || rankedCandidates.length === 0}
            className="rounded-full bg-indigo-950 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-900 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {verifyingAll ? 'Verifying…' : `Auto-Shortlist Top ${role.shortlistPercent}%`}
          </button>
          <button
            type="button"
            onClick={onGoToDashboard}
            className="rounded-full border border-indigo-200 bg-white px-4 py-2 text-xs font-semibold text-indigo-950 hover:bg-indigo-50 whitespace-nowrap cursor-pointer"
          >
            Upload More
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {STAGE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStageFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                stageFilter === tab.id
                  ? 'bg-indigo-100 text-indigo-950'
                  : 'text-slate-500 hover:text-indigo-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, CV email, project…"
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-indigo-600 focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
          {rankedCandidates.length === 0
            ? 'No resumes uploaded yet. Go to Dashboard to bulk upload 30–50 resumes.'
            : 'No candidates match the selected filter.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 pr-2 pl-4 w-12">Rank</th>
                <th className="py-3 px-3">
                  <button type="button" onClick={() => toggleSort('name')} className="cursor-pointer">
                    Candidate & CV Email{renderSortIcon('name')}
                  </button>
                </th>
                <th className="py-3 px-3 whitespace-nowrap">Status</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  <button type="button" onClick={() => toggleSort('skill')} className="cursor-pointer">
                    Skill{renderSortIcon('skill')}
                  </button>
                </th>
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  <button type="button" onClick={() => toggleSort('composite')} className="cursor-pointer">
                    Total{renderSortIcon('composite')}
                  </button>
                </th>
                <th className="py-3 px-3 whitespace-nowrap">Links</th>
                <th className="py-3 px-3 whitespace-nowrap">Projects / Reason</th>
                <th className="py-3 pr-4 pl-3 whitespace-nowrap">Email</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map(({ candidate, score }, idx) => {
                const outreach = outreachByCandidate.get(candidate.id);
                const worstLink = candidate.links.some((l) => l.verificationStatus === 'broken')
                  ? 'broken'
                  : candidate.links.some((l) => l.verificationStatus === 'warning')
                    ? 'warning'
                    : candidate.links.some((l) => l.verificationStatus === 'verified')
                      ? 'verified'
                      : 'unchecked';

                return (
                  <tr
                    key={candidate.id}
                    onClick={() => onSelectCandidate(candidate.id)}
                    className="cursor-pointer transition-colors hover:bg-indigo-50/40"
                  >
                    <td className="py-3 pr-2 pl-4 font-mono text-xs text-slate-500 tabular-nums">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-indigo-950">{candidate.name}</p>
                      <p className="font-mono text-xs text-slate-500">
                        {candidate.email || 'No email found'}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          candidate.stage === 'shortlisted' || candidate.stage === 'question_round'
                            ? 'text-emerald-700'
                            : candidate.stage === 'rejected'
                              ? 'text-red-700'
                              : 'text-slate-600'
                        }
                      >
                        {stageLabel(candidate.stage)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {score.skillScore}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-sm font-bold text-indigo-950 tabular-nums">
                      {score.compositeScore}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {candidate.links.length === 0 ? (
                        <span className="text-xs text-slate-400">None</span>
                      ) : (
                        <LinkStatusText status={worstLink} />
                      )}
                    </td>
                    <td className="py-3 px-3 max-w-[260px]">
                      {candidate.stage === 'rejected' && candidate.rejectionReason ? (
                        <p className="truncate text-xs text-slate-600">
                          {candidate.rejectionReason}
                        </p>
                      ) : (
                        <p className="truncate text-xs text-slate-600">
                          {candidate.projects.map((p) => p.name).join(', ') ||
                            candidate.highlights[0] ||
                            '—'}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4 pl-3 whitespace-nowrap">
                      {outreach ? (
                        <OutreachStatusText status={outreach.approvalStatus} />
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
