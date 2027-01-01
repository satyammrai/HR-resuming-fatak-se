import type { ActivityEvent, CandidateRecord, JobRole, OutreachDraft } from '../types';

export const SEED_ROLES: JobRole[] = [
  {
    id: 'role_sde_intern',
    title: 'Software Development Intern',
    department: 'Product Engineering',
    companyName: 'SkillSaboot Hiring Team',
    location: 'Remote',
    employmentType: 'Internship · Full Time',
    senderName: 'Hiring Team',
    description:
      'Build real-world web features with React, TypeScript, Node.js, REST APIs, and SQL databases. Strong CS fundamentals, hands-on full-stack projects, Git workflows, and clean debugging habits are required.',
    shortlistPercent: 10,
    linkBonusWeight: 6,
    questionRoundWeight: 20,
    updatedAt: '2026-12-30T10:00:00.000Z',
    skills: [
      { id: 'sk_js', name: 'JavaScript / TypeScript', weight: 5, required: true },
      { id: 'sk_react', name: 'React & Frontend', weight: 5, required: true },
      { id: 'sk_backend', name: 'Node.js & REST APIs', weight: 4, required: true },
      { id: 'sk_db', name: 'SQL / Database Design', weight: 4, required: true },
      { id: 'sk_git', name: 'Git & Deployed Projects', weight: 3, required: false },
      { id: 'sk_dsa', name: 'Problem Solving / DSA', weight: 2, required: false },
    ],
  },
];

