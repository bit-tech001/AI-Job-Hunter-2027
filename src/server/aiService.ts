import { GoogleGenAI, Type } from '@google/genai';
import type {
  AnalyzedJobInput,
  CandidateExperience,
  CandidateProfile,
  CandidateSkill,
  DiscoveredJob,
  ResumeVariant,
  StructuredResumeContent,
} from '../types/jobHunter.ts';

const MODEL = 'gemini-4-hydrogen';
const LITE_MODEL = 'gemini-3.5-flash-lite';

export class GeminiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'GeminiHttpError';
    this.status = status;
  }
}

function formatGeminiError(err: unknown): GeminiHttpError {
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch = raw.match(/"code"\s*:\s*(\d{3})/) || raw.match(/\b(429|403|400|404|503)\b/);
  const code = statusMatch ? Number(statusMatch[1]) : 500;

  if (code === 429 || /RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return new GeminiHttpError(
      429,
      'Gemini API quota or rate limit exceeded (429 RESOURCE_EXHAUSTED). Wait a minute before retrying, or open Settings > Secrets in AI Studio to configure a billing-enabled API key.'
    );
  }
  if (code === 403 || /PERMISSION_DENIED/i.test(raw)) {
    return new GeminiHttpError(
      403,
      'Gemini API permission denied (403). Please verify your GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  if (code === 400 || /API_KEY_INVALID/i.test(raw)) {
    return new GeminiHttpError(
      400,
      'Invalid Gemini API key or request (400). Please check your GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  if (code === 404 || /NOT_FOUND/i.test(raw)) {
    return new GeminiHttpError(404, 'Requested Gemini model was not found (404).');
  }
  return new GeminiHttpError(500, raw);
}

async function withGeminiRetry<T>(fn: () => Promise<T>): Promise<T> {
  const maxAttempts = 2;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const formatted = formatGeminiError(err);
      const isTransient = formatted.status === 429 || formatted.status === 503;
      const isHardDailyZero =
        err instanceof Error && /limit:\s*0\b|billing details/i.test(err.message);
      if (!isTransient || isHardDailyZero || attempt === maxAttempts) {
        throw formatted;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw formatGeminiError(lastErr);
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new GeminiHttpError(500, 'GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const jobSchema = {
  type: Type.OBJECT,
  properties: {
    company: { type: Type.STRING },
    role: { type: Type.STRING },
    roleCategory: { type: Type.STRING },
    location: { type: Type.STRING },
    workMode: { type: Type.STRING },
    jobType: { type: Type.STRING },
    source: { type: Type.STRING },
    jobUrl: { type: Type.STRING },
    description: { type: Type.STRING },
    postedAt: { type: Type.STRING },
    postedDateVerified: { type: Type.BOOLEAN },
    graduationBatch: { type: Type.STRING },
    experienceRequired: { type: Type.STRING },
    salaryOrStipend: { type: Type.STRING },
    deadline: { type: Type.STRING },
    requiredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
    preferredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
    responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
    learningTips: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    'company',
    'role',
    'roleCategory',
    'location',
    'workMode',
    'jobType',
    'source',
    'jobUrl',
    'description',
    'postedAt',
    'postedDateVerified',
    'graduationBatch',
    'experienceRequired',
    'requiredSkills',
    'preferredSkills',
    'responsibilities',
  ],
};

function sanitizeAnalyzedJob(raw: Partial<AnalyzedJobInput>): AnalyzedJobInput {
  const workModes = ['Remote', 'Hybrid', 'Onsite', 'Unspecified'] as const;
  const jobTypes = ['Internship', 'Full-time', 'Intern + PPO'] as const;

  const workMode = workModes.includes(raw.workMode as (typeof workModes)[number])
    ? (raw.workMode as AnalyzedJobInput['workMode'])
    : 'Unspecified';

  const jobType = jobTypes.includes(raw.jobType as (typeof jobTypes)[number])
    ? (raw.jobType as AnalyzedJobInput['jobType'])
    : /intern/i.test(`${raw.role} ${raw.jobType}`)
      ? 'Internship'
      : 'Full-time';

  return {
    company: (raw.company || 'Unknown Company').slice(0, 140),
    role: (raw.role || 'Software Engineer').slice(0, 160),
    roleCategory: (raw.roleCategory || 'Software Engineering').slice(0, 80),
    location: (raw.location || 'India').slice(0, 120),
    workMode,
    jobType,
    source: (raw.source || 'Career Page').slice(0, 80),
    jobUrl: (raw.jobUrl || '').slice(0, 600),
    description: (raw.description || '').slice(0, 15500),
    postedAt: (raw.postedAt || 'Unverified').slice(0, 40),
    postedDateVerified: Boolean(raw.postedDateVerified),
    graduationBatch: (raw.graduationBatch || 'Not explicitly specified').slice(0, 80),
    experienceRequired: (raw.experienceRequired || '0-1 years').slice(0, 100),
    salaryOrStipend: (raw.salaryOrStipend || 'Not disclosed').slice(0, 120),
    deadline: (raw.deadline || 'Rolling').slice(0, 80),
    requiredSkills: (raw.requiredSkills || []).slice(0, 25).map((s) => String(s).slice(0, 80)),
    preferredSkills: (raw.preferredSkills || []).slice(0, 25).map((s) => String(s).slice(0, 80)),
    responsibilities: (raw.responsibilities || []).slice(0, 15).map((s) => String(s).slice(0, 250)),
    learningTips: (raw.learningTips || []).slice(0, 10).map((s) => String(s).slice(0, 250)),
  };
}

function tryExtractJsonArray(text: string): Partial<AnalyzedJobInput>[] | null {
  const fenced = text.match(/```json\s*([\s\S]*?)```/i) || text.match(/(\[\s*\{[\s\S]*\}\s*\])/);
  const candidate = (fenced ? fenced[1] : text).trim();
  if (!candidate.startsWith('[')) return null;
  try {
    const parsed = JSON.parse(candidate);
    return Array.isArray(parsed) ? (parsed as Partial<AnalyzedJobInput>[]) : null;
  } catch {
    return null;
  }
}

export async function discoverJobsWithSearch(params: {
  roles: string[];
  location: string;
  graduationYear: number;
  freshnessHours: number;
}): Promise<{ jobs: AnalyzedJobInput[]; groundingSources: { title: string; uri: string }[] }> {
  const ai = getAiClient();
  const rolesText =
    params.roles.length > 0
      ? params.roles.join(', ')
      : 'SDE, Full-stack Developer, AI Engineer, GenAI Engineer, Customer Engineer';
  const locationText = params.location || 'India or Remote';

  const searchPrompt = `Find up to 6 currently active or recently posted software engineering, full-stack, AI/GenAI, or customer engineering jobs and internships suitable for ${params.graduationYear} graduating B.Tech CSE students or freshers (0-1 years experience) in ${locationText}.
Focus on Greenhouse (boards.greenhouse.io), Lever (jobs.lever.co), Wellfound, Internshala, LinkedIn, and official company career pages in India (Bengaluru, Hyderabad, Pune, Delhi NCR, Remote).
Target roles: ${rolesText}.

Return ONLY a JSON array inside a \`\`\`json block where each object has:
company, role, roleCategory, location, workMode ("Remote"|"Hybrid"|"Onsite"|"Unspecified"), jobType ("Internship"|"Full-time"|"Intern + PPO"), source, jobUrl, description, postedAt (or "Unverified"), postedDateVerified (boolean), graduationBatch (only list "${params.graduationYear}" if actually stated, else "Not explicitly specified"), experienceRequired, salaryOrStipend, deadline, requiredSkills (array), preferredSkills (array), responsibilities (array), learningTips (array).`;

  const searchRes = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: MODEL,
      contents: searchPrompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    })
  );

  const chunks = searchRes.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const groundingSources = chunks
    .map((c) => c.web)
    .filter((w): w is { uri: string; title: string } => Boolean(w?.uri))
    .map((w) => ({ title: w.title || w.uri, uri: w.uri }));

  const directParsed = tryExtractJsonArray(searchRes.text || '');
  if (directParsed && directParsed.length > 0) {
    return {
      jobs: directParsed.map(sanitizeAnalyzedJob),
      groundingSources,
    };
  }

  // Fallback structured pass only if single-call JSON block wasn't directly parseable
  const structuredRes = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: LITE_MODEL,
      contents: `Convert the discovered job search findings below into a clean JSON array of up to 6 job opportunities.
Preserve actual URLs from the findings or grounding sources below. If a posting date is missing or unclear, set postedDateVerified to false and postedAt to "Unverified". Do NOT fabricate graduation batch eligibility.

FINDINGS:
${searchRes.text || ''}

GROUNDING SOURCES:
${JSON.stringify(groundingSources)}`,
      config: {
        systemInstruction:
          'You extract structured job opportunity JSON accurately from web search findings. Never invent fake URLs or unstated eligibility.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: jobSchema,
        },
      },
    })
  );

  const parsed = JSON.parse((structuredRes.text ?? '[]').trim()) as Partial<AnalyzedJobInput>[];
  return {
    jobs: parsed.map(sanitizeAnalyzedJob),
    groundingSources,
  };
}

