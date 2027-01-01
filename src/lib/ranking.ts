import type {
  CandidateRecord,
  EvidenceStatus,
  JobRole,
  OutreachDraft,
  RankedCandidateScore,
  ScoreBreakdownItem,
} from '../types';

export function getEffectiveStatus(
  status: EvidenceStatus,
  override?: EvidenceStatus | null
): EvidenceStatus {
  return override || status;
}

function statusFactor(status: EvidenceStatus): number {
  if (status === 'verified') return 1;
  if (status === 'partial') return 0.5;
  return 0;
}

export function calculateCandidateRank(
  candidate: CandidateRecord,
  role: JobRole
): RankedCandidateScore {
  const evidenceMap = new Map(
    candidate.skillEvidence.map((item) => [item.skill.trim().toLowerCase(), item])
  );

  let totalWeight = 0;
  let earnedWeight = 0;
  let verifiedCount = 0;
  let partialCount = 0;
  let missingCount = 0;
  const missingRequired: string[] = [];
  const breakdown: ScoreBreakdownItem[] = [];

  for (const skill of role.skills) {
    const weight = Math.max(1, Math.min(5, skill.weight));
    totalWeight += weight;

    const match = evidenceMap.get(skill.name.trim().toLowerCase());
    const effectiveStatus: EvidenceStatus = match
      ? getEffectiveStatus(match.status, match.manualOverride)
      : 'missing';

    if (effectiveStatus === 'verified') verifiedCount += 1;
    else if (effectiveStatus === 'partial') partialCount += 1;
    else {
      missingCount += 1;
      if (skill.required) missingRequired.push(skill.name);
    }

    const earned = weight * statusFactor(effectiveStatus);
    earnedWeight += earned;

    breakdown.push({
      skill: skill.name,
      weight,
      required: skill.required,
      effectiveStatus,
      isOverridden: Boolean(match?.manualOverride),
      pointsEarned: Number(earned.toFixed(2)),
      pointsPossible: weight,
    });
  }

  const skillScore = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;

  const maxLinkBonus = Math.max(0, Math.min(10, role.linkBonusWeight));
  const verifiedLinks = candidate.links.filter((l) => l.verificationStatus === 'verified').length;
  const linkBonus =
    candidate.links.length > 0 && verifiedLinks > 0
      ? Math.min(
          maxLinkBonus,
          Math.round((verifiedLinks / Math.min(2, candidate.links.length)) * maxLinkBonus)
        )
      : 0;

  const evidenceScore = Math.min(100, skillScore + linkBonus);

  const scoredQuestions = candidate.questionRound.questions.filter(
    (q) => typeof q.score === 'number' && q.score >= 1 && q.score <= 5
  );
  const questionRoundScore =
    scoredQuestions.length > 0
      ? Math.round(
          (scoredQuestions.reduce((acc, q) => acc + (q.score ?? 0), 0) /
            (scoredQuestions.length * 5)) *
            100
        )
      : null;

  const qrWeightRatio = Math.max(0, Math.min(40, role.questionRoundWeight)) / 100;
  const compositeScore =
    questionRoundScore !== null
      ? Math.round(evidenceScore * (1 - qrWeightRatio) + questionRoundScore * qrWeightRatio)
      : evidenceScore;

  return {
    skillScore,
    linkBonus,
    evidenceScore,
    questionRoundScore,
    compositeScore,
    verifiedCount,
    partialCount,
    missingCount,
    missingRequired,
    breakdown,
  };
}