export const SEED_CANDIDATES: CandidateRecord[] = [
  {
    id: 'cand_ananya',
    roleId: 'role_sde_intern',
    name: 'Ananya Rao',
    email: 'ananya.rao@example.com',
    location: 'Bengaluru, IN',
    currentRole: 'B.Tech CS Final Year · Full-Stack Builder',
    yearsExperience: '2 internships',
    summary:
      'Shipped two deployed full-stack apps using React, TypeScript, Node.js, and PostgreSQL with clear performance metrics and active GitHub history.',
    stage: 'shortlisted',
    sourceFileName: 'Ananya_Rao_Resume.pdf',
    resumeText: `Ananya Rao | ananya.rao@example.com | https://github.com/torvalds
PROJECTS
1. LibraryOS (React, TypeScript, Node.js, PostgreSQL): Built a live book borrowing & fine tracker used by 320 students. Reduced slow search query time by 64% using trigram indexes.
2. PulseBoard (React, WebSockets, Express): Real-time campus event occupancy tracker with automated REST tests.`,
    projects: [
      {
        name: 'LibraryOS',
        techStack: 'React, TypeScript, Node.js, PostgreSQL',
        description: 'Live book borrowing & fine tracker for 320 students; cut search latency 64% via trigram indexes.',
      },
      {
        name: 'PulseBoard',
        techStack: 'React, WebSockets, Express',
        description: 'Real-time campus event occupancy dashboard with REST API test suite.',
      },
    ],
    highlights: [
      'Built LibraryOS serving 320 students with 64% faster PostgreSQL search queries',
      'Shipped real-time WebSocket occupancy tracker in React and Express',
    ],
    gaps: ['Limited CI/CD automation detail mentioned'],
    rejectionReason: '',
    skillEvidence: [
      {
        skill: 'JavaScript / TypeScript',
        status: 'verified',
        evidenceQuote: 'LibraryOS (React, TypeScript, Node.js, PostgreSQL)',
        context: 'Primary language across deployed projects.',
      },
      {
        skill: 'React & Frontend',
        status: 'verified',
        evidenceQuote: 'Real-time campus event occupancy tracker in React',
        context: 'Strong frontend ownership.',
      },
      {
        skill: 'Node.js & REST APIs',
        status: 'verified',
        evidenceQuote: 'Built Express backend with automated REST tests',
        context: 'Solid API engineering.',
      },
      {
        skill: 'SQL / Database Design',
        status: 'verified',
        evidenceQuote: 'Reduced slow search query time by 64% using trigram indexes',
        context: 'Strong indexing and query tuning.',
      },
      {
        skill: 'Git & Deployed Projects',
        status: 'verified',
        evidenceQuote: 'https://github.com/torvalds',
        context: 'Live projects linked.',
      },
      {
        skill: 'Problem Solving / DSA',
        status: 'partial',
        evidenceQuote: 'B.Tech CS Final Year',
        context: 'CS fundamentals implied; contest stats not listed.',
      },
    ],
    links: [
      {
        id: 'lnk_1',
        url: 'https://github.com/torvalds',
        type: 'github',
        label: 'GitHub Profile',
        verificationStatus: 'unchecked',
      },
    ],
    questionRound: {
      roundType: 'technical',
      status: 'not_started',
      updatedAt: '2026-12-30T10:05:00.000Z',
      questions: [
        {
          id: 'q_1',
          prompt:
            'In your LibraryOS project, how did you diagnose the slow search query and decide between a B-tree and trigram index in PostgreSQL?',
          targetSkill: 'SQL / Database Design',
          rationale: 'Tests genuine ownership of the 64% latency win.',
          strongAnswerSignal: 'Mentions EXPLAIN ANALYZE, ILIKE/partial matching, and index size trade-offs.',
          candidateResponse: '',
          score: null,
          reviewerNote: '',
        },
        {
          id: 'q_2',
          prompt:
            'How does PulseBoard handle dropped WebSocket connections or missed real-time occupancy updates when a user reconnects?',
          targetSkill: 'Node.js & REST APIs',
          rationale: 'Probes real-time reliability thinking.',
          strongAnswerSignal: 'Describes reconnect backoff + REST snapshot resync.',
          candidateResponse: '',
          score: null,
          reviewerNote: '',
        },
        {
          id: 'q_3',
          prompt:
            'If 10x more students used LibraryOS simultaneously during exam week, which endpoint would bottleneck first and how would you fix it?',
          targetSkill: 'React & Frontend',
          rationale: 'Assesses practical scalability judgment.',
          strongAnswerSignal: 'Identifies DB writes/search caching, pagination, or connection pooling.',
          candidateResponse: '',
          score: null,
          reviewerNote: '',
        },
      ],
    },
    addedAt: '2026-12-30T09:10:00.000Z',
    notes: 'Strong top 10% fit based on verified full-stack projects.',
  },
  {
    id: 'cand_rohan',
    roleId: 'role_sde_intern',
    name: 'Rohan Kulkarni',
    email: 'rohan.kulkarni@example.com',
    location: 'Pune, IN',
    currentRole: '3rd Year IT Student',
    yearsExperience: 'Academic projects',
    summary:
      'Strong HTML/CSS portfolio layouts and basic JavaScript DOM work, but missing backend REST API and relational database project experience.',
    stage: 'rejected',
    sourceFileName: 'Rohan_Kulkarni_CV.pdf',
    resumeText: `Rohan Kulkarni | rohan.kulkarni@example.com
PROJECTS
1. Cafe Landing Page (HTML, CSS, vanilla JS): Responsive static site with animated menu gallery.`,
    projects: [
      {
        name: 'Cafe Landing Page',
        techStack: 'HTML, CSS, JavaScript',
        description: 'Static responsive landing page with menu filter.',
      },
    ],
    highlights: ['Clean responsive static UI work on Cafe Landing Page'],
    gaps: [
      'No React or component-framework projects listed',
      'No Node.js REST API or SQL database project experience',
    ],
    rejectionReason:
      'While your responsive UI fundamentals look promising, this internship requires hands-on project experience with React, Node.js REST APIs, and SQL databases, which were not yet demonstrated in your CV.',
    skillEvidence: [
      {
        skill: 'JavaScript / TypeScript',
        status: 'partial',
        evidenceQuote: 'Responsive static site with animated menu gallery (vanilla JS)',
        context: 'Basic JS only; no TypeScript or modular app state.',
      },
      {
        skill: 'React & Frontend',
        status: 'missing',
        evidenceQuote: '',
        context: 'No React experience listed.',
      },
      {
        skill: 'Node.js & REST APIs',
        status: 'missing',
        evidenceQuote: '',
        context: 'No backend API experience listed.',
      },
      {
        skill: 'SQL / Database Design',
        status: 'missing',
        evidenceQuote: '',
        context: 'No database work cited.',
      },
      {
        skill: 'Git & Deployed Projects',
        status: 'partial',
        evidenceQuote: 'Static site',
        context: 'No GitHub repo URL included.',
      },
      {
        skill: 'Problem Solving / DSA',
        status: 'missing',
        evidenceQuote: '',
        context: 'Not listed.',
      },
    ],
    links: [],
    questionRound: {
      roundType: 'verification',
      status: 'not_started',
      updatedAt: '2026-12-30T09:15:00.000Z',
      questions: [],
    },
    addedAt: '2026-12-30T09:12:00.000Z',
    notes: '',
  },
  {
    id: 'cand_meera',
    roleId: 'role_sde_intern',
    name: 'Meera Nair',
    email: 'meera.nair@example.com',
    location: 'Kochi, IN',
    currentRole: 'MCA Student · Python & Data Scripts',
    yearsExperience: '1 project',
    summary:
      'Completed basic Python CSV automation scripts and SQL coursework, but lacks JavaScript/TypeScript, React, and Node.js API experience required for this role.',
    stage: 'rejected',
    sourceFileName: 'Meera_Nair_Resume.docx',
    resumeText: `Meera Nair | meera.nair@example.com
PROJECTS
1. Attendance Report Script (Python, Pandas, SQLite): Automated weekly Excel attendance summaries.`,
    projects: [
      {
        name: 'Attendance Report Script',
        techStack: 'Python, Pandas, SQLite',
        description: 'Automated weekly Excel attendance summaries.',
      },
    ],
    highlights: ['Practical Python & SQLite automation reducing manual spreadsheet work'],
    gaps: [
      'No React or frontend web app experience',
      'No JavaScript / TypeScript or Node.js REST API evidence',
    ],
    rejectionReason:
      'We valued your practical Python and SQLite automation script, but this role focuses heavily on React, TypeScript, and Node.js web engineering, which were not covered in your submitted projects.',
    skillEvidence: [
      {
        skill: 'JavaScript / TypeScript',
        status: 'missing',
        evidenceQuote: '',
        context: 'Primary stack is Python.',
      },
      {
        skill: 'React & Frontend',
        status: 'missing',
        evidenceQuote: '',
        context: 'No frontend projects.',
      },
      {
        skill: 'Node.js & REST APIs',
        status: 'missing',
        evidenceQuote: '',
        context: 'No REST API work listed.',
      },
      {
        skill: 'SQL / Database Design',
        status: 'partial',
        evidenceQuote: 'Python, Pandas, SQLite',
        context: 'Basic SQLite usage in script.',
      },
      {
        skill: 'Git & Deployed Projects',
        status: 'missing',
        evidenceQuote: '',
        context: 'No live link provided.',
      },
      {
        skill: 'Problem Solving / DSA',
        status: 'partial',
        evidenceQuote: 'MCA Student',
        context: 'Coursework level.',
      },
    ],
    links: [],
    questionRound: {
      roundType: 'verification',
      status: 'not_started',
      updatedAt: '2026-12-30T09:16:00.000Z',
      questions: [],
    },
    addedAt: '2026-12-30T09:14:00.000Z',
    notes: '',
  },
];