export async function analyzeJobInput(params: {
  jobUrl?: string;
  rawText?: string;
}): Promise<AnalyzedJobInput> {
  const ai = getAiClient();
  let sourceMaterial = (params.rawText || '').trim();

  if (params.jobUrl && sourceMaterial.length < 120) {
    const urlRes = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: MODEL,
        contents: `Read the job posting at ${params.jobUrl} and extract the full job details, company name, role title, location, work mode, job type, graduation batch eligibility, experience required, required skills, preferred skills, responsibilities, salary/stipend, posted date, and deadline.`,
        config: {
          tools: [{ urlContext: {} }],
        },
      })
    );
    sourceMaterial = `${sourceMaterial}\n\nURL_CONTENT:\n${urlRes.text || ''}`.trim();
  }

  if (!sourceMaterial) {
    throw new GeminiHttpError(400, 'Provide a Job URL or paste a Job Description to analyze.');
  }

  const res = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: MODEL,
      contents: `Analyze this job posting and extract structured fields.
Job URL (if provided): ${params.jobUrl || 'Not provided'}

JOB POSTING TEXT:
${sourceMaterial}`,
      config: {
        systemInstruction:
          'Extract factual structured job requirements. Distinguish requiredSkills from preferredSkills. Never fabricate graduationBatch or postedDateVerified—mark postedDateVerified false if no explicit date is stated.',
        responseMimeType: 'application/json',
        responseSchema: jobSchema,
      },
    })
  );

  const parsed = JSON.parse((res.text ?? '{}').trim()) as Partial<AnalyzedJobInput>;
  if (params.jobUrl && !parsed.jobUrl) {
    parsed.jobUrl = params.jobUrl;
  }
  return sanitizeAnalyzedJob(parsed);
}

