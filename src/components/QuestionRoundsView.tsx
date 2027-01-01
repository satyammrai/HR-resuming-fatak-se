import { useState } from 'react';
import { Loader2, MailPlus, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { CandidateRecord, JobRole, QuestionItem, QuestionRound } from '../types';
import { generateTailoredQuestions } from '../lib/api';
import { calculateCandidateRank, getEffectiveStatus, makeId } from '../lib/ranking';

interface QuestionRoundsViewProps {
  role: JobRole;
  candidates: CandidateRecord[];
  selectedCandidateId: string | null;
  onSelectCandidateId: (id: string) => void;
  onUpdateQuestionRound: (candidateId: string, round: QuestionRound) => void;
  onOpenOutreachForRound: (candidateId: string) => void;
}

export function QuestionRoundsView({
  role,
  candidates,
  selectedCandidateId,
  onSelectCandidateId,
  onUpdateQuestionRound,
  onOpenOutreachForRound,
}: QuestionRoundsViewProps) {
  // Prioritize selected/shortlisted candidates at top
  const ordered = [...candidates].sort((a, b) => {
    const aSel = a.stage === 'shortlisted' || a.stage === 'question_round' ? 0 : 1;
    const bSel = b.stage === 'shortlisted' || b.stage === 'question_round' ? 0 : 1;
    return aSel - bSel;
  });

  const activeCandidate =
    ordered.find((c) => c.id === selectedCandidateId) || ordered[0] || null;

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customPrompt, setCustomPrompt] = useState('');
  const [customSkill, setCustomSkill] = useState(role.skills[0]?.name || '');

  if (!activeCandidate) {
    return (
      <div className="space-y-6">
        <div className="border-b border-slate-200 pb-5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-indigo-950">
            Project Questions
          </h1>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
          Upload resumes and shortlist the top {role.shortlistPercent}% first to prepare project
          questions.
        </div>
      </div>
    );
  }

  const round = activeCandidate.questionRound;
  const rank = calculateCandidateRank(activeCandidate, role);

  const handleGenerate = async () => {
    setError(null);
    setGenerating(true);
    try {
      const response = await generateTailoredQuestions({
        jobTitle: role.title,
        roundType: round.roundType,
        candidateName: activeCandidate.name,
        requiredSkills: role.skills.map((s) => s.name),
        projects: activeCandidate.projects || [],
        gaps: activeCandidate.gaps,
        skillEvidence: activeCandidate.skillEvidence.map((e) => ({
          skill: e.skill,
          status: getEffectiveStatus(e.status, e.manualOverride),
          evidenceQuote: e.evidenceQuote,
        })),
      });

      const generatedItems: QuestionItem[] = response.questions.slice(0, 4).map((q) => ({
        id: makeId('q'),
        prompt: q.prompt,
        targetSkill: q.targetSkill,
        rationale: q.rationale,
        strongAnswerSignal: q.strongAnswerSignal,
        candidateResponse: '',
        score: null,
        reviewerNote: '',
      }));

      onUpdateQuestionRound(activeCandidate.id, {
        roundType: round.roundType,
        status: 'not_started',
        questions: generatedItems,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate questions.');
    } finally {
      setGenerating(false);
    }
  };

  const updateQuestion = (questionId: string, patch: Partial<QuestionItem>) => {
    const nextQuestions = round.questions.map((q) =>
      q.id === questionId ? { ...q, ...patch } : q
    );
    const anyScored = nextQuestions.some((q) => typeof q.score === 'number');
    onUpdateQuestionRound(activeCandidate.id, {
      ...round,
      status: anyScored ? 'scored' : round.status,
      questions: nextQuestions,
      updatedAt: new Date().toISOString(),
    });
  };

  const removeQuestion = (questionId: string) => {
    onUpdateQuestionRound(activeCandidate.id, {
      ...round,
      questions: round.questions.filter((q) => q.id !== questionId),
      updatedAt: new Date().toISOString(),
    });
  };

  const addCustomQuestion = () => {
    if (!customPrompt.trim()) return;
    onUpdateQuestionRound(activeCandidate.id, {
      ...round,
      questions: [
        ...round.questions,
        {
          id: makeId('q'),
          prompt: customPrompt.trim(),
          targetSkill: customSkill || role.skills[0]?.name || 'Project',
          rationale: 'Added by hiring manager.',
          strongAnswerSignal: 'Concrete project trade-off and result.',
          candidateResponse: '',
          score: null,
          reviewerNote: '',
        },
      ],
      updatedAt: new Date().toISOString(),
    });
    setCustomPrompt('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-indigo-950">
            Project-Related Questions
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Ask 3–4 focused questions based on each shortlisted candidate’s actual projects, send
            them to the email on their CV, and score replies (1–5).
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenOutreachForRound(activeCandidate.id)}
          className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-5 py-2.5 text-xs font-bold text-indigo-950 hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MailPlus className="h-4 w-4" aria-hidden="true" />
          Email Questions to {activeCandidate.name.split(' ')[0]}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold text-slate-700">
              Candidates ({ordered.length})
            </div>
            <ul className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
              {ordered.map((cand) => {
                const isSelected = cand.id === activeCandidate.id;
                const isShort =
                  cand.stage === 'shortlisted' || cand.stage === 'question_round';
                const s = calculateCandidateRank(cand, role);
                return (
                  <li key={cand.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCandidateId(cand.id);
                        setError(null);
                      }}
                      className={`flex w-full items-center justify-between px-4 py-3 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-indigo-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-indigo-950 truncate">
                          {cand.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {isShort ? 'Selected' : 'Other'} · {cand.questionRound.questions.length} Qs
                        </p>
                      </div>
                      <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                        {s.compositeScore}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="space-y-5 xl:col-span-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-indigo-950">{activeCandidate.name}</h2>
                <p className="font-mono text-xs text-slate-500">
                  {activeCandidate.email || 'No CV email'} · Score {rank.compositeScore}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={generating}
                className="inline-flex items-center gap-1.5 rounded-full bg-indigo-950 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-900 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {generating ? 'Generating…' : 'Regenerate 4 Project Qs'}
              </button>
            </div>

            {activeCandidate.projects && activeCandidate.projects.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-4">
                <p className="mb-2 text-xs font-semibold text-slate-700">Projects extracted from CV</p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {activeCandidate.projects.map((p, i) => (
                    <div key={i} className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs">
                      <p className="font-semibold text-indigo-950">{p.name}</p>
                      <p className="text-slate-500">{p.techStack}</p>
                      <p className="mt-1 text-slate-700">{p.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              {error}
            </div>
          )}

          {round.questions.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500">
              No questions generated yet for {activeCandidate.name}. Click “Regenerate 4 Project
              Qs” above.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
              {round.questions.map((q, index) => (
                <div key={q.id} className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono font-semibold">Q{index + 1}</span> ·{' '}
                        {q.targetSkill}
                      </p>
                      <p className="mt-1 text-sm font-semibold leading-relaxed text-indigo-950">
                        {q.prompt}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Strong answer signal: {q.strongAnswerSignal}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeQuestion(q.id)}
                      aria-label={`Remove question ${index + 1}`}
                      className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <textarea
                    rows={2}
                    value={q.candidateResponse}
                    onChange={(e) =>
                      updateQuestion(q.id, { candidateResponse: e.target.value })
                    }
                    placeholder="Paste candidate's written answer once they reply…"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-indigo-600 focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="mr-1 text-xs font-medium text-slate-600">Score:</span>
                      {[1, 2, 3, 4, 5].map((rating) => (
                        <button
                          key={rating}
                          type="button"
                          onClick={() =>
                            updateQuestion(q.id, { score: q.score === rating ? null : rating })
                          }
                          className={`h-7 w-7 rounded-md font-mono text-xs font-bold cursor-pointer ${
                            q.score === rating
                              ? 'bg-indigo-950 text-white'
                              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {rating}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={q.reviewerNote}
                      onChange={(e) => updateQuestion(q.id, { reviewerNote: e.target.value })}
                      placeholder="Short note…"
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-600 focus:outline-none sm:w-56"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="mb-2.5 text-xs font-semibold text-slate-800">Add custom question</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addCustomQuestion();
                }}
                placeholder="Ask a specific project or architecture question…"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              />
              <select
                value={customSkill}
                onChange={(e) => setCustomSkill(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"
              >
                {role.skills.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
                <option value="Project">Project</option>
              </select>
              <button
                type="button"
                onClick={addCustomQuestion}
                disabled={!customPrompt.trim()}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-950 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-900 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