export function buildValidatedRejectionEmail(
  candidate: CandidateRecord,
  role: JobRole,
  score: RankedCandidateScore
): Pick<OutreachDraft, 'subject' | 'body' | 'recipientEmail'> {
  const missingList = score.missingRequired.length
    ? score.missingRequired.join(', ')
    : score.breakdown
        .filter((b) => b.effectiveStatus === 'missing')
        .map((b) => b.skill)
        .slice(0, 3)
        .join(', ');

  const reason =
    candidate.rejectionReason?.trim() ||
    (missingList
      ? `For this cohort, we prioritized candidates with stronger demonstrated project evidence in ${missingList}.`
      : `Our top ${role.shortlistPercent}% shortlist matched the specific project depth required for ${role.title} slightly more closely.`);

  const strengthLine = candidate.highlights[0]
    ? `We especially appreciated: ${candidate.highlights[0]}.`
    : candidate.projects[0]
      ? `We appreciated seeing your work on ${candidate.projects[0].name}.`
      : `Thank you for taking the time to share your background with ${role.companyName}.`;

  const body = [
    `Hi ${candidate.name},`,
    '',
    `Thank you for applying for the ${role.title} position at ${role.companyName}. ${strengthLine}`,
    '',
    `After reviewing all applications against the role requirements, we will not be moving forward with your application for this round. ${reason}`,
    '',
    `Please don't be discouraged—we will keep your profile on file for future opportunities at ${role.companyName} that align more closely with your strengths and experience, and we warmly encourage you to apply to upcoming openings.`,
    '',
    `Wishing you the very best in your next role,`,
    role.senderName,
    role.companyName,
  ].join('\n');

  return {
    recipientEmail: candidate.email,
    subject: `Update on your application for ${role.title} — ${role.companyName}`,
    body,
  };
}

export function buildProjectQuestionsEmail(
  candidate: CandidateRecord,
  role: JobRole
): Pick<OutreachDraft, 'subject' | 'body' | 'recipientEmail'> {
  const questions = candidate.questionRound.questions.slice(0, 4);
  const questionBlock =
    questions.length > 0
      ? questions.map((q, idx) => `${idx + 1}. ${q.prompt}`).join('\n\n')
      : `1. Walk us through the most challenging project on your resume and the key trade-off you made.\n\n2. Which part of the ${role.title} stack are you most confident shipping independently?`;

  const body = [
    `Hi ${candidate.name},`,
    '',
    `Congratulations! You have been shortlisted in the top ${role.shortlistPercent}% of applicants for the ${role.title} role at ${role.companyName}.`,
    '',
    `Before we schedule a live conversation, could you reply to this email with brief answers (a short paragraph each) to the following project-related questions?`,
    '',
    questionBlock,
    '',
    `We look forward to learning more about your work.`,
    '',
    `Best regards,`,
    role.senderName,
    role.companyName,
  ].join('\n');

  return {
    recipientEmail: candidate.email,
    subject: `Shortlisted: Quick project questions for ${role.title} — ${role.companyName}`,
    body,
  };
}

export function exportPipelineCsv(
  role: JobRole,
  ranked: Array<{ candidate: CandidateRecord; score: RankedCandidateScore }>,
  outreach: OutreachDraft[]
) {
  const escape = (val: string | number | null | undefined) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };

  const outreachByCand = new Map<string, OutreachDraft>();
  for (const d of outreach) {
    if (d.roleId === role.id) {
      const prev = outreachByCand.get(d.candidateId);
      if (!prev || d.updatedAt > prev.updatedAt) outreachByCand.set(d.candidateId, d);
    }
  }

  const header = [
    'Rank',
    'Name',
    'CV Email',
    'Stage',
    'Total Score',
    'Skill Score',
    'Link Bonus',
    'Q-Round Score',
    'Verified Skills',
    'Missing Required',
    'Validated Rejection Reason',
    'Project Questions',
    'Email Status',
    'Sent At',
  ];

  const rows = ranked.map(({ candidate, score }, idx) => {
    const mail = outreachByCand.get(candidate.id);
    return [
      idx + 1,
      candidate.name,
      candidate.email,
      stageLabel(candidate.stage),
      score.compositeScore,
      score.skillScore,
      score.linkBonus,
      score.questionRoundScore ?? '',
      score.verifiedCount,
      score.missingRequired.join('; '),
      candidate.rejectionReason || '',
      candidate.questionRound.questions.map((q, i) => `Q${i + 1}: ${q.prompt}`).join(' | '),
      mail ? mail.approvalStatus : 'not_drafted',
      mail?.sentAt ?? '',
    ]
      .map(escape)
      .join(',');
  });

  const csv = [header.map(escape).join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${role.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_hiring_report.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return formatRelativeDate(iso);
}

export function stageLabel(stage: CandidateRecord['stage']): string {
  switch (stage) {
    case 'new':
      return 'Pending';
    case 'shortlisted':
      return 'Selected (Top %)';
    case 'question_round':
      return 'Questions Sent';
    case 'hold':
      return 'On Hold';
    case 'rejected':
      return 'Not Selected';
  }
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