export async function generateTailoredResumeContent(params: {
  job: DiscoveredJob;
  profile: CandidateProfile;
  skills: CandidateSkill[];
  experiences: CandidateExperience[];
  resumeType: ResumeVariant;
}): Promise<StructuredResumeContent> {
  const ai = getAiClient();

  const verifiedSkills = params.skills.filter((s) => s.verified);
  const verifiedExps = params.experiences.filter((e) => e.verified);

  const prompt = `Create a tailored, single-column ATS resume structure for the "${params.resumeType}" variant targeting "${params.job.role}" at "${params.job.company}".

STRICT TRUTHFULNESS RULES:
1. You may ONLY reference skills, employers, roles, projects, dates, education, and certifications present in the VERIFIED CANDIDATE DATA below.
2. NEVER invent new companies, metrics, percentages, tools, degrees, or skills that are not in the verified candidate data.
3. Reorder and rephrase existing verified bullets concisely to emphasize alignment with the TARGET JOB REQUIREMENTS, weaving in exact JD terminology ONLY where truthful to the candidate's actual work.
4. Keep to concise single-page density (2–3 crisp bullets per experience/project).

VERIFIED CANDIDATE PROFILE:
${JSON.stringify({
  fullName: params.profile.fullName,
  email: params.profile.email,
  phone: params.profile.phone,
  location: params.profile.location,
  linkedinUrl: params.profile.linkedinUrl,
  githubUrl: params.profile.githubUrl,
  portfolioUrl: params.profile.portfolioUrl,
  collegeName: params.profile.collegeName,
  degree: params.profile.degree,
  specialization: params.profile.specialization,
  graduationYear: params.profile.graduationYear,
  cgpa: params.profile.cgpa,
  masterResumeSummary: params.profile.masterResumeSummary,
})}

VERIFIED TECHNICAL SKILLS:
${JSON.stringify(verifiedSkills.map((s) => ({ name: s.name, category: s.category, proficiency: s.proficiency })))}

VERIFIED EXPERIENCES, FREELANCE, PROJECTS & CERTIFICATIONS:
${JSON.stringify(
  verifiedExps.map((e) => ({
    title: e.title,
    organization: e.organization,
    role: e.role,
    type: e.experienceType,
    startDate: e.startDate,
    endDate: e.endDate,
    summary: e.summary,
    highlights: e.highlights,
    technologies: e.technologies,
  }))
)}

TARGET JOB REQUIREMENTS:
${JSON.stringify({
  company: params.job.company,
  role: params.job.role,
  requiredSkills: params.job.requiredSkills,
  preferredSkills: params.job.preferredSkills,
  responsibilities: params.job.responsibilities,
})}`;

  const res = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: {
        systemInstruction:
          'You are an ATS resume specialist. Output strictly truthful resume JSON sourced exclusively from the verified candidate profile.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            fullName: { type: Type.STRING },
            contactLine: { type: Type.STRING },
            summary: { type: Type.STRING },
            education: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  institution: { type: Type.STRING },
                  degreeLine: { type: Type.STRING },
                  dateRange: { type: Type.STRING },
                  details: { type: Type.STRING },
                },
                required: ['institution', 'degreeLine', 'dateRange', 'details'],
              },
            },
            skills: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  items: { type: Type.STRING },
                },
                required: ['label', 'items'],
              },
            },
            experience: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  dateRange: { type: Type.STRING },
                  bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['title', 'subtitle', 'dateRange', 'bullets'],
              },
            },
            projects: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  dateRange: { type: Type.STRING },
                  bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['title', 'subtitle', 'dateRange', 'bullets'],
              },
            },
            certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['fullName', 'contactLine', 'summary', 'education', 'skills', 'experience', 'projects', 'certifications'],
        },
      },
    })
  );

  const parsed = JSON.parse((res.text ?? '{}').trim()) as StructuredResumeContent;
  return {
    fullName: (parsed.fullName || params.profile.fullName).slice(0, 120),
    contactLine: (parsed.contactLine || `${params.profile.email} | ${params.profile.location}`).slice(0, 400),
    summary: (parsed.summary || '').slice(0, 1200),
    education: (parsed.education || []).slice(0, 5),
    skills: (parsed.skills || []).slice(0, 10),
    experience: (parsed.experience || []).slice(0, 10),
    projects: (parsed.projects || []).slice(0, 10),
    certifications: (parsed.certifications || []).slice(0, 10),
  };
}