export const SEED_OUTREACH: OutreachDraft[] = [
  {
    id: 'out_ananya_q',
    candidateId: 'cand_ananya',
    roleId: 'role_sde_intern',
    recipientEmail: 'ananya.rao@example.com',
    outcome: 'question_round',
    tone: 'warm',
    subject: 'Shortlisted: Quick project questions for Software Development Intern — SkillSaboot Hiring Team',
    body: `Hi Ananya,

Congratulations! You have been shortlisted in the top 10% of applicants for the Software Development Intern role at SkillSaboot Hiring Team.

Before we schedule a live conversation, could you reply with brief answers to the 3 project-related questions below?

1. In your LibraryOS project, how did you diagnose the slow search query and decide between a B-tree and trigram index in PostgreSQL?

2. How does PulseBoard handle dropped WebSocket connections or missed real-time occupancy updates when a user reconnects?

3. If 10x more students used LibraryOS simultaneously during exam week, which endpoint would bottleneck first and how would you fix it?

We look forward to learning more about your work.

Best regards,
Hiring Team`,
    approvalStatus: 'draft',
    updatedAt: '2026-12-30T10:10:00.000Z',
  },
  {
    id: 'out_rohan_rej',
    candidateId: 'cand_rohan',
    roleId: 'role_sde_intern',
    recipientEmail: 'rohan.kulkarni@example.com',
    outcome: 'reject',
    tone: 'concise',
    subject: 'Update on your application for Software Development Intern — SkillSaboot Hiring Team',
    body: `Hi Rohan,

Thank you for applying for the Software Development Intern position at SkillSaboot Hiring Team. We especially appreciated: Clean responsive static UI work on Cafe Landing Page.

After reviewing all applications against the role requirements, we will not be moving forward with your application for this round. While your responsive UI fundamentals look promising, this internship requires hands-on project experience with React, Node.js REST APIs, and SQL databases, which were not yet demonstrated in your CV.

Please don't be discouraged—we will keep your profile on file for future opportunities at SkillSaboot Hiring Team that align more closely with your strengths and experience, and we warmly encourage you to apply to upcoming openings.

Wishing you the very best in your next role,
Hiring Team`,
    approvalStatus: 'draft',
    updatedAt: '2026-12-30T10:12:00.000Z',
  },
];

export const SEED_ACTIVITY: ActivityEvent[] = [
  {
    id: 'act_1',
    roleId: 'role_sde_intern',
    text: 'Sample batch loaded: 3 resumes ready to inspect or clear',
    tone: 'info',
    timestamp: '2026-12-30T10:00:00.000Z',
  },
  {
    id: 'act_2',
    roleId: 'role_sde_intern',
    text: 'Top candidate shortlisted with 3 project-related questions drafted',
    tone: 'success',
    timestamp: '2026-12-30T10:10:00.000Z',
  },
  {
    id: 'act_3',
    roleId: 'role_sde_intern',
    text: 'Validated rejection draft prepared with future opportunities note',
    tone: 'warning',
    timestamp: '2026-12-30T10:12:00.000Z',
  },
];
