import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { slugSafeId } from './domainEngine.ts';
import { OperationType, db, handleFirestoreError } from './firebase.ts';
import type {
  CandidateExperience,
  CandidateProfile,
  CandidateSkill,
  DigestMetrics,
  DigestNotification,
  DiscoveredJob,
  JobApplication,
  TailoredResume,
} from '../types/jobHunter.ts';

function clip(val: string, max: number): string {
  return (val ?? '').slice(0, max);
}

function clipList(arr: string[], maxItems: number, maxStr = 280): string[] {
  return (arr ?? []).slice(0, maxItems).map((s) => clip(String(s), maxStr));
}

export async function loadCandidateWorkspace(uid: string): Promise<{
  profile: CandidateProfile | null;
  skills: CandidateSkill[];
  experiences: CandidateExperience[];
  jobs: DiscoveredJob[];
  resumes: TailoredResume[];
  applications: JobApplication[];
  notifications: DigestNotification[];
}> {
  const userPath = `users/${uid}`;
  let profile: CandidateProfile | null = null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      profile = snap.data() as CandidateProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (!profile) {
    return {
      profile: null,
      skills: [],
      experiences: [],
      jobs: [],
      resumes: [],
      applications: [],
      notifications: [],
    };
  }

  const [skills, experiences, jobs, resumes, applications, notifications] = await Promise.all([
    listCollection<CandidateSkill>(uid, 'skills', 60),
    listCollection<CandidateExperience>(uid, 'experiences', 40),
    listCollection<DiscoveredJob>(uid, 'jobs', 100),
    listCollection<TailoredResume>(uid, 'resumes', 80),
    listCollection<JobApplication>(uid, 'applications', 100),
    listCollection<DigestNotification>(uid, 'notifications', 30),
  ]);

  return { profile, skills, experiences, jobs, resumes, applications, notifications };
}

