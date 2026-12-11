export type SkillCategory = 'language' | 'framework' | 'database' | 'ai_ml' | 'tool';
export type SkillProficiency = 'core' | 'intermediate' | 'familiar';
export type ExperienceType = 'internship' | 'freelance' | 'project' | 'certification';
export type WorkMode = 'Remote' | 'Hybrid' | 'Onsite' | 'Unspecified';
export type JobType = 'Internship' | 'Full-time' | 'Intern + PPO';
export type EligibilityStatus = 'eligible' | 'unverified' | 'ineligible';
export type MatchBand = 'High' | 'Medium' | 'Low';
export type ResumeVariant =
  | 'SDE'
  | 'Full-stack'
  | 'Frontend'
  | 'Backend'
  | 'AI / GenAI'
  | 'Customer Engineer';

export type ApplicationStage =
  | 'Discovered'
  | 'Analyzed'
  | 'Eligible'
  | 'Resume Generated'
  | 'Pending Review'
  | 'Approved'
  | 'Applied'
  | 'Assessment'
  | 'Interview'
  | 'Rejected'
  | 'Offer'
  | 'Withdrawn';

export type ApprovalStatus = 'pending_review' | 'approved';

export interface CandidateProfile {
  ownerId: string;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  collegeName: string;
  degree: string;
  specialization: string;
  graduationYear: number;
  cgpa: string;
  preferredRoles: string[];
  preferredLocations: string[];
  freshnessHours: number;
  dailyDigestTime: string;
  masterResumeSummary: string;
  sheetId: string;
  sheetUrl: string;
  sheetTitle: string;
  seededStarter: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CandidateSkill {
  id: string;
  ownerId: string;
  name: string;
  category: SkillCategory;
  proficiency: SkillProficiency;
  verified: boolean;
}

export interface CandidateExperience {
  id: string;
  ownerId: string;
  title: string;
  organization: string;
  role: string;
  experienceType: ExperienceType;
  startDate: string;
  endDate: string;
  summary: string;
  highlights: string[];
  technologies: string[];
  verified: boolean;
}

export interface ScoreBreakdown {
  skills: number;      // max 30
  projects: number;    // max 25
  experience: number;  // max 20
  education: number;   // max 10
  keywords: number;    // max 10
  location: number;    // max 5
}

export interface DiscoveredJob {
  id: string;
  ownerId: string;
  canonicalKey: string;
  company: string;
  role: string;
  roleCategory: string;
  location: string;
  workMode: WorkMode;
  jobType: JobType;
  source: string;
  jobUrl: string;
  description: string;
  postedAt: string;
  postedDateVerified: boolean;
  discoveredAt: string;
  graduationBatch: string;
  experienceRequired: string;
  salaryOrStipend: string;
  deadline: string;
  eligibilityStatus: EligibilityStatus;
  eligibilityReasons: string[];
  requiredSkills: string[];
  preferredSkills: string[];
  responsibilities: string[];
  matchScore: number;
  matchBand: MatchBand;
  matchSummary: string;
  scoreBreakdown: ScoreBreakdown;
  matchingSkills: string[];
  missingSkills: string[];
  learningTips: string[];
  recommendedResumeType: string;
  isExpired: boolean;
}

export interface StructuredResumeExperience {
  title: string;
  subtitle: string;
  dateRange: string;
  bullets: string[];
}

export interface StructuredResumeSkillGroup {
  label: string;
  items: string;
}

export interface StructuredResumeContent {
  fullName: string;
  contactLine: string;
  summary?: string;
  education: {
    institution: string;
    degreeLine: string;
    dateRange: string;
    details: string;
  }[];
  skills: StructuredResumeSkillGroup[];
  experience: StructuredResumeExperience[];
  projects: StructuredResumeExperience[];
  certifications: string[];
}

export interface TailoredResume {
  id: string;
  ownerId: string;
  jobId: string;
  company: string;
  role: string;
  resumeType: ResumeVariant;
  latexContent: string;
  structuredContent: StructuredResumeContent;
  atsChecks: string[];
  atsScore: number;
  version: number;
}

export interface JobApplication {
  id: string;
  ownerId: string;
  jobId: string;
  resumeId: string;
  company: string;
  role: string;
  jobUrl: string;
  applicationStatus: ApplicationStage;
  approvalStatus: ApprovalStatus;
  coverLetter: string;
  outreachMessage: string;
  draftAnswers: string;
  appliedAt: string;
  sheetSyncedAt: string;
  notes: string;
}

export interface DigestMetrics {
  totalDiscovered: number;
  eligible2027: number;
  highMatch: number;
  aiRoles: number;
  sdeFullstackRoles: number;
  pendingReviews: number;
  deadlinesCount: number;
}

export interface DigestNotification {
  id: string;
  ownerId: string;
  title: string;
  notificationType: 'daily_digest' | 'high_match' | 'deadline' | 'system';
  summary: string;
  metrics: DigestMetrics;
  read: boolean;
  createdAtLabel?: string;
}

export interface AnalyzedJobInput {
  company: string;
  role: string;
  roleCategory: string;
  location: string;
  workMode: WorkMode;
  jobType: JobType;
  source: string;
  jobUrl: string;
  description: string;
  postedAt: string;
  postedDateVerified: boolean;
  graduationBatch: string;
  experienceRequired: string;
  salaryOrStipend: string;
  deadline: string;
  requiredSkills: string[];
  preferredSkills: string[];
  responsibilities: string[];
  learningTips: string[];
}
