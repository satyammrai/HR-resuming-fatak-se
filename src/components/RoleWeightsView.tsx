import { useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { CandidateRecord, JobRole, RankedCandidateScore, RoleSkill } from '../types';
import { makeId } from '../lib/ranking';

interface RoleWeightsViewProps {
  role: JobRole;
  rankedCandidates: Array<{ candidate: CandidateRecord; score: RankedCandidateScore }>;
  onUpdateRole: (updated: JobRole) => void;
  onCreateRole: (newRole: JobRole) => void;
  onResetDemoData: () => void;
}

export function RoleWeightsView({
  role,
  rankedCandidates,
  onUpdateRole,
  onCreateRole,
  onResetDemoData,
}: RoleWeightsViewProps) {
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillWeight, setNewSkillWeight] = useState(3);
  const [newSkillRequired, setNewSkillRequired] = useState(false);

  const [showCreateRole, setShowCreateRole] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createDept, setCreateDept] = useState('Engineering');
  const [createLocation, setCreateLocation] = useState('Remote');

  const handleSkillChange = (skillId: string, patch: Partial<RoleSkill>) => {
    onUpdateRole({
      ...role,
      updatedAt: new Date().toISOString(),
      skills: role.skills.map((s) => (s.id === skillId ? { ...s, ...patch } : s)),
    });
  };

  const handleRemoveSkill = (skillId: string) => {
    if (role.skills.length <= 1) return;
    onUpdateRole({
      ...role,
      updatedAt: new Date().toISOString(),
      skills: role.skills.filter((s) => s.id !== skillId),
    });
  };

  const handleAddSkill = () => {
    const trimmed = newSkillName.trim();
    if (!trimmed) return;
    if (role.skills.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) return;
    onUpdateRole({
      ...role,
      updatedAt: new Date().toISOString(),
      skills: [
        ...role.skills,
        { id: makeId('sk'), name: trimmed, weight: newSkillWeight, required: newSkillRequired },
      ],
    });
    setNewSkillName('');
    setNewSkillWeight(3);
    setNewSkillRequired(false);
  };

  const handleCreateRole = () => {
    if (!createTitle.trim()) return;
    const created: JobRole = {
      id: makeId('role'),
      title: createTitle.trim(),
      department: createDept.trim() || 'Team',
      companyName: role.companyName,
      location: createLocation.trim() || 'Remote',
      employmentType: 'Full Time',
      senderName: role.senderName,
      description: '',
      shortlistPercent: role.shortlistPercent || 10,
      linkBonusWeight: 6,
      questionRoundWeight: 20,
      updatedAt: new Date().toISOString(),
      skills: [
        { id: makeId('sk'), name: 'Core Domain Skill', weight: 5, required: true },
        { id: makeId('sk'), name: 'Systems & Execution', weight: 4, required: true },
        { id: makeId('sk'), name: 'Communication & Writing', weight: 3, required: false },
      ],
    };
    onCreateRole(created);
    setCreateTitle('');
    setShowCreateRole(false);
  };

  const totalWeight = role.skills.reduce((sum, s) => sum + s.weight, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Role & Deterministic Weights
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Adjust skill weights, required flags, link bonus, and question round weighting. Every
            candidate in your pipeline re-ranks immediately using the updated formula.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onResetDemoData}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Sample Data
          </button>
          <button
            type="button"
            onClick={() => setShowCreateRole((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Role
          </button>
        </div>
      </div>

      {showCreateRole && (
        <div className="rounded-md border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Create a new hiring role</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Role title</label>
              <input
                type="text"
                value={createTitle}
                onChange={(e) => setCreateTitle(e.target.value)}
                placeholder="e.g. Data Platform Engineer"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Department</label>
              <input
                type="text"
                value={createDept}
                onChange={(e) => setCreateDept(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Location</label>
              <input
                type="text"
                value={createLocation}
                onChange={(e) => setCreateLocation(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateRole(false)}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCreateRole}
              disabled={!createTitle.trim()}
              className="rounded-md bg-teal-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
            >
              Create Role
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        {/* Role Metadata & Skill Weights */}
        <div className="space-y-6 xl:col-span-8">
          <div className="rounded-md border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Role profile & outreach defaults</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Role title</label>
                <input
                  type="text"
                  value={role.title}
                  onChange={(e) => onUpdateRole({ ...role, title: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Company name</label>
                <input
                  type="text"
                  value={role.companyName}
                  onChange={(e) => onUpdateRole({ ...role, companyName: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Location</label>
                <input
                  type="text"
                  value={role.location}
                  onChange={(e) => onUpdateRole({ ...role, location: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  HR sender signature
                </label>
                <input
                  type="text"
                  value={role.senderName}
                  onChange={(e) => onUpdateRole({ ...role, senderName: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Role context (passed to Gemini during screening)
              </label>
              <textarea
                rows={3}
                value={role.description}
                onChange={(e) => onUpdateRole({ ...role, description: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm leading-relaxed focus:border-teal-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Weighted skill rubric</h2>
                <p className="text-xs text-slate-500">
                  Verified = 100% weight · Partial = 50% weight · Missing = 0%
                </p>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                Total weight: {totalWeight}
              </span>
            </div>

            <div className="divide-y divide-slate-200">
              {role.skills.map((skill) => {
                const share = totalWeight > 0 ? Math.round((skill.weight / totalWeight) * 100) : 0;
                return (
                  <div
                    key={skill.id}
                    className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <input
                        type="text"
                        value={skill.name}
                        onChange={(e) => handleSkillChange(skill.id, { name: e.target.value })}
                        aria-label="Skill name"
                        className="w-full max-w-xs border-b border-transparent bg-transparent text-sm font-medium text-slate-900 focus:border-teal-700 focus:outline-none"
                      />
                      <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={skill.required}
                            onChange={(e) =>
                              handleSkillChange(skill.id, { required: e.target.checked })
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
                          />
                          Required
                        </label>
                        <span className="font-mono tabular-nums">{share}% of skill score</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={1}
                          max={5}
                          step={1}
                          value={skill.weight}
                          onChange={(e) =>
                            handleSkillChange(skill.id, { weight: Number(e.target.value) })
                          }
                          aria-label={`Weight for ${skill.name}`}
                          className="h-1.5 w-24 accent-teal-700 cursor-pointer"
                        />
                        <span className="w-10 text-right font-mono text-xs font-semibold text-slate-800 tabular-nums">
                          {skill.weight}/5
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(skill.id)}
                        disabled={role.skills.length <= 1}
                        aria-label={`Remove ${skill.name}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-700 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:flex-row sm:items-center">
              <input
                type="text"
                value={newSkillName}
                onChange={(e) => setNewSkillName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddSkill();
                }}
                placeholder="Add new skill (e.g. Kubernetes, GraphQL)…"
                className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-teal-700 focus:outline-none"
              />
              <div className="flex items-center gap-3 shrink-0">
                <select
                  value={newSkillWeight}
                  onChange={(e) => setNewSkillWeight(Number(e.target.value))}
                  aria-label="New skill weight"
                  className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-700"
                >
                  {[1, 2, 3, 4, 5].map((w) => (
                    <option key={w} value={w}>
                      Weight {w}/5
                    </option>
                  ))}
                </select>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={newSkillRequired}
                    onChange={(e) => setNewSkillRequired(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
                  />
                  Required
                </label>
                <button
                  type="button"
                  onClick={handleAddSkill}
                  disabled={!newSkillName.trim()}
                  className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  Add Skill
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Formula Controls & Live Ranking Preview */}
        <div className="space-y-6 xl:col-span-4">
          <div className="rounded-md border border-slate-200 bg-white p-5 space-y-5">
            <h2 className="text-sm font-semibold text-slate-900">Ranking formula balance</h2>
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Verified link bonus</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  Up to +{role.linkBonusWeight} pts
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={role.linkBonusWeight}
                onChange={(e) =>
                  onUpdateRole({ ...role, linkBonusWeight: Number(e.target.value) })
                }
                className="mt-2 h-1.5 w-full accent-teal-700 cursor-pointer"
              />
              <p className="mt-1 text-xs text-slate-500">
                Awarded proportionally when GitHub or portfolio links respond live (total capped at
                100).
              </p>
            </div>

            <div className="border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Question round share</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {role.questionRoundWeight}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={5}
                value={role.questionRoundWeight}
                onChange={(e) =>
                  onUpdateRole({ ...role, questionRoundWeight: Number(e.target.value) })
                }
                className="mt-2 h-1.5 w-full accent-teal-700 cursor-pointer"
              />
              <p className="mt-1 text-xs text-slate-500">
                Applied only after HR scores at least one question response (1–5 rubric).
              </p>
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">Live ranking preview</h2>
            </div>
            {rankedCandidates.length === 0 ? (
              <p className="px-5 py-6 text-xs text-slate-500">
                Screen candidates to preview weight changes live.
              </p>
            ) : (
              <ol className="divide-y divide-slate-200">
                {rankedCandidates.map(({ candidate, score }, idx) => (
                  <li
                    key={candidate.id}
                    className="flex items-center justify-between px-5 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <span className="mr-2 font-mono text-xs text-slate-400 tabular-nums">
                        {idx + 1}.
                      </span>
                      <span className="font-medium text-slate-900">{candidate.name}</span>
                    </div>
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {score.compositeScore}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
