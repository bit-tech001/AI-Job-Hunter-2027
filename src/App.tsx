import type { User } from 'firebase/auth';
import {
  Bell,
  Briefcase,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  UserCog,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { ApplicationTrackerView } from './components/ApplicationTrackerView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { DigestAndAlertsView } from './components/DigestAndAlertsView.tsx';
import { GoogleSignInButton } from './components/GoogleSignInButton.tsx';
import { JobsExplorerView } from './components/JobsExplorerView.tsx';
import { ProfileSettingsView } from './components/ProfileSettingsView.tsx';
import { ResumeStudioView } from './components/ResumeStudioView.tsx';
import {
  buildCanonicalKey,
  buildLatexResume,
  calculateWeightedMatch,
  evaluateEligibility,
  validateAtsResume,
} from './lib/domainEngine.ts';
import {
  getInMemoryAccessToken,
  googleSignIn,
  logoutUser,
  subscribeAuth,
} from './lib/firebase.ts';
import {
  addCandidateExperience,
  addCandidateSkill,
  buildDigestMetrics,
  createDigestNotification,
  createOrUpdateApplication,
  deleteCandidateExperience,
  deleteCandidateSkill,
  deleteJobRecord,
  ensureStarterProfile,
  loadCandidateWorkspace,
  markNotificationRead,
  saveDiscoveredJob,
  saveTailoredResume,
  toggleSkillVerified,
  updateCandidateProfile,
  updateTailoredResumeLatex,
} from './lib/firestoreStore.ts';
import type {
  AnalyzedJobInput,
  CandidateExperience,
  CandidateProfile,
  CandidateSkill,
  DigestNotification,
  DiscoveredJob,
  JobApplication,
  ResumeVariant,
  TailoredResume,
} from './types/jobHunter.ts';

type NavTab = 'dashboard' | 'explorer' | 'resumes' | 'tracker' | 'digest' | 'profile';

const TAB_LABELS: Record<NavTab, string> = {
  dashboard: 'Overview',
  explorer: 'Jobs Explorer',
  resumes: 'Resume Studio',
  tracker: 'Application Tracker',
  digest: 'Daily Digest',
  profile: 'Profile & Settings',
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [skills, setSkills] = useState<CandidateSkill[]>([]);
  const [experiences, setExperiences] = useState<CandidateExperience[]>([]);
  const [jobs, setJobs] = useState<DiscoveredJob[]>([]);
  const [resumes, setResumes] = useState<TailoredResume[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [notifications, setNotifications] = useState<DigestNotification[]>([]);

  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [groundingSources, setGroundingSources] = useState<{ title: string; uri: string }[]>([]);

  const [isDiscovering, setIsDiscovering] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingResume, setIsGeneratingResume] = useState(false);
  const [isPreparingApp, setIsPreparingApp] = useState(false);
  const [isGeneratingDigest, setIsGeneratingDigest] = useState(false);

  const [errorBanner, setErrorBanner] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? '' : curr));
    }, 4000);
  }, []);

  const hydrateWorkspace = useCallback(async (firebaseUser: User) => {
    setLoadingWorkspace(true);
    setErrorBanner('');
    try {
      await ensureStarterProfile(firebaseUser);
      const data = await loadCandidateWorkspace(firebaseUser.uid);
      setProfile(data.profile);
      setSkills(data.skills);
      setExperiences(data.experiences);
      setJobs(data.jobs);
      setResumes(data.resumes);
      setApplications(data.applications);
      setNotifications(data.notifications);
      if (data.jobs.length > 0) {
        setSelectedJobId((prev) => prev || data.jobs[0].id);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to load workspace data.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    const unsub = subscribeAuth((u, token) => {
      setUser(u);
      setAccessToken(token || getInMemoryAccessToken());
      setAuthReady(true);
      if (u) {
        hydrateWorkspace(u);
      } else {
        setProfile(null);
        setSkills([]);
        setExperiences([]);
        setJobs([]);
        setResumes([]);
        setApplications([]);
        setNotifications([]);
      }
    });
    return unsub;
  }, [hydrateWorkspace]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setErrorBanner('');
    try {
      const res = await googleSignIn();
      setUser(res.user);
      setAccessToken(res.accessToken);
      await hydrateWorkspace(res.user);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleRefreshGoogleToken = async (): Promise<string | null> => {
    try {
      const res = await googleSignIn();
      setAccessToken(res.accessToken);
      return res.accessToken;
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to authorize Google Sheets.');
      return null;
    }
  };

  const ingestAnalyzedJob = useCallback(
    async (analyzed: AnalyzedJobInput): Promise<DiscoveredJob | null> => {
      if (!user || !profile) return null;
      const canonicalKey = buildCanonicalKey(analyzed.company, analyzed.role, analyzed.jobUrl);
      const duplicate = jobs.find((j) => j.canonicalKey === canonicalKey);
      if (duplicate) {
        return null;
      }

      const eligibility = evaluateEligibility(analyzed, profile);
      const match = calculateWeightedMatch(
        analyzed,
        profile,
        skills,
        experiences,
        eligibility.status
      );

      const saved = await saveDiscoveredJob(user.uid, {
        canonicalKey,
        company: analyzed.company,
        role: analyzed.role,
        roleCategory: analyzed.roleCategory,
        location: analyzed.location,
        workMode: analyzed.workMode,
        jobType: analyzed.jobType,
        source: analyzed.source,
        jobUrl: analyzed.jobUrl,
        description: analyzed.description,
        postedAt: analyzed.postedAt,
        postedDateVerified: analyzed.postedDateVerified,
        discoveredAt: new Date().toISOString().slice(0, 10),
        graduationBatch: analyzed.graduationBatch,
        experienceRequired: analyzed.experienceRequired,
        salaryOrStipend: analyzed.salaryOrStipend,
        deadline: analyzed.deadline,
        eligibilityStatus: eligibility.status,
        eligibilityReasons: eligibility.reasons,
        requiredSkills: analyzed.requiredSkills,
        preferredSkills: analyzed.preferredSkills,
        responsibilities: analyzed.responsibilities,
        matchScore: match.matchScore,
        matchBand: match.matchBand,
        matchSummary: match.matchSummary,
        scoreBreakdown: match.scoreBreakdown,
        matchingSkills: match.matchingSkills,
        missingSkills: match.missingSkills,
        learningTips: analyzed.learningTips,
        recommendedResumeType: match.recommendedResumeType,
        isExpired: false,
      });

      return saved;
    },
    [user, profile, jobs, skills, experiences]
  );

  const handleDiscoverJobs = async (roles: string[], location: string) => {
    if (!profile || !user) return;
    setIsDiscovering(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/ai/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roles,
          location,
          graduationYear: profile.graduationYear,
          freshnessHours: profile.freshnessHours,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Discovery request failed.');

      const found: AnalyzedJobInput[] = data.jobs || [];
      setGroundingSources(data.groundingSources || []);

      const inserted: DiscoveredJob[] = [];
      let skipped = 0;
      const seenKeys = new Set(jobs.map((j) => j.canonicalKey));

      for (const item of found) {
        const key = buildCanonicalKey(item.company, item.role, item.jobUrl);
        if (seenKeys.has(key)) {
          skipped += 1;
          continue;
        }
        seenKeys.add(key);
        const saved = await ingestAnalyzedJob(item);
        if (saved) inserted.push(saved);
      }

      if (inserted.length > 0) {
        setJobs((prev) => [...inserted, ...prev]);
        setSelectedJobId(inserted[0].id);
      }
      showToast(
        `Discovered ${inserted.length} new job(s)${skipped > 0 ? ` (${skipped} duplicates skipped)` : ''}.`
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Job discovery failed.');
    } finally {
      setIsDiscovering(false);
    }
  };

  const handleAnalyzeJob = async (jobUrl: string, rawText: string) => {
    if (!user || !profile) return;
    setIsAnalyzing(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/ai/analyze-job', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobUrl, rawText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Job analysis failed.');

      const saved = await ingestAnalyzedJob(data.job as AnalyzedJobInput);
      if (!saved) {
        showToast('Duplicate listing detected — this job is already in your explorer.');
        return;
      }
      setJobs((prev) => [saved, ...prev]);
      setSelectedJobId(saved.id);
      showToast(`Analyzed ${saved.company} (${saved.matchScore}/100 · ${saved.eligibilityStatus}).`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Job analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAddManualJob = async (analyzed: AnalyzedJobInput) => {
    if (!user || !profile) return;
    setErrorBanner('');
    try {
      const saved = await ingestAnalyzedJob(analyzed);
      if (!saved) {
        showToast('Duplicate listing detected — this job is already in your explorer.');
        return;
      }
      setJobs((prev) => [saved, ...prev]);
      setSelectedJobId(saved.id);
      showToast(`Saved ${saved.company} (${saved.matchScore}/100 · ${saved.eligibilityStatus}).`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save manual job.');
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    if (!user) return;
    await deleteJobRecord(user.uid, jobId);
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
    if (selectedJobId === jobId) setSelectedJobId(null);
    showToast('Removed job record.');
  };

  const handleGenerateResume = async (
    jobId: string,
    variant: ResumeVariant
  ): Promise<TailoredResume | null> => {
    if (!user || !profile) return null;
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return null;

    setIsGeneratingResume(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/ai/generate-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ job, profile, skills, experiences, resumeType: variant }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate resume.');

      const structured = data.structuredContent;
      const latexContent = buildLatexResume(structured, variant, job.company, job.role);
      const validation = validateAtsResume(latexContent, structured, job.requiredSkills);
      const nextVersion =
        resumes
          .filter((r) => r.jobId === job.id)
          .reduce((max, r) => Math.max(max, r.version), 0) + 1;

      const saved = await saveTailoredResume(user.uid, {
        jobId: job.id,
        company: job.company,
        role: job.role,
        resumeType: variant,
        latexContent,
        structuredContent: structured,
        atsChecks: validation.atsChecks,
        atsScore: validation.atsScore,
        version: nextVersion,
      });

      setResumes((prev) => [saved, ...prev]);
      showToast(`Generated ${variant} resume v${nextVersion} (ATS ${validation.atsScore}/100).`);
      return saved;
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Resume generation failed.');
      return null;
    } finally {
      setIsGeneratingResume(false);
    }
  };

  const handleSaveLatexEdits = async (
    resumeId: string,
    latexContent: string,
    atsChecks: string[],
    atsScore: number
  ) => {
    if (!user) return;
    await updateTailoredResumeLatex(user.uid, resumeId, latexContent, atsChecks, atsScore);
    setResumes((prev) =>
      prev.map((r) =>
        r.id === resumeId ? { ...r, latexContent, atsChecks, atsScore } : r
      )
    );
    showToast(`Saved LaTeX changes (ATS ${atsScore}/100).`);
  };

  const handlePrepareApplication = async (jobId: string) => {
    if (!user || !profile) return;
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;

    const existingApp = applications.find((a) => a.jobId === job.id) || null;
    setIsPreparingApp(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/ai/prepare-application', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ job, profile, skills, experiences }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to prepare application.');

      const latestResume = resumes
        .filter((r) => r.jobId === job.id)
        .sort((a, b) => b.version - a.version)[0];

      const savedApp = await createOrUpdateApplication(user.uid, existingApp?.id || null, {
        jobId: job.id,
        resumeId: latestResume?.id || existingApp?.resumeId || '',
        company: job.company,
        role: job.role,
        jobUrl: job.jobUrl,
        applicationStatus: existingApp ? existingApp.applicationStatus : 'Pending Review',
        approvalStatus: existingApp ? existingApp.approvalStatus : 'pending_review',
        coverLetter: data.coverLetter || '',
        outreachMessage: data.outreachMessage || '',
        draftAnswers: data.draftAnswers || '',
        appliedAt: existingApp?.appliedAt || '',
        sheetSyncedAt: existingApp?.sheetSyncedAt || '',
        notes: existingApp?.notes || '',
      });

      setApplications((prev) => {
        const exists = prev.some((a) => a.id === savedApp.id);
        return exists ? prev.map((a) => (a.id === savedApp.id ? savedApp : a)) : [savedApp, ...prev];
      });
      setActiveTab('tracker');
      showToast(`Prepared application for ${job.company} — queued for your approval.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Application preparation failed.');
    } finally {
      setIsPreparingApp(false);
    }
  };

  const handleUpdateApplication = async (updated: JobApplication) => {
    if (!user) return;
    const saved = await createOrUpdateApplication(user.uid, updated.id, {
      jobId: updated.jobId,
      resumeId: updated.resumeId,
      company: updated.company,
      role: updated.role,
      jobUrl: updated.jobUrl,
      applicationStatus: updated.applicationStatus,
      approvalStatus: updated.approvalStatus,
      coverLetter: updated.coverLetter,
      outreachMessage: updated.outreachMessage,
      draftAnswers: updated.draftAnswers,
      appliedAt: updated.appliedAt,
      sheetSyncedAt: updated.sheetSyncedAt,
      notes: updated.notes,
    });
    setApplications((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
  };

  const handleMarkAppsSynced = async (appIds: string[], syncedAt: string) => {
    if (!user) return;
    for (const app of applications) {
      if (appIds.includes(app.id)) {
        await createOrUpdateApplication(user.uid, app.id, {
          ...app,
          sheetSyncedAt: syncedAt,
        });
      }
    }
    setApplications((prev) =>
      prev.map((a) => (appIds.includes(a.id) ? { ...a, sheetSyncedAt: syncedAt } : a))
    );
  };

  const handleGenerateDigest = async () => {
    if (!user || !profile) return;
    setIsGeneratingDigest(true);
    try {
      const metrics = buildDigestMetrics(jobs, applications);
      const summary = `Discovered ${metrics.totalDiscovered} jobs (${metrics.eligible2027} confirmed 2027-eligible, ${metrics.highMatch} high-match 80+). Includes ${metrics.aiRoles} AI/GenAI roles and ${metrics.sdeFullstackRoles} SDE/Full-stack roles, with ${metrics.pendingReviews} applications awaiting your approval.`;
      const created = await createDigestNotification(
        user.uid,
        `Daily Job Digest — ${new Date().toISOString().slice(0, 10)}`,
        'daily_digest',
        summary,
        metrics
      );
      setNotifications((prev) => [created, ...prev]);
      showToast('Generated today’s job digest.');
    } finally {
      setIsGeneratingDigest(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-500">Loading workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-blue-600">Class of 2027 · India & Remote</p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              AI Job Hunter 2027
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sign in with Google to initialize your verified B.Tech 2027 candidate profile, discover fresh SDE and AI/GenAI opportunities, tailor single-column ATS LaTeX resumes, and sync your tracker directly to Google Sheets.
            </p>
          </div>

          <div className="border-t border-slate-200 pt-5 space-y-4">
            <GoogleSignInButton
              onClick={handleSignIn}
              disabled={signingIn}
              label={signingIn ? 'Signing in...' : 'Sign in with Google'}
            />
            {errorBanner && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {errorBanner}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (loadingWorkspace || !profile) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="text-sm font-medium text-slate-900">Preparing your 2027 job workspace</p>
          <p className="text-xs text-slate-500">Loading profile, discovered roles, and resumes...</p>
        </div>
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.read).length;
  const pendingReviewCount = applications.filter((a) => a.approvalStatus === 'pending_review').length;

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'dashboard', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'explorer', label: 'Jobs Explorer', icon: <Briefcase className="w-4 h-4" />, count: jobs.length },
    { id: 'resumes', label: 'Resume Studio', icon: <FileText className="w-4 h-4" />, count: resumes.length },
    {
      id: 'tracker',
      label: 'Application Tracker',
      icon: <ClipboardCheck className="w-4 h-4" />,
      count: pendingReviewCount || undefined,
    },
    {
      id: 'digest',
      label: 'Daily Digest',
      icon: <Bell className="w-4 h-4" />,
      count: unreadCount || undefined,
    },
    { id: 'profile', label: 'Profile & Settings', icon: <UserCog className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-14 px-5 border-b border-slate-200 flex items-center">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            AI Job Hunter 2027
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.count !== undefined && item.count > 0 && (
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">{profile.fullName}</p>
            <p className="text-xs text-slate-500 truncate">{profile.email}</p>
          </div>
          <button
            type="button"
            onClick={() => logoutUser()}
            className="w-full inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-900">
                AI Job Hunter 2027
              </span>
              <button type="button" onClick={() => setMobileMenuOpen(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg ${
                    activeTab === item.id
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    {item.icon}
                    {item.label}
                  </span>
                </button>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 md:pl-60 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="no-print h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="md:hidden p-1.5 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">Workspace</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {TAB_LABELS[activeTab]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('explorer');
                handleDiscoverJobs(profile.preferredRoles, 'India / Remote');
              }}
              disabled={isDiscovering}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              {isDiscovering ? 'Discovering...' : 'Discover Jobs'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {errorBanner && (
            <div className="no-print bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs flex items-center justify-between gap-4">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner('')}
                className="font-medium underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {toastMessage && (
            <div className="no-print bg-slate-900 text-white rounded-xl px-4 py-2.5 text-xs flex items-center justify-between gap-4">
              <span>{toastMessage}</span>
              <button
                type="button"
                onClick={() => setToastMessage('')}
                className="text-slate-300 hover:text-white"
              >
                Close
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              profile={profile}
              jobs={jobs}
              resumes={resumes}
              applications={applications}
              notifications={notifications}
              onNavigate={(t) => setActiveTab(t)}
              onSelectJob={(id) => setSelectedJobId(id)}
              onRunDiscovery={() => {
                setActiveTab('explorer');
                handleDiscoverJobs(profile.preferredRoles, 'India / Remote');
              }}
              isDiscovering={isDiscovering}
            />
          )}

          {activeTab === 'explorer' && (
            <JobsExplorerView
              profile={profile}
              jobs={jobs}
              selectedJobId={selectedJobId}
              onSelectJob={setSelectedJobId}
              onDiscoverJobs={handleDiscoverJobs}
              onAnalyzeJob={handleAnalyzeJob}
              onAddManualJob={handleAddManualJob}
              onDeleteJob={handleDeleteJob}
              onOpenResumeStudio={(jobId) => {
                setSelectedJobId(jobId);
                setActiveTab('resumes');
              }}
              onPrepareApplication={handlePrepareApplication}
              isDiscovering={isDiscovering}
              isAnalyzing={isAnalyzing}
              isPreparingApp={isPreparingApp}
              groundingSources={groundingSources}
            />
          )}

          {activeTab === 'resumes' && (
            <ResumeStudioView
              jobs={jobs}
              resumes={resumes}
              activeJobId={selectedJobId}
              onSelectJob={(id) => setSelectedJobId(id)}
              onGenerateResume={handleGenerateResume}
              onSaveLatexEdits={handleSaveLatexEdits}
              isGenerating={isGeneratingResume}
            />
          )}

          {activeTab === 'tracker' && (
            <ApplicationTrackerView
              profile={profile}
              jobs={jobs}
              resumes={resumes}
              applications={applications}
              accessToken={accessToken}
              onRefreshGoogleToken={handleRefreshGoogleToken}
              onSaveSheetLink={async (sheetId, sheetUrl, sheetTitle) => {
                await updateCandidateProfile(user.uid, { sheetId, sheetUrl, sheetTitle });
                setProfile((p) => (p ? { ...p, sheetId, sheetUrl, sheetTitle } : p));
                showToast('Updated Google Sheet link.');
              }}
              onUpdateApplication={handleUpdateApplication}
              onMarkAppsSynced={handleMarkAppsSynced}
              onToast={showToast}
            />
          )}

          {activeTab === 'digest' && (
            <DigestAndAlertsView
              profile={profile}
              jobs={jobs}
              applications={applications}
              notifications={notifications}
              onGenerateDigest={handleGenerateDigest}
              onMarkRead={async (notifId) => {
                await markNotificationRead(user.uid, notifId);
                setNotifications((prev) =>
                  prev.map((n) => (n.id === notifId ? { ...n, read: true } : n))
                );
              }}
              isGeneratingDigest={isGeneratingDigest}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileSettingsView
              profile={profile}
              skills={skills}
              experiences={experiences}
              onSaveProfile={async (patch) => {
                await updateCandidateProfile(user.uid, patch);
                setProfile((p) => (p ? { ...p, ...patch } : p));
                showToast('Saved verified candidate profile.');
              }}
              onAddSkill={async (sk) => {
                const created = await addCandidateSkill(user.uid, sk);
                setSkills((prev) => [created, ...prev]);
                showToast(`Added verified skill: ${created.name}`);
              }}
              onToggleSkillVerified={async (id, verified) => {
                await toggleSkillVerified(user.uid, id, verified);
                setSkills((prev) => prev.map((s) => (s.id === id ? { ...s, verified } : s)));
              }}
              onDeleteSkill={async (id) => {
                await deleteCandidateSkill(user.uid, id);
                setSkills((prev) => prev.filter((s) => s.id !== id));
              }}
              onAddExperience={async (exp) => {
                const created = await addCandidateExperience(user.uid, exp);
                setExperiences((prev) => [created, ...prev]);
                showToast(`Added ${created.experienceType}: ${created.title}`);
              }}
              onDeleteExperience={async (id) => {
                await deleteCandidateExperience(user.uid, id);
                setExperiences((prev) => prev.filter((e) => e.id !== id));
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
