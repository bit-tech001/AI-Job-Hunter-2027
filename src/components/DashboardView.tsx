import { ArrowUpRight, CheckCircle2, Clock, FileText, Search, ShieldCheck } from 'lucide-react';
import React from 'react';
import type {
  CandidateProfile,
  DigestNotification,
  DiscoveredJob,
  JobApplication,
  TailoredResume,
} from '../types/jobHunter.ts';

interface DashboardViewProps {
  profile: CandidateProfile;
  jobs: DiscoveredJob[];
  resumes: TailoredResume[];
  applications: JobApplication[];
  notifications: DigestNotification[];
  onNavigate: (tab: 'explorer' | 'resumes' | 'tracker' | 'digest' | 'profile') => void;
  onSelectJob: (jobId: string) => void;
  onRunDiscovery: () => void;
  isDiscovering: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  jobs,
  resumes,
  applications,
  notifications,
  onNavigate,
  onSelectJob,
  onRunDiscovery,
  isDiscovering,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const newToday = jobs.filter((j) => (j.discoveredAt || '').startsWith(todayIso)).length;
  const eligibleCount = jobs.filter((j) => j.eligibilityStatus === 'eligible').length;
  const highMatchCount = jobs.filter((j) => j.matchBand === 'High').length;
  const appliedCount = applications.filter((a) =>
    ['Applied', 'Assessment', 'Interview', 'Offer'].includes(a.applicationStatus)
  ).length;
  const interviewCount = applications.filter((a) => a.applicationStatus === 'Interview').length;
  const pendingCount = applications.filter((a) => a.approvalStatus === 'pending_review').length;

  const kpis = [
    { label: 'Total Discovered', value: jobs.length, note: 'Deduplicated roles' },
    { label: 'New Today', value: newToday, note: 'Last 24h intake' },
    { label: '2027 Eligible', value: eligibleCount, note: 'Verified batch fit' },
    { label: 'High Match (80+)', value: highMatchCount, note: 'Priority shortlist' },
    { label: 'Applied', value: appliedCount, note: 'Approved submissions' },
    { label: 'Interviews', value: interviewCount, note: 'Active loops' },
    { label: 'Pending Review', value: pendingCount, note: 'Awaiting your sign-off' },
  ];

  const topJobs = [...jobs]
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 6);

  const pendingApps = applications
    .filter((a) => a.approvalStatus === 'pending_review')
    .slice(0, 4);

  const latestDigest = notifications[0];

  return (
    <div className="space-y-8">
      {/* Header Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-medium text-slate-500">
            {profile.degree} {profile.specialization} · Class of {profile.graduationYear} · {profile.location}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            Welcome back, {profile.fullName.split(' ')[0]}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Your workspace screens fresh engineering roles against your verified {profile.graduationYear} profile, builds single-column ATS LaTeX resumes, and syncs approved applications to Google Sheets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onRunDiscovery}
            disabled={isDiscovering}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-4 h-4" />
            {isDiscovering ? 'Discovering Jobs...' : 'Discover Fresh Jobs'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('resumes')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4" />
            Resume Studio ({resumes.length})
          </button>
        </div>
      </section>

      {/* 7-Metric KPI Strip */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          {kpis.map((item) => (
            <div key={item.label} className="p-4">
              <p className="text-xs font-medium text-slate-500 truncate">{item.label}</p>
              <p className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                {item.value}
              </p>
              <p className="mt-1 text-xs text-slate-400 truncate">{item.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Main Split: Top Opportunities + Approval Queue / Digest */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Top Matched Opportunities */}
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Priority Opportunities</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ranked by weighted 6-factor score; eligibility remains independently verified.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('explorer')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
            >
              Open Explorer
            </button>
          </div>

          {topJobs.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-900">No jobs discovered yet</p>
              <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                Run AI Job Discovery to search live career boards for 2027-eligible SDE, Full-stack, and AI roles, or paste a job posting URL in the Explorer.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('explorer')}
                className="mt-4 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
              >
                Go to Jobs Explorer
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {topJobs.map((job) => (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => {
                    onSelectJob(job.id);
                    onNavigate('explorer');
                  }}
                  className="w-full text-left px-6 py-4 hover:bg-slate-50 transition-colors flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">{job.company}</span>
                      <span aria-hidden="true">·</span>
                      <span>{job.location}</span>
                      <span aria-hidden="true">·</span>
                      <span>{job.jobType}</span>
                      <span aria-hidden="true">·</span>
                      <span>{job.source}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900 truncate">{job.role}</p>
                    <p className="mt-1 text-xs text-slate-500 truncate">
                      {job.matchingSkills.slice(0, 4).join(', ') || 'Pending skill review'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                      {job.matchScore}/100
                    </p>
                    <p
                      className={`mt-1 text-xs font-medium ${
                        job.eligibilityStatus === 'eligible'
                          ? 'text-emerald-700'
                          : job.eligibilityStatus === 'unverified'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {job.eligibilityStatus === 'eligible'
                        ? '2027 Eligible'
                        : job.eligibilityStatus === 'unverified'
                          ? 'Unverified Batch'
                          : 'Ineligible'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Right Column: Approval Queue & Digest */}
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-slate-600" />
                <h2 className="text-sm font-semibold text-slate-900">Approval Queue</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tracker')}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
              >
                Review All
              </button>
            </div>
            {pendingApps.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 leading-relaxed">
                No applications are waiting for approval. Prepare an application from any eligible job to review its cover letter and resume before submitting.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {pendingApps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => onNavigate('tracker')}
                    className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{app.role}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {app.company} · {app.applicationStatus}
                      </p>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-600" />
                <h2 className="text-sm font-semibold text-slate-900">Daily Digest</h2>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {profile.dailyDigestTime}
              </span>
            </div>
            {latestDigest ? (
              <>
                <p className="text-xs font-medium text-slate-800">{latestDigest.title}</p>
                <p className="text-xs text-slate-600 leading-relaxed">{latestDigest.summary}</p>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                No digest generated yet. Open Daily Digest to generate today’s summary.
              </p>
            )}
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                {profile.sheetId ? 'Google Sheet linked' : 'Google Sheet not linked'}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('digest')}
                className="font-medium text-blue-600 hover:text-blue-700"
              >
                Open Digest
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
