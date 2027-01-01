export type EvidenceStatus = 'verified' | 'partial' | 'missing';

export type CandidateStage =
  | 'new'
  | 'shortlisted'
  | 'question_round'
  | 'hold'
  | 'rejected';

export type LinkType = 'github' | 'linkedin' | 'portfolio' | 'other';

export type OutreachOutcome = 'shortlist' | 'question_round' | 'hold' | 'reject';

export type OutreachApprovalStatus = 'draft' | 'changes_requested' | 'approved' | 'sent';

export interface RoleSkill {
  id: string;
  name: string;
  weight: number; // 1 to 5
  required: boolean;
}

export interface JobRole {
  id: string;
  title: string;
  department: string;
  companyName: string;
  location: string;
  employmentType: string;
  senderName: string;
  description: string;
  shortlistPercent: number; // e.g., 10 for top 10%
  linkBonusWeight: number; // max bonus points (0 to 10) for verified external links
  questionRoundWeight: number; // % weight (0 to 40) when question round is scored
  skills: RoleSkill[];
  updatedAt: string;
}

export interface CandidateProject {
  name: string;
  techStack: string;
  description: string;
}

export interface SkillEvidenceItem {
  skill: string;
  status: EvidenceStatus;
  manualOverride?: EvidenceStatus | null;
  evidenceQuote: string;
  context: string;
  estimatedYears?: string;
}

export interface CandidateLink {
  id: string;
  url: string;
  normalizedUrl?: string;
  type: LinkType;
  label: string;
  verificationStatus: 'unchecked' | 'verified' | 'warning' | 'broken';
  statusCode?: number | null;
  statusLabel?: string;
  pageTitle?: string;
  signalSummary?: string;
  checkedAt?: string;
}

export interface QuestionItem {
  id: string;
  prompt: string;
  targetSkill: string;
  rationale: string;
  strongAnswerSignal: string;
  candidateResponse: string;
  score: number | null; // 1 to 5
  reviewerNote: string;
}

export interface QuestionRound {
  roundType: 'technical' | 'verification' | 'behavioral';
  status: 'not_started' | 'sent' | 'completed' | 'scored';
  questions: QuestionItem[];
  updatedAt: string;
}

export interface OutreachDraft {
  id: string;
  candidateId: string;
  roleId: string;
  recipientEmail: string; // exact email extracted from CV
  outcome: OutreachOutcome;
  subject: string;
  body: string;
  tone: 'concise' | 'warm' | 'direct';
  approvalStatus: OutreachApprovalStatus;
  approvedBy?: string;
  approvedAt?: string;
  sentAt?: string;
  sendError?: string;
  gmailMessageId?: string;
  reviewerComment?: string;
  updatedAt: string;
}

export interface CandidateRecord {
  id: string;
  roleId: string;
  name: string;
  email: string; // exact CV email e.g. satya.dcee@gmail.com
  location: string;
  currentRole: string;
  yearsExperience: string;
  summary: string;
  stage: CandidateStage;
  sourceFileName: string;
  resumeText: string;
  projects: CandidateProject[];
  highlights: string[];
  gaps: string[];
  rejectionReason: string; // validated gap-based rejection reason
  skillEvidence: SkillEvidenceItem[];
  links: CandidateLink[];
  questionRound: QuestionRound;
  addedAt: string;
  reviewedAt?: string;
  notes: string;
}

export interface ActivityEvent {
  id: string;
  roleId: string;
  text: string;
  tone: 'info' | 'success' | 'warning';
  timestamp: string;
}

export interface ScoreBreakdownItem {
  skill: string;
  weight: number;
  required: boolean;
  effectiveStatus: EvidenceStatus;
  isOverridden: boolean;
  pointsEarned: number;
  pointsPossible: number;
}

export interface RankedCandidateScore {
  skillScore: number; // 0 to 100
  linkBonus: number; // 0 to role.linkBonusWeight
  evidenceScore: number; // min(100, skillScore + linkBonus)
  questionRoundScore: number | null; // 0 to 100 if scored
  compositeScore: number; // 0 to 100
  verifiedCount: number;
  partialCount: number;
  missingCount: number;
  missingRequired: string[];
  breakdown: ScoreBreakdownItem[];
}

export interface BulkQueueItem {
  id: string;
  fileName: string;
  status: 'queued' | 'processing' | 'done' | 'error';
  message?: string;
  candidateName?: string;
  candidateEmail?: string;
}

export type WorkspaceView =
  | 'dashboard'
  | 'jobs'
  | 'candidates'
  | 'questions'
  | 'emails';