export async function generateApplicationPackage(params: {
  job: DiscoveredJob;
  profile: CandidateProfile;
  skills: CandidateSkill[];
  experiences: CandidateExperience[];
}): Promise<{ coverLetter: string; outreachMessage: string; draftAnswers: string }> {
  const ai = getAiClient();
  const verifiedSkills = params.skills.filter((s) => s.verified).map((s) => s.name);
  const verifiedExps = params.experiences.filter((e) => e.verified);

  const res = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: MODEL,
      contents: `Prepare application materials for "${params.job.role}" at "${params.job.company}".
Use ONLY verified facts from the candidate profile below.

CANDIDATE:
${JSON.stringify({
  fullName: params.profile.fullName,
  degree: `${params.profile.degree} ${params.profile.specialization} (${params.profile.graduationYear})`,
  collegeName: params.profile.collegeName,
  summary: params.profile.masterResumeSummary,
  skills: verifiedSkills,
  experiences: verifiedExps.map((e) => ({
    title: e.title,
    org: e.organization,
    type: e.experienceType,
    summary: e.summary,
    tech: e.technologies,
  })),
})}

JOB:
${JSON.stringify({
  company: params.job.company,
  role: params.job.role,
  requiredSkills: params.job.requiredSkills,
  responsibilities: params.job.responsibilities,
})}`,
      config: {
        systemInstruction:
          'Generate a concise, sincere cover letter, a short recruiter outreach message (under 600 chars), and 3 draft screening answers (Why this company/role?, Most relevant project?, Availability/Graduation batch?) strictly grounded in verified candidate data.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            coverLetter: { type: Type.STRING },
            outreachMessage: { type: Type.STRING },
            draftAnswers: { type: Type.STRING },
          },
          required: ['coverLetter', 'outreachMessage', 'draftAnswers'],
        },
      },
    })
  );

  const parsed = JSON.parse((res.text ?? '{}').trim()) as {
    coverLetter?: string;
    outreachMessage?: string;
    draftAnswers?: string;
  };

  return {
    coverLetter: (parsed.coverLetter || '').slice(0, 5800),
    outreachMessage: (parsed.outreachMessage || '').slice(0, 1900),
    draftAnswers: (parsed.draftAnswers || '').slice(0, 3800),
  };
}

