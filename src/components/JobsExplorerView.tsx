import {
  BookOpen,
  ExternalLink,
  FileText,
  Filter,
  Link2,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type {
  AnalyzedJobInput,
  CandidateProfile,
  DiscoveredJob,
  EligibilityStatus,
  JobType,
  MatchBand,
  WorkMode,
} from '../types/jobHunter.ts';

interface JobsExplorerViewProps {
  profile: CandidateProfile;
  jobs: DiscoveredJob[];
  selectedJobId: string | null;
  onSelectJob: (jobId: string | null) => void;
  onDiscoverJobs: (roles: string[], location: string) => Promise<void>;
  onAnalyzeJob: (jobUrl: string, rawText: string) => Promise<void>;
  onAddManualJob: (job: AnalyzedJobInput) => Promise<void>;
  onDeleteJob: (jobId: string) => Promise<void>;
  onOpenResumeStudio: (jobId: string) => void;
  onPrepareApplication: (jobId: string) => Promise<void>;
  isDiscovering: boolean;
  isAnalyzing: boolean;
  isPreparingApp: boolean;
  groundingSources: { title: string; uri: string }[];
}

export const JobsExplorerView: React.FC<JobsExplorerViewProps> = ({
  profile,
  jobs,
  selectedJobId,
  onSelectJob,
  onDiscoverJobs,
  onAnalyzeJob,
  onAddManualJob,
  onDeleteJob,
  onOpenResumeStudio,
  onPrepareApplication,
  isDiscovering,
  isAnalyzing,
  isPreparingApp,
  groundingSources,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [eligibilityFilter, setEligibilityFilter] = useState<'all' | EligibilityStatus>('all');
  const [matchFilter, setMatchFilter] = useState<'all' | MatchBand>('all');
  const [jobTypeFilter, setJobTypeFilter] = useState<'all' | 'Internship' | 'Full-time' | 'Intern + PPO'>('all');
  const [sortBy, setSortBy] = useState<'score' | 'recent'>('score');

  const [discoveryRolesInput, setDiscoveryRolesInput] = useState(
    profile.preferredRoles.join(', ') || 'SDE, Full-stack Developer, AI Engineer'
  );
  const [discoveryLocation, setDiscoveryLocation] = useState('India / Remote');

  const [showIntakePanel, setShowIntakePanel] = useState(false);
  const [intakeMode, setIntakeMode] = useState<'ai' | 'manual'>('ai');
  const [intakeUrl, setIntakeUrl] = useState('');
  const [intakeText, setIntakeText] = useState('');

  const [manualCompany, setManualCompany] = useState('');
  const [manualRole, setManualRole] = useState('');
  const [manualLocation, setManualLocation] = useState('Bengaluru / Remote');
  const [manualWorkMode, setManualWorkMode] = useState<WorkMode>('Hybrid');
  const [manualJobType, setManualJobType] = useState<JobType>('Internship');
  const [manualSource, setManualSource] = useState('Company Careers');
  const [manualUrl, setManualUrl] = useState('');
  const [manualBatch, setManualBatch] = useState(String(profile.graduationYear || 2027));
  const [manualExperience, setManualExperience] = useState('0-1 years');
  const [manualSalary, setManualSalary] = useState('Not disclosed');
  const [manualSkills, setManualSkills] = useState('React.js, Node.js, PostgreSQL, JavaScript');
  const [manualDescription, setManualDescription] = useState('');
  const [isSavingManual, setIsSavingManual] = useState(false);

  const [prepLoading, setPrepLoading] = useState(false);
  const [prepError, setPrepError] = useState('');
  const [interviewPrep, setInterviewPrep] = useState<{
    jobId: string;
    focusAreas: string[];
    dsaTopics: string[];
    skillGapPlan: { skill: string; resource: string; action: string }[];
  } | null>(null);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...jobs]
      .filter((job) => {
        if (eligibilityFilter !== 'all' && job.eligibilityStatus !== eligibilityFilter) return false;
        if (matchFilter !== 'all' && job.matchBand !== matchFilter) return false;
        if (jobTypeFilter !== 'all' && job.jobType !== jobTypeFilter) return false;
        if (q) {
          const hay = `${job.company} ${job.role} ${job.location} ${job.requiredSkills.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'score') return b.matchScore - a.matchScore;
        return (b.discoveredAt || '').localeCompare(a.discoveredAt || '');
      });
  }, [jobs, searchQuery, eligibilityFilter, matchFilter, jobTypeFilter, sortBy]);

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) || null,
    [jobs, selectedJobId]
  );

  const handleDiscoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const roles = discoveryRolesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await onDiscoverJobs(roles, discoveryLocation.trim() || 'India');
  };

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intakeUrl.trim() && !intakeText.trim()) return;
    await onAnalyzeJob(intakeUrl.trim(), intakeText.trim());
    setIntakeUrl('');
    setIntakeText('');
    setShowIntakePanel(false);
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCompany.trim() || !manualRole.trim()) return;
    setIsSavingManual(true);
    try {
      const reqSkills = manualSkills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const desc =
        manualDescription.trim() ||
        `${manualRole.trim()} role at ${manualCompany.trim()} (${manualLocation.trim()}). Skills: ${reqSkills.join(', ')}. Batch: ${manualBatch.trim()}.`;

      const analyzed: AnalyzedJobInput = {
        company: manualCompany.trim(),
        role: manualRole.trim(),
        roleCategory: manualRole.trim(),
        location: manualLocation.trim() || 'India',
        workMode: manualWorkMode,
        jobType: manualJobType,
        source: manualSource.trim() || 'Manual Entry',
        jobUrl: manualUrl.trim(),
        description: desc,
        postedAt: new Date().toISOString().slice(0, 10),
        postedDateVerified: false,
        graduationBatch: manualBatch.trim() || 'Not explicitly specified',
        experienceRequired: manualExperience.trim() || '0-1 years',
        salaryOrStipend: manualSalary.trim() || 'Not disclosed',
        deadline: 'Rolling',
        requiredSkills: reqSkills,
        preferredSkills: [],
        responsibilities: desc
          .split(/\n+/)
          .map((l) => l.replace(/^[-•*]\s*/, '').trim())
          .filter((l) => l.length > 10)
          .slice(0, 6),
        learningTips: [],
      };

      await onAddManualJob(analyzed);
      setManualCompany('');
      setManualRole('');
      setManualUrl('');
      setManualDescription('');
      setShowIntakePanel(false);
    } finally {
      setIsSavingManual(false);
    }
  };

  const handleLoadInterviewPrep = async (job: DiscoveredJob) => {
    setPrepLoading(true);
    setPrepError('');
    try {
      const res = await fetch('/api/ai/interview-prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ job }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate interview prep');
      setInterviewPrep({
        jobId: job.id,
        focusAreas: data.focusAreas || [],
        dsaTopics: data.dsaTopics || [],
        skillGapPlan: data.skillGapPlan || [],
      });
    } catch (err) {
      setPrepError(err instanceof Error ? err.message : 'Unable to generate interview prep.');
    } finally {
      setPrepLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Discovery & Intake Controls */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <form onSubmit={handleDiscoverySubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Target Roles for Discovery
            </label>
            <input
              type="text"
              value={discoveryRolesInput}
              onChange={(e) => setDiscoveryRolesInput(e.target.value)}
              placeholder="SDE, Full-stack Developer, AI Engineer"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Location / Region
            </label>
            <input
              type="text"
              value={discoveryLocation}
              onChange={(e) => setDiscoveryLocation(e.target.value)}
              placeholder="India / Remote"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div className="lg:col-span-4 flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={isDiscovering}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4" />
              {isDiscovering ? 'Searching Career Boards...' : 'Discover Fresh Jobs'}
            </button>
            <button
              type="button"
              onClick={() => setShowIntakePanel((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add URL or Job
            </button>
          </div>
        </form>

        {groundingSources.length > 0 && (
          <div className="pt-3 border-t border-slate-200 text-xs text-slate-500 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-medium text-slate-700">Sources checked:</span>
            {groundingSources.slice(0, 6).map((src, idx) => (
              <a
                key={`${src.uri}-${idx}`}
                href={src.uri}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-blue-600 hover:underline truncate max-w-[220px]"
              >
                <Link2 className="w-3 h-3 shrink-0" />
                {src.title}
              </a>
            ))}
          </div>
        )}

        {showIntakePanel && (
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Add & Score Job Opportunity
                </h3>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setIntakeMode('ai')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      intakeMode === 'ai'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    AI Extract (URL / JD)
                  </button>
                  <button
                    type="button"
                    onClick={() => setIntakeMode('manual')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      intakeMode === 'manual'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Manual Entry (No AI Quota)
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIntakePanel(false)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>

            {intakeMode === 'ai' ? (
              <form onSubmit={handleAnalyzeSubmit} className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Job URL (Greenhouse, Lever, Wellfound, Careers)
                    </label>
                    <input
                      type="url"
                      value={intakeUrl}
                      onChange={(e) => setIntakeUrl(e.target.value)}
                      placeholder="https://boards.greenhouse.io/company/jobs/12345"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div className="flex items-end">
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Paste a public job URL or paste the full job description below. Eligibility for {profile.graduationYear} and your 6-factor score are computed deterministically.
                    </p>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Job Description Text (optional if URL is accessible)
                  </label>
                  <textarea
                    rows={4}
                    value={intakeText}
                    onChange={(e) => setIntakeText(e.target.value)}
                    placeholder="Paste the complete job description, requirements, batch eligibility, and location..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    disabled={isAnalyzing || (!intakeUrl.trim() && !intakeText.trim())}
                    className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors"
                  >
                    {isAnalyzing ? 'Analyzing Job...' : 'Extract, Score & Save'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleManualSubmit} className="space-y-3">
                <p className="text-xs text-slate-500">
                  Log any opportunity directly without calling Gemini AI. {profile.graduationYear} batch eligibility and your 6-factor match score are calculated locally.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Company *
                    </label>
                    <input
                      type="text"
                      required
                      value={manualCompany}
                      onChange={(e) => setManualCompany(e.target.value)}
                      placeholder="Razorpay"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Role Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={manualRole}
                      onChange={(e) => setManualRole(e.target.value)}
                      placeholder="Software Engineer Intern"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Location
                    </label>
                    <input
                      type="text"
                      value={manualLocation}
                      onChange={(e) => setManualLocation(e.target.value)}
                      placeholder="Bengaluru / Remote"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Job Type
                    </label>
                    <select
                      value={manualJobType}
                      onChange={(e) => setManualJobType(e.target.value as JobType)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="Internship">Internship</option>
                      <option value="Full-time">Full-time</option>
                      <option value="Intern + PPO">Intern + PPO</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Work Mode
                    </label>
                    <select
                      value={manualWorkMode}
                      onChange={(e) => setManualWorkMode(e.target.value as WorkMode)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="Hybrid">Hybrid</option>
                      <option value="Remote">Remote</option>
                      <option value="Onsite">Onsite</option>
                      <option value="Unspecified">Unspecified</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Graduation Batch
                    </label>
                    <input
                      type="text"
                      value={manualBatch}
                      onChange={(e) => setManualBatch(e.target.value)}
                      placeholder="2027"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Experience Required
                    </label>
                    <input
                      type="text"
                      value={manualExperience}
                      onChange={(e) => setManualExperience(e.target.value)}
                      placeholder="0-1 years"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Source / Compensation
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={manualSource}
                        onChange={(e) => setManualSource(e.target.value)}
                        placeholder="Wellfound"
                        className="w-full px-2.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <input
                        type="text"
                        value={manualSalary}
                        onChange={(e) => setManualSalary(e.target.value)}
                        placeholder="₹45k/mo"
                        className="w-full px-2.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Required Skills (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={manualSkills}
                      onChange={(e) => setManualSkills(e.target.value)}
                      placeholder="React.js, TypeScript, Node.js, PostgreSQL"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Job URL (optional)
                    </label>
                    <input
                      type="url"
                      value={manualUrl}
                      onChange={(e) => setManualUrl(e.target.value)}
                      placeholder="https://boards.greenhouse.io/company/jobs/12345"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Job Description / Notes (optional)
                  </label>
                  <textarea
                    rows={3}
                    value={manualDescription}
                    onChange={(e) => setManualDescription(e.target.value)}
                    placeholder="Key responsibilities, eligibility notes, or hiring process details..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    disabled={isSavingManual || !manualCompany.trim() || !manualRole.trim()}
                    className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors"
                  >
                    {isSavingManual ? 'Scoring & Saving...' : 'Score & Save Job'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </section>

      {/* Filter & Search Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by company, role, skill..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'eligible', 'unverified', 'ineligible'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setEligibilityFilter(status)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  eligibilityFilter === status
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status === 'all'
                  ? 'All Batch'
                  : status === 'eligible'
                    ? '2027 Eligible'
                    : status === 'unverified'
                      ? 'Unverified'
                      : 'Ineligible'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={jobTypeFilter}
            onChange={(e) => setJobTypeFilter(e.target.value as typeof jobTypeFilter)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="all">All Types</option>
            <option value="Internship">Internship</option>
            <option value="Intern + PPO">Intern + PPO</option>
            <option value="Full-time">Full-time</option>
          </select>

          <select
            value={matchFilter}
            onChange={(e) => setMatchFilter(e.target.value as typeof matchFilter)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="all">All Scores</option>
            <option value="High">High (80+)</option>
            <option value="Medium">Medium (65–79)</option>
            <option value="Low">Low (&lt;65)</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="score">Sort: Match Score</option>
            <option value="recent">Sort: Discovery Date</option>
          </select>
        </div>
      </section>

      {/* Main Split: Jobs Table + Selected Job Detail */}
      <div className={`grid grid-cols-1 ${selectedJob ? 'xl:grid-cols-12' : ''} gap-6 items-start`}>
        <section className={`${selectedJob ? 'xl:col-span-7' : ''} bg-white border border-slate-200 rounded-xl overflow-hidden`}>
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Discovered Opportunities ({filteredJobs.length})
            </h2>
            <span className="text-xs text-slate-500">
              Deduplicated by canonical URL & role
            </span>
          </div>

          {isDiscovering && filteredJobs.length === 0 ? (
            <div className="divide-y divide-slate-200">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="px-5 py-4 animate-pulse flex items-center justify-between">
                  <div className="space-y-2 w-2/3">
                    <div className="h-3 bg-slate-200 rounded w-1/3" />
                    <div className="h-4 bg-slate-200 rounded w-2/3" />
                  </div>
                  <div className="h-5 bg-slate-200 rounded w-14" />
                </div>
              ))}
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">No matching jobs in view</p>
              <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                Click Discover Fresh Jobs above or add a Job URL / description to analyze and score opportunities.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-2.5 px-4">Company & Role</th>
                    <th className="py-2.5 px-3">Type · Location</th>
                    <th className="py-2.5 px-3">Batch Eligibility</th>
                    <th className="py-2.5 px-4 text-right">Match</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredJobs.map((job) => {
                    const isSelected = job.id === selectedJobId;
                    return (
                      <tr
                        key={job.id}
                        onClick={() => onSelectJob(job.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4 max-w-[280px]">
                          <p className="font-semibold text-slate-900 truncate">{job.role}</p>
                          <p className="text-xs text-slate-500 truncate mt-0.5">
                            {job.company} · {job.source} ·{' '}
                            {job.postedDateVerified ? job.postedAt : `${job.postedAt} (Unverified)`}
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <p className="text-xs font-medium text-slate-700">{job.jobType}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {job.location} · {job.workMode}
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`text-xs font-medium ${
                              job.eligibilityStatus === 'eligible'
                                ? 'text-emerald-700'
                                : job.eligibilityStatus === 'unverified'
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                            }`}
                          >
                            {job.eligibilityStatus === 'eligible'
                              ? 'Eligible (2027)'
                              : job.eligibilityStatus === 'unverified'
                                ? 'Unverified'
                                : 'Ineligible'}
                          </span>
                          <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[150px]">
                            {job.experienceRequired}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap font-mono tabular-nums">
                          <span className="font-semibold text-slate-900">{job.matchScore}</span>
                          <span className="text-xs text-slate-400">/100</span>
                          <p className="text-xs font-sans text-slate-500 mt-0.5">{job.matchBand}</p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Job Detail & Match Breakdown */}
        {selectedJob && (
          <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">
                  {selectedJob.company} · {selectedJob.source} · {selectedJob.jobType}
                </p>
                <h3 className="mt-1 text-lg font-semibold text-slate-900 text-balance">
                  {selectedJob.role}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedJob.location} ({selectedJob.workMode}) · Stipend/CTC: {selectedJob.salaryOrStipend} · Deadline: {selectedJob.deadline}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectJob(null)}
                aria-label="Close details"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenResumeStudio(selectedJob.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Tailor {selectedJob.recommendedResumeType} Resume
              </button>
              <button
                type="button"
                disabled={isPreparingApp}
                onClick={() => onPrepareApplication(selectedJob.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                {isPreparingApp ? 'Drafting Package...' : 'Prepare Application'}
              </button>
              {selectedJob.jobUrl && (
                <a
                  href={selectedJob.jobUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                >
                  Open Listing
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {/* Eligibility Gate */}
            <div className="py-3.5 border-y border-slate-200 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">2027 Eligibility Assessment</span>
                <span
                  className={`font-semibold ${
                    selectedJob.eligibilityStatus === 'eligible'
                      ? 'text-emerald-700'
                      : selectedJob.eligibilityStatus === 'unverified'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                  }`}
                >
                  {selectedJob.eligibilityStatus.toUpperCase()} · Batch: {selectedJob.graduationBatch}
                </span>
              </div>
              <ul className="space-y-1 text-xs text-slate-600">
                {selectedJob.eligibilityReasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>

            {/* 6-Factor Weighted Match Rubric */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-800">
                  6-Factor Weighted Compatibility
                </h4>
                <span className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                  {selectedJob.matchScore} / 100 ({selectedJob.matchBand})
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{selectedJob.matchSummary}</p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {[
                  { label: 'Technical Skills', val: selectedJob.scoreBreakdown.skills, max: 30 },
                  { label: 'Project Relevance', val: selectedJob.scoreBreakdown.projects, max: 25 },
                  { label: 'Experience Fit', val: selectedJob.scoreBreakdown.experience, max: 20 },
                  { label: 'Education Criteria', val: selectedJob.scoreBreakdown.education, max: 10 },
                  { label: 'JD Keywords', val: selectedJob.scoreBreakdown.keywords, max: 10 },
                  { label: 'Location Match', val: selectedJob.scoreBreakdown.location, max: 5 },
                ].map((factor) => (
                  <div key={factor.label} className="space-y-1">
                    <div className="flex justify-between text-slate-600">
                      <span>{factor.label}</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {factor.val}/{factor.max}
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full"
                        style={{ width: `${Math.round((factor.val / factor.max) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Required vs Missing Skills */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 text-xs">
              <div>
                <p className="font-semibold text-slate-800 mb-1">Matched Skills</p>
                <p className="text-emerald-700 leading-relaxed">
                  {selectedJob.matchingSkills.length > 0
                    ? selectedJob.matchingSkills.join(' · ')
                    : 'None matched yet'}
                </p>
              </div>
              <div>
                <p className="font-semibold text-slate-800 mb-1">Missing / Gap Skills</p>
                <p className="text-amber-700 leading-relaxed">
                  {selectedJob.missingSkills.length > 0
                    ? selectedJob.missingSkills.join(' · ')
                    : 'No critical gaps identified'}
                </p>
              </div>
            </div>

            {/* Responsibilities & Description */}
            {selectedJob.responsibilities.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-1.5">
                <p className="text-xs font-semibold text-slate-800">Key Responsibilities</p>
                <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
                  {selectedJob.responsibilities.slice(0, 6).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Interview Prep & Skill Gap Coach */}
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Interview Prep & Skill-Gap Guide
                </span>
                <button
                  type="button"
                  disabled={prepLoading}
                  onClick={() => handleLoadInterviewPrep(selectedJob)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 disabled:opacity-60"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  {prepLoading ? 'Generating...' : 'Generate Prep Plan'}
                </button>
              </div>
              {prepError && <p className="text-xs text-rose-600">{prepError}</p>}
              {interviewPrep && interviewPrep.jobId === selectedJob.id && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-slate-800">Role Focus Areas</p>
                    <p className="text-slate-600 mt-0.5">{interviewPrep.focusAreas.join(' · ')}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800">DSA & Core Topics</p>
                    <p className="text-slate-600 mt-0.5">{interviewPrep.dsaTopics.join(' · ')}</p>
                  </div>
                  {interviewPrep.skillGapPlan.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-800 mb-1">Skill-Gap Action Plan</p>
                      <ul className="space-y-1 text-slate-600">
                        {interviewPrep.skillGapPlan.map((g, i) => (
                          <li key={i}>
                            <span className="font-medium text-slate-800">{g.skill}:</span> {g.action} ({g.resource})
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => onDeleteJob(selectedJob.id)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:text-rose-700"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove Job Record
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