async function listCollection<T>(uid: string, sub: string, maxRows: number): Promise<T[]> {
  const path = `users/${uid}/${sub}`;
  try {
    const q = query(
      collection(db, 'users', uid, sub),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function ensureStarterProfile(user: User): Promise<void> {
  const uid = user.uid;
  const userRef = doc(db, 'users', uid);
  let exists = false;
  try {
    const snap = await getDoc(userRef);
    exists = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  if (exists) return;

  const starterProfile: Omit<CandidateProfile, 'createdAt' | 'updatedAt'> = {
    ownerId: uid,
    fullName: clip(user.displayName || 'Aarav Sharma', 120),
    email: clip(user.email || 'candidate@example.com', 160),
    phone: '+91 98765 43210',
    location: 'Bengaluru, India',
    linkedinUrl: 'https://linkedin.com/in/candidate-2027',
    githubUrl: 'https://github.com/candidate-2027',
    portfolioUrl: 'https://candidate-2027.dev',
    collegeName: 'National Institute of Technology',
    degree: 'B.Tech',
    specialization: 'Computer Science and Engineering',
    graduationYear: 2027,
    cgpa: '8.7 / 10.0',
    preferredRoles: ['SDE', 'Full-stack Developer', 'AI / GenAI Engineer', 'Customer Engineer'],
    preferredLocations: ['Bengaluru', 'Hyderabad', 'Pune', 'Delhi NCR', 'Remote'],
    freshnessHours: 24,
    dailyDigestTime: '08:00 IST',
    masterResumeSummary:
      'B.Tech CSE 2027 undergraduate specializing in full-stack JavaScript/TypeScript engineering (React, Next.js, Node.js, Express) and applied AI/LLM/RAG workflows with Python, PostgreSQL, and MongoDB. Experienced in shipping production client applications and developer tooling.',
    sheetId: '',
    sheetUrl: '',
    sheetTitle: '',
    seededStarter: true,
  };

  try {
    await setDoc(userRef, {
      ...starterProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }

  // Seed verified B.Tech CSE 2027 skills & experiences in a single atomic batch
  const batch = writeBatch(db);
  const starterSkills: Omit<CandidateSkill, 'id'>[] = [
    { ownerId: uid, name: 'JavaScript', category: 'language', proficiency: 'core', verified: true },
    { ownerId: uid, name: 'TypeScript', category: 'language', proficiency: 'core', verified: true },
    { ownerId: uid, name: 'Python', category: 'language', proficiency: 'intermediate', verified: true },
    { ownerId: uid, name: 'React.js', category: 'framework', proficiency: 'core', verified: true },
    { ownerId: uid, name: 'Next.js', category: 'framework', proficiency: 'core', verified: true },
    { ownerId: uid, name: 'Node.js', category: 'framework', proficiency: 'core', verified: true },
    { ownerId: uid, name: 'Express.js', category: 'framework', proficiency: 'core', verified: true },
    { ownerId: uid, name: 'PostgreSQL', category: 'database', proficiency: 'intermediate', verified: true },
    { ownerId: uid, name: 'MongoDB', category: 'database', proficiency: 'intermediate', verified: true },
    { ownerId: uid, name: 'LLM & RAG Pipelines', category: 'ai_ml', proficiency: 'intermediate', verified: true },
  ];

  for (const sk of starterSkills) {
    const skId = slugSafeId('skill');
    batch.set(doc(db, 'users', uid, 'skills', skId), {
      ...sk,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const starterExperiences: Omit<CandidateExperience, 'id'>[] = [
    {
      ownerId: uid,
      title: 'Full-Stack Engineering Intern',
      organization: 'CloudCraft Systems',
      role: 'Software Engineering Intern',
      experienceType: 'internship',
      startDate: 'May 2026',
      endDate: 'Jul 2026',
      summary: 'Built customer-facing analytics dashboards and REST APIs using React, Node.js, Express, and PostgreSQL.',
      highlights: [
        'Engineered modular React and TypeScript dashboard views reducing query wait times by optimizing API pagination.',
        'Designed Express.js REST endpoints backed by PostgreSQL with schema validation and role-based access guards.',
      ],
      technologies: ['React.js', 'TypeScript', 'Node.js', 'Express.js', 'PostgreSQL'],
      verified: true,
    },
    {
      ownerId: uid,
      title: 'Freelance Web & Automation Developer',
      organization: 'Independent Client Delivery',
      role: 'Full-Stack Freelancer',
      experienceType: 'freelance',
      startDate: 'Jan 2026',
      endDate: 'Present',
      summary: 'Delivered Next.js + MongoDB web applications and automated lead workflows for early-stage startup clients.',
      highlights: [
        'Shipped responsive Next.js storefronts and admin portals with MongoDB persistence and webhook integrations.',
        'Collaborated directly with founders to scope requirements, deploy updates, and resolve production issues.',
      ],
      technologies: ['Next.js', 'JavaScript', 'MongoDB', 'Node.js'],
      verified: true,
    },
    {
      ownerId: uid,
      title: 'RAG Technical Documentation Assistant',
      organization: 'Academic / Personal Project',
      role: 'AI & Backend Developer',
      experienceType: 'project',
      startDate: 'Aug 2026',
      endDate: 'Oct 2026',
      summary: 'Implemented a retrieval-augmented generation pipeline in Python and TypeScript for querying engineering docs.',
      highlights: [
        'Built document chunking and semantic retrieval pipeline with citation grounding to minimize hallucinated answers.',
        'Exposed streaming query endpoints via Express.js and rendered source citations in a React interface.',
      ],
      technologies: ['Python', 'LLM & RAG Pipelines', 'TypeScript', 'React.js', 'PostgreSQL'],
      verified: true,
    },
  ];

  for (const exp of starterExperiences) {
    const expId = slugSafeId('exp');
    batch.set(doc(db, 'users', uid, 'experiences', expId), {
      ...exp,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const notifId = slugSafeId('digest');
  batch.set(doc(db, 'users', uid, 'notifications', notifId), {
    ownerId: uid,
    title: 'Starter Profile Ready for 2027 Job Discovery',
    notificationType: 'system',
    summary:
      'Your verified B.Tech CSE 2027 baseline profile is initialized. Review or edit your skills and projects, then run Discover Fresh Jobs or analyze a Job URL to begin.',
    metrics: {
      totalDiscovered: 0,
      eligible2027: 0,
      highMatch: 0,
      aiRoles: 0,
      sdeFullstackRoles: 0,
      pendingReviews: 0,
      deadlinesCount: 0,
    },
    read: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/starter_batch`);
  }
}

export async function updateCandidateProfile(
  uid: string,
  patch: Partial<
    Omit<CandidateProfile, 'ownerId' | 'email' | 'createdAt' | 'updatedAt'>
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      ...(patch.fullName !== undefined ? { fullName: clip(patch.fullName, 120) } : {}),
      ...(patch.phone !== undefined ? { phone: clip(patch.phone, 32) } : {}),
      ...(patch.location !== undefined ? { location: clip(patch.location, 120) } : {}),
      ...(patch.linkedinUrl !== undefined ? { linkedinUrl: clip(patch.linkedinUrl, 300) } : {}),
      ...(patch.githubUrl !== undefined ? { githubUrl: clip(patch.githubUrl, 300) } : {}),
      ...(patch.portfolioUrl !== undefined ? { portfolioUrl: clip(patch.portfolioUrl, 300) } : {}),
      ...(patch.collegeName !== undefined ? { collegeName: clip(patch.collegeName, 180) } : {}),
      ...(patch.degree !== undefined ? { degree: clip(patch.degree, 100) } : {}),
      ...(patch.specialization !== undefined ? { specialization: clip(patch.specialization, 120) } : {}),
      ...(patch.cgpa !== undefined ? { cgpa: clip(patch.cgpa, 20) } : {}),
      ...(patch.preferredRoles !== undefined ? { preferredRoles: clipList(patch.preferredRoles, 15, 100) } : {}),
      ...(patch.preferredLocations !== undefined ? { preferredLocations: clipList(patch.preferredLocations, 15, 100) } : {}),
      ...(patch.dailyDigestTime !== undefined ? { dailyDigestTime: clip(patch.dailyDigestTime, 30) } : {}),
      ...(patch.masterResumeSummary !== undefined ? { masterResumeSummary: clip(patch.masterResumeSummary, 4000) } : {}),
      ...(patch.sheetId !== undefined ? { sheetId: clip(patch.sheetId, 200) } : {}),
      ...(patch.sheetUrl !== undefined ? { sheetUrl: clip(patch.sheetUrl, 500) } : {}),
      ...(patch.sheetTitle !== undefined ? { sheetTitle: clip(patch.sheetTitle, 160) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addCandidateSkill(
  uid: string,
  input: Omit<CandidateSkill, 'id' | 'ownerId'>
): Promise<CandidateSkill> {
  const id = slugSafeId('skill');
  const path = `users/${uid}/skills/${id}`;
  const docData: Omit<CandidateSkill, 'id'> = {
    ownerId: uid,
    name: clip(input.name.trim(), 80),
    category: input.category,
    proficiency: input.proficiency,
    verified: Boolean(input.verified),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'skills', id), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...docData };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleSkillVerified(uid: string, skillId: string, verified: boolean): Promise<void> {
  const path = `users/${uid}/skills/${skillId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'skills', skillId), {
      verified,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCandidateSkill(uid: string, skillId: string): Promise<void> {
  const path = `users/${uid}/skills/${skillId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'skills', skillId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addCandidateExperience(
  uid: string,
  input: Omit<CandidateExperience, 'id' | 'ownerId'>
): Promise<CandidateExperience> {
  const id = slugSafeId('exp');
  const path = `users/${uid}/experiences/${id}`;
  const docData: Omit<CandidateExperience, 'id'> = {
    ownerId: uid,
    title: clip(input.title.trim(), 140),
    organization: clip(input.organization.trim(), 140),
    role: clip(input.role.trim(), 120),
    experienceType: input.experienceType,
    startDate: clip(input.startDate.trim(), 40),
    endDate: clip(input.endDate.trim(), 40),
    summary: clip(input.summary.trim(), 1200),
    highlights: clipList(input.highlights, 10, 280),
    technologies: clipList(input.technologies, 15, 80),
    verified: Boolean(input.verified),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'experiences', id), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...docData };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCandidateExperience(uid: string, expId: string): Promise<void> {
  const path = `users/${uid}/experiences/${expId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'experiences', expId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveDiscoveredJob(
  uid: string,
  jobInput: Omit<DiscoveredJob, 'id' | 'ownerId'>
): Promise<DiscoveredJob> {
  const id = slugSafeId('job');
  const path = `users/${uid}/jobs/${id}`;
  const payload: Omit<DiscoveredJob, 'id'> = {
    ownerId: uid,
    canonicalKey: clip(jobInput.canonicalKey, 300),
    company: clip(jobInput.company, 140),
    role: clip(jobInput.role, 160),
    roleCategory: clip(jobInput.roleCategory, 80),
    location: clip(jobInput.location, 120),
    workMode: jobInput.workMode,
    jobType: jobInput.jobType,
    source: clip(jobInput.source, 80),
    jobUrl: clip(jobInput.jobUrl, 600),
    description: clip(jobInput.description, 16000),
    postedAt: clip(jobInput.postedAt, 40),
    postedDateVerified: Boolean(jobInput.postedDateVerified),
    discoveredAt: clip(jobInput.discoveredAt, 40),
    graduationBatch: clip(jobInput.graduationBatch, 80),
    experienceRequired: clip(jobInput.experienceRequired, 100),
    salaryOrStipend: clip(jobInput.salaryOrStipend, 120),
    deadline: clip(jobInput.deadline, 80),
    eligibilityStatus: jobInput.eligibilityStatus,
    eligibilityReasons: clipList(jobInput.eligibilityReasons, 10, 280),
    requiredSkills: clipList(jobInput.requiredSkills, 25, 100),
    preferredSkills: clipList(jobInput.preferredSkills, 25, 100),
    responsibilities: clipList(jobInput.responsibilities, 15, 280),
    matchScore: Math.max(0, Math.min(100, Math.round(jobInput.matchScore))),
    matchBand: jobInput.matchBand,
    matchSummary: clip(jobInput.matchSummary, 1500),
    scoreBreakdown: jobInput.scoreBreakdown,
    matchingSkills: clipList(jobInput.matchingSkills, 25, 100),
    missingSkills: clipList(jobInput.missingSkills, 25, 100),
    learningTips: clipList(jobInput.learningTips, 10, 280),
    recommendedResumeType: clip(jobInput.recommendedResumeType, 60),
    isExpired: Boolean(jobInput.isExpired),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'jobs', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteJobRecord(uid: string, jobId: string): Promise<void> {
  const path = `users/${uid}/jobs/${jobId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'jobs', jobId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveTailoredResume(
  uid: string,
  resumeInput: Omit<TailoredResume, 'id' | 'ownerId'>
): Promise<TailoredResume> {
  const id = slugSafeId('res');
  const path = `users/${uid}/resumes/${id}`;
  const payload: Omit<TailoredResume, 'id'> = {
    ownerId: uid,
    jobId: resumeInput.jobId,
    company: clip(resumeInput.company, 140),
    role: clip(resumeInput.role, 160),
    resumeType: resumeInput.resumeType,
    latexContent: clip(resumeInput.latexContent, 30000),
    structuredContent: resumeInput.structuredContent,
    atsChecks: clipList(resumeInput.atsChecks, 15, 280),
    atsScore: Math.max(0, Math.min(100, Math.round(resumeInput.atsScore))),
    version: Math.max(1, Math.round(resumeInput.version)),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'resumes', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateTailoredResumeLatex(
  uid: string,
  resumeId: string,
  latexContent: string,
  atsChecks: string[],
  atsScore: number
): Promise<void> {
  const path = `users/${uid}/resumes/${resumeId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'resumes', resumeId), {
      latexContent: clip(latexContent, 30000),
      atsChecks: clipList(atsChecks, 15, 280),
      atsScore: Math.max(0, Math.min(100, Math.round(atsScore))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createOrUpdateApplication(
  uid: string,
  existingAppId: string | null,
  input: Omit<JobApplication, 'id' | 'ownerId'>
): Promise<JobApplication> {
  if (!existingAppId) {
    const id = slugSafeId('app');
    const path = `users/${uid}/applications/${id}`;
    const payload: Omit<JobApplication, 'id'> = {
      ownerId: uid,
      jobId: input.jobId,
      resumeId: clip(input.resumeId, 128),
      company: clip(input.company, 140),
      role: clip(input.role, 160),
      jobUrl: clip(input.jobUrl, 600),
      applicationStatus: input.applicationStatus,
      approvalStatus: input.approvalStatus,
      coverLetter: clip(input.coverLetter, 6000),
      outreachMessage: clip(input.outreachMessage, 2000),
      draftAnswers: clip(input.draftAnswers, 4000),
      appliedAt: clip(input.appliedAt, 40),
      sheetSyncedAt: clip(input.sheetSyncedAt, 40),
      notes: clip(input.notes, 2000),
    };
    try {
      await setDoc(doc(db, 'users', uid, 'applications', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { id, ...payload };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  const path = `users/${uid}/applications/${existingAppId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'applications', existingAppId), {
      resumeId: clip(input.resumeId, 128),
      applicationStatus: input.applicationStatus,
      approvalStatus: input.approvalStatus,
      coverLetter: clip(input.coverLetter, 6000),
      outreachMessage: clip(input.outreachMessage, 2000),
      draftAnswers: clip(input.draftAnswers, 4000),
      appliedAt: clip(input.appliedAt, 40),
      sheetSyncedAt: clip(input.sheetSyncedAt, 40),
      notes: clip(input.notes, 2000),
      updatedAt: serverTimestamp(),
    });
    return { id: existingAppId, ownerId: uid, ...input };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createDigestNotification(
  uid: string,
  title: string,
  notificationType: DigestNotification['notificationType'],
  summary: string,
  metrics: DigestMetrics
): Promise<DigestNotification> {
  const id = slugSafeId('notif');
  const path = `users/${uid}/notifications/${id}`;
  const payload: Omit<DigestNotification, 'id'> = {
    ownerId: uid,
    title: clip(title, 160),
    notificationType,
    summary: clip(summary, 2000),
    metrics,
    read: false,
  };
  try {
    await setDoc(doc(db, 'users', uid, 'notifications', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function buildDigestMetrics(
  jobs: DiscoveredJob[],
  applications: JobApplication[]
): DigestMetrics {
  const eligible2027 = jobs.filter((j) => j.eligibilityStatus === 'eligible').length;
  const highMatch = jobs.filter((j) => j.matchBand === 'High').length;
  const aiRoles = jobs.filter((j) => /ai|genai|llm|rag/i.test(`${j.role} ${j.roleCategory}`)).length;
  const sdeFullstackRoles = jobs.filter((j) =>
    /sde|software|full[- ]?stack|backend|frontend/i.test(`${j.role} ${j.roleCategory}`)
  ).length;
  const pendingReviews = applications.filter((a) => a.approvalStatus === 'pending_review').length;
  const deadlinesCount = jobs.filter(
    (j) => j.deadline && !/rolling|not specified|unspecified/i.test(j.deadline)
  ).length;

  return {
    totalDiscovered: jobs.length,
    eligible2027,
    highMatch,
    aiRoles,
    sdeFullstackRoles,
    pendingReviews,
    deadlinesCount,
  };
}