export async function generateInterviewPrep(params: {
  job: DiscoveredJob;
}): Promise<{
  focusAreas: string[];
  dsaTopics: string[];
  skillGapPlan: { skill: string; resource: string; action: string }[];
}> {
  const ai = getAiClient();
  const res = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: MODEL,
      contents: `Create focused interview preparation and skill-gap learning recommendations for "${params.job.role}" at "${params.job.company}".
Required Skills: ${params.job.requiredSkills.join(', ')}
Missing Candidate Skills: ${params.job.missingSkills.join(', ')}
Responsibilities: ${params.job.responsibilities.join('; ')}`,
      config: {
        systemInstruction:
          'Provide practical, concise interview prep guidance tailored for a 2027 engineering fresher.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            focusAreas: { type: Type.ARRAY, items: { type: Type.STRING } },
            dsaTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
            skillGapPlan: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  skill: { type: Type.STRING },
                  resource: { type: Type.STRING },
                  action: { type: Type.STRING },
                },
                required: ['skill', 'resource', 'action'],
              },
            },
          },
          required: ['focusAreas', 'dsaTopics', 'skillGapPlan'],
        },
      },
    })
  );

  const parsed = JSON.parse((res.text ?? '{}').trim()) as {
    focusAreas?: string[];
    dsaTopics?: string[];
    skillGapPlan?: { skill: string; resource: string; action: string }[];
  };

  return {
    focusAreas: parsed.focusAreas || [],
    dsaTopics: parsed.dsaTopics || [],
    skillGapPlan: parsed.skillGapPlan || [],
  };
}
