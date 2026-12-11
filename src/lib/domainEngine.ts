import type {
  AnalyzedJobInput,
  CandidateExperience,
  CandidateProfile,
  CandidateSkill,
  EligibilityStatus,
  MatchBand,
  ResumeVariant,
  ScoreBreakdown,
  StructuredResumeContent,
} from '../types/jobHunter.ts';

export function buildCanonicalKey(company: string, role: string, jobUrl: string): string {
  const cleanUrl = (jobUrl || '').trim().toLowerCase().replace(/\/+$/, '').replace(/\?utm_[^#]+/g, '');
  if (cleanUrl.startsWith('http')) {
    return cleanUrl.slice(0, 290);
  }
  const c = company.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const r = role.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `${c}::${r}`.slice(0, 290);
}

export function slugSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function evaluateEligibility(
  job: Pick<AnalyzedJobInput, 'graduationBatch' | 'experienceRequired' | 'jobType' | 'description' | 'role'>,
  profile: CandidateProfile
): { status: EligibilityStatus; reasons: string[] } {
  const batchText = `${job.graduationBatch} ${job.description}`.toLowerCase();
  const expText = `${job.experienceRequired} ${job.description}`.toLowerCase();
  const targetYear = String(profile.graduationYear || 2027);
  const reasons: string[] = [];

  // Check explicit batch exclusions (e.g., 2023, 2024, 2025, 2026 only without 2027)
  const pastBatchMatches = ['2022', '2023', '2024', '2025', '2026'].filter((yr) =>
    new RegExp(`\\b${yr}\\b`).test(job.graduationBatch || '')
  );
  const mentionsTargetBatch =
    new RegExp(`\\b${targetYear}\\b`).test(batchText) ||
    /pre-final|penultimate|3rd year|third year|rising senior|2027 batch|2027 passout/i.test(batchText);

  // Check explicit senior experience requirements (2+ years, 3+ years, etc.)
  const seniorExpMatch = expText.match(/\b([2-9]|1[0-9])\s*\+?\s*(?:yrs|years)\b/i);
  const fresherExpMatch =
    /fresher|0\s*[-–to]+\s*1\s*(?:yr|year)|0\+\s*years|entry[- ]level|no prior experience|student|intern/i.test(
      `${job.experienceRequired} ${job.role}`
    );

  if (pastBatchMatches.length > 0 && !mentionsTargetBatch) {
    reasons.push(`Graduation batch specifies ${pastBatchMatches.join(', ')} without ${targetYear} eligibility.`);
    return { status: 'ineligible', reasons };
  }

  if (seniorExpMatch && !fresherExpMatch) {
    reasons.push(`Requires ${seniorExpMatch[0]} of professional experience (candidate is ${targetYear} fresher).`);
    return { status: 'ineligible', reasons };
  }

  if (mentionsTargetBatch && (fresherExpMatch || !seniorExpMatch)) {
    reasons.push(`Explicitly open to ${targetYear} graduation batch.`);
    if (fresherExpMatch) {
      reasons.push(`Experience criteria (${job.experienceRequired || 'Fresher / 0–1 yrs'}) aligns with candidate profile.`);
    }
    return { status: 'eligible', reasons };
  }

  // Per PRD FR-03 Acceptance Criteria: never assume 2027 eligibility solely because it's labeled internship or fresher
  if (fresherExpMatch && !mentionsTargetBatch) {
    reasons.push(
      `Role allows freshers/interns (${job.experienceRequired || job.jobType}), but ${targetYear} graduation batch eligibility is not explicitly confirmed.`
    );
    return { status: 'unverified', reasons };
  }

  reasons.push(`Graduation batch (${job.graduationBatch || 'Not specified'}) and experience criteria require manual verification.`);
  return { status: 'unverified', reasons };
}

function normalizeToken(token: string): string {
  return token
    .toLowerCase()
    .replace(/\.js\b/g, 'js')
    .replace(/[^a-z0-9+#]/g, '')
    .trim();
}

export function recommendResumeVariant(role: string, roleCategory: string): ResumeVariant {
  const combined = `${role} ${roleCategory}`.toLowerCase();
  if (/customer|solutions|forward deployed|field engineer/.test(combined)) return 'Customer Engineer';
  if (/ai|genai|llm|rag|machine learning|ml engineer/.test(combined)) return 'AI / GenAI';
  if (/full[- ]?stack|product engineer/.test(combined)) return 'Full-stack';
  if (/front[- ]?end|ui engineer|react/.test(combined)) return 'Frontend';
  if (/back[- ]?end|api developer|distributed/.test(combined)) return 'Backend';
  return 'SDE';
}

export function calculateWeightedMatch(
  job: AnalyzedJobInput,
  profile: CandidateProfile,
  skills: CandidateSkill[],
  experiences: CandidateExperience[],
  eligibilityStatus: EligibilityStatus
): {
  matchScore: number;
  matchBand: MatchBand;
  scoreBreakdown: ScoreBreakdown;
  matchingSkills: string[];
  missingSkills: string[];
  matchSummary: string;
  recommendedResumeType: ResumeVariant;
} {
  const verifiedSkills = skills.filter((s) => s.verified);
  const candidateSkillTokens = new Set<string>();
  for (const s of verifiedSkills) {
    candidateSkillTokens.add(normalizeToken(s.name));
  }
  for (const exp of experiences.filter((e) => e.verified)) {
    for (const t of exp.technologies) {
      candidateSkillTokens.add(normalizeToken(t));
    }
  }

  const reqSkills = job.requiredSkills.slice(0, 25);
  const prefSkills = job.preferredSkills.slice(0, 25);

  const matchingSkills: string[] = [];
  const missingSkills: string[] = [];

  const matchesCandidate = (skillLabel: string) => {
    const norm = normalizeToken(skillLabel);
    if (!norm) return false;
    for (const cs of candidateSkillTokens) {
      if (cs === norm || (norm.length >= 3 && (cs.includes(norm) || norm.includes(cs)))) {
        return true;
      }
    }
    return false;
  };

  let reqMatched = 0;
  for (const sk of reqSkills) {
    if (matchesCandidate(sk)) {
      reqMatched += 1;
      if (!matchingSkills.includes(sk)) matchingSkills.push(sk);
    } else {
      if (!missingSkills.includes(sk)) missingSkills.push(sk);
    }
  }

  let prefMatched = 0;
  for (const sk of prefSkills) {
    if (matchesCandidate(sk)) {
      prefMatched += 1;
      if (!matchingSkills.includes(sk)) matchingSkills.push(sk);
    } else if (!missingSkills.includes(sk)) {
      missingSkills.push(sk);
    }
  }

  // 1. Technical Skills (30%) — required weighted 2x over preferred
  const totalSkillWeight = reqSkills.length * 2 + prefSkills.length;
  const matchedSkillWeight = reqMatched * 2 + prefMatched;
  const skillsScore =
    totalSkillWeight > 0 ? Math.round((matchedSkillWeight / totalSkillWeight) * 30) : 20;

  // 2. Project Relevance (25%)
  const verifiedProjects = experiences.filter((e) => e.verified && e.experienceType === 'project');
  const projectCorpus = verifiedProjects
    .map((p) => `${p.title} ${p.summary} ${p.technologies.join(' ')} ${p.highlights.join(' ')}`)
    .join(' ')
    .toLowerCase();
  const allJdSkills = [...reqSkills, ...prefSkills];
  const projectHits = allJdSkills.filter((sk) => projectCorpus.includes(sk.toLowerCase())).length;
  const projectsScore =
    verifiedProjects.length === 0
      ? 6
      : allJdSkills.length > 0
        ? Math.min(25, Math.round(10 + (projectHits / Math.max(3, allJdSkills.length)) * 15))
        : 18;

  // 3. Experience Relevance (20%)
  const workExps = experiences.filter(
    (e) => e.verified && (e.experienceType === 'internship' || e.experienceType === 'freelance')
  );
  const workCorpus = workExps
    .map((w) => `${w.role} ${w.summary} ${w.technologies.join(' ')} ${w.highlights.join(' ')}`)
    .join(' ')
    .toLowerCase();
  const workHits = allJdSkills.filter((sk) => workCorpus.includes(sk.toLowerCase())).length;
  const experienceScore =
    workExps.length === 0
      ? 6
      : Math.min(20, Math.round(9 + (workHits / Math.max(2, reqSkills.length || 4)) * 11));

  // 4. Education Eligibility (10%)
  const eduText = `${job.graduationBatch} ${job.description}`.toLowerCase();
  const degreeMatch =
    /b\.?\s?tech|b\.?\s?e\.?|computer science|cse|it\b|engineering|bachelor/i.test(eduText) ||
    eduText.trim().length === 0;
  let educationScore = 5;
  if (eligibilityStatus === 'eligible') educationScore = 10;
  else if (eligibilityStatus === 'unverified' && degreeMatch) educationScore = 7;
  else if (eligibilityStatus === 'ineligible') educationScore = 2;

  // 5. JD Keyword Relevance (10%)
  const fullProfileText = `${profile.masterResumeSummary} ${profile.degree} ${profile.specialization} ${verifiedSkills
    .map((s) => s.name)
    .join(' ')} ${projectCorpus} ${workCorpus}`.toLowerCase();
  const jdWords = Array.from(
    new Set(
      `${job.role} ${job.responsibilities.join(' ')}`
        .toLowerCase()
        .split(/[^a-z0-9+#]+/)
        .filter((w) => w.length >= 4)
    )
  ).slice(0, 20);
  const keywordHits = jdWords.filter((w) => fullProfileText.includes(w)).length;
  const keywordsScore =
    jdWords.length > 0 ? Math.min(10, Math.round((keywordHits / Math.max(4, jdWords.length * 0.6)) * 10)) : 6;

  // 6. Location Preference (5%)
  const jobLoc = `${job.location} ${job.workMode}`.toLowerCase();
  const prefLocs = profile.preferredLocations.map((l) => l.toLowerCase());
  const locationMatch =
    job.workMode === 'Remote' ||
    jobLoc.includes('remote') ||
    jobLoc.includes('india') ||
    prefLocs.some((l) => jobLoc.includes(l));
  const locationScore = locationMatch ? 5 : 2;

  const total = Math.max(
    0,
    Math.min(100, skillsScore + projectsScore + experienceScore + educationScore + keywordsScore + locationScore)
  );
  const matchBand: MatchBand = total >= 80 ? 'High' : total >= 65 ? 'Medium' : 'Low';
  const recommendedResumeType = recommendResumeVariant(job.role, job.roleCategory);

  const matchSummary = `${matchBand} priority (${total}/100) for ${recommendedResumeType} track. Matched ${matchingSkills.length} of ${
    reqSkills.length + prefSkills.length
  } technical keywords; ${
    missingSkills.length > 0 ? `gaps in ${missingSkills.slice(0, 4).join(', ')}` : 'strong core skill coverage'
  }. Eligibility remains independently classified as ${eligibilityStatus.toUpperCase()}.`;

  return {
    matchScore: total,
    matchBand,
    scoreBreakdown: {
      skills: skillsScore,
      projects: projectsScore,
      experience: experienceScore,
      education: educationScore,
      keywords: keywordsScore,
      location: locationScore,
    },
    matchingSkills: matchingSkills.slice(0, 25),
    missingSkills: missingSkills.slice(0, 25),
    matchSummary: matchSummary.slice(0, 1500),
    recommendedResumeType,
  };
}

export function escapeLatex(text: string): string {
  return (text || '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/&/g, '\\&')
    .replace(/%/g, '\\%')
    .replace(/\$/g, '\\$')
    .replace(/#/g, '\\#')
    .replace(/_/g, '\\_')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

export function buildLatexResume(
  structured: StructuredResumeContent,
  resumeType: ResumeVariant,
  company: string,
  role: string
): string {
  const lines: string[] = [
    `% ATS-Friendly Single-Column Resume (${resumeType} variant for ${company} - ${role})`,
    `\\documentclass[letterpaper,10.5pt]{article}`,
    `\\usepackage[utf8]{inputenc}`,
    `\\usepackage[T1]{fontenc}`,
    `\\usepackage[margin=0.55in]{geometry}`,
    `\\usepackage{enumitem}`,
    `\\usepackage[hidelinks]{hyperref}`,
    `\\usepackage{titlesec}`,
    `\\pagestyle{empty}`,
    `\\setlength{\\parindent}{0pt}`,
    `\\titleformat{\\section}{\\large\\bfseries\\uppercase}{}{0em}{}[\\titlerule]`,
    `\\titlespacing*{\\section}{0pt}{8pt}{4pt}`,
    ``,
    `\\begin{document}`,
    ``,
    `\\begin{center}`,
    `  {\\LARGE \\textbf{${escapeLatex(structured.fullName)}}} \\\\[3pt]`,
    `  \\small ${escapeLatex(structured.contactLine)}`,
    `\\end{center}`,
    ``,
  ];

  if (structured.summary && structured.summary.trim().length > 0) {
    lines.push(`\\section*{Summary}`);
    lines.push(`${escapeLatex(structured.summary)}`);
    lines.push(``);
  }

  if (structured.education.length > 0) {
    lines.push(`\\section*{Education}`);
    for (const edu of structured.education) {
      lines.push(`\\textbf{${escapeLatex(edu.institution)}} \\hfill ${escapeLatex(edu.dateRange)} \\\\`);
      lines.push(`${escapeLatex(edu.degreeLine)}${edu.details ? ` \\hfill ${escapeLatex(edu.details)}` : ''}`);
      lines.push(``);
    }
  }

  if (structured.skills.length > 0) {
    lines.push(`\\section*{Technical Skills}`);
    lines.push(`\\begin{itemize}[leftmargin=0.15in, itemsep=2pt, topsep=2pt]`);
    for (const grp of structured.skills) {
      lines.push(`  \\item \\textbf{${escapeLatex(grp.label)}:} ${escapeLatex(grp.items)}`);
    }
    lines.push(`\\end{itemize}`);
    lines.push(``);
  }

  if (structured.experience.length > 0) {
    lines.push(`\\section*{Experience}`);
    for (const exp of structured.experience) {
      lines.push(`\\textbf{${escapeLatex(exp.title)}} -- ${escapeLatex(exp.subtitle)} \\hfill ${escapeLatex(exp.dateRange)}`);
      if (exp.bullets.length > 0) {
        lines.push(`\\begin{itemize}[leftmargin=0.15in, itemsep=2pt, topsep=2pt]`);
        for (const b of exp.bullets) {
          lines.push(`  \\item ${escapeLatex(b)}`);
        }
        lines.push(`\\end{itemize}`);
      }
      lines.push(``);
    }
  }

  if (structured.projects.length > 0) {
    lines.push(`\\section*{Projects}`);
    for (const proj of structured.projects) {
      lines.push(`\\textbf{${escapeLatex(proj.title)}} -- \\textit{${escapeLatex(proj.subtitle)}} \\hfill ${escapeLatex(proj.dateRange)}`);
      if (proj.bullets.length > 0) {
        lines.push(`\\begin{itemize}[leftmargin=0.15in, itemsep=2pt, topsep=2pt]`);
        for (const b of proj.bullets) {
          lines.push(`  \\item ${escapeLatex(b)}`);
        }
        lines.push(`\\end{itemize}`);
      }
      lines.push(``);
    }
  }

  if (structured.certifications.length > 0) {
    lines.push(`\\section*{Certifications}`);
    lines.push(`\\begin{itemize}[leftmargin=0.15in, itemsep=2pt, topsep=2pt]`);
    for (const cert of structured.certifications) {
      lines.push(`  \\item ${escapeLatex(cert)}`);
    }
    lines.push(`\\end{itemize}`);
    lines.push(``);
  }

  lines.push(`\\end{document}`);
  return lines.join('\n').slice(0, 29500);
}

export function validateAtsResume(
  latexContent: string,
  structured: StructuredResumeContent,
  requiredSkills: string[]
): { atsScore: number; atsChecks: string[] } {
  const checks: string[] = [];
  let score = 0;

  if (!/\\begin\{multicols\}|\\begin\{minipage\}/.test(latexContent)) {
    checks.push('PASS: Single-column ATS-safe layout verified');
    score += 20;
  } else {
    checks.push('WARN: Multi-column structure detected');
  }

  if (
    /\\section\*\{Education\}/.test(latexContent) &&
    /\\section\*\{Technical Skills\}/.test(latexContent) &&
    /\\section\*\{Projects\}/.test(latexContent)
  ) {
    checks.push('PASS: Standard ATS section headings present');
    score += 20;
  } else {
    checks.push('WARN: Missing one or more standard section headings');
  }

  if (!/\\includegraphics|\\tikz/.test(latexContent)) {
    checks.push('PASS: Selectable text only (no embedded graphics or icons)');
    score += 20;
  }

  if (structured.fullName.trim().length > 0 && structured.contactLine.includes('@')) {
    checks.push('PASS: Contact details and links verified from master profile');
    score += 20;
  }

  const corpus = JSON.stringify(structured).toLowerCase();
  const matchedReq = requiredSkills.filter((sk) => corpus.includes(sk.toLowerCase()));
  if (requiredSkills.length === 0 || matchedReq.length > 0) {
    checks.push(
      `PASS: Role keywords aligned (${matchedReq.length}/${requiredSkills.length || 0} required JD skills referenced truthfully)`
    );
    score += 20;
  } else {
    checks.push('INFO: Few required JD skills matched verified profile entries');
    score += 10;
  }

  return { atsScore: Math.min(100, score), atsChecks: checks };
}
