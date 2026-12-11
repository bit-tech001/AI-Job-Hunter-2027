import { Check, Copy, Download, FileCode2, FileText, Printer, Save } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { validateAtsResume } from '../lib/domainEngine.ts';
import type {
  DiscoveredJob,
  ResumeVariant,
  TailoredResume,
} from '../types/jobHunter.ts';

interface ResumeStudioViewProps {
  jobs: DiscoveredJob[];
  resumes: TailoredResume[];
  activeJobId: string | null;
  onSelectJob: (jobId: string) => void;
  onGenerateResume: (jobId: string, variant: ResumeVariant) => Promise<TailoredResume | null>;
  onSaveLatexEdits: (
    resumeId: string,
    latexContent: string,
    atsChecks: string[],
    atsScore: number
  ) => Promise<void>;
  isGenerating: boolean;
}

const RESUME_VARIANTS: ResumeVariant[] = [
  'SDE',
  'Full-stack',
  'Frontend',
  'Backend',
  'AI / GenAI',
  'Customer Engineer',
];

export const ResumeStudioView: React.FC<ResumeStudioViewProps> = ({
  jobs,
  resumes,
  activeJobId,
  onSelectJob,
  onGenerateResume,
  onSaveLatexEdits,
  isGenerating,
}) => {
  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === activeJobId) || jobs[0] || null,
    [jobs, activeJobId]
  );

  const [variant, setVariant] = useState<ResumeVariant>('SDE');
  const [viewMode, setViewMode] = useState<'preview' | 'latex'>('preview');
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(null);
  const [editableLatex, setEditableLatex] = useState('');
  const [copied, setCopied] = useState(false);
  const [savingLatex, setSavingLatex] = useState(false);

  const jobResumes = useMemo(() => {
    if (!selectedJob) return resumes;
    return resumes
      .filter((r) => r.jobId === selectedJob.id)
      .sort((a, b) => b.version - a.version);
  }, [resumes, selectedJob]);

  const activeResume = useMemo(() => {
    if (selectedResumeId) {
      const found = resumes.find((r) => r.id === selectedResumeId);
      if (found) return found;
    }
    return jobResumes[0] || resumes[0] || null;
  }, [resumes, jobResumes, selectedResumeId]);

  useEffect(() => {
    if (selectedJob?.recommendedResumeType) {
      const rec = selectedJob.recommendedResumeType as ResumeVariant;
      if (RESUME_VARIANTS.includes(rec)) {
        setVariant(rec);
      }
    }
  }, [selectedJob?.id, selectedJob?.recommendedResumeType]);

  useEffect(() => {
    if (activeResume) {
      setEditableLatex(activeResume.latexContent);
    }
  }, [activeResume?.id, activeResume?.latexContent]);

  const handleGenerate = async () => {
    if (!selectedJob) return;
    const created = await onGenerateResume(selectedJob.id, variant);
    if (created) {
      setSelectedResumeId(created.id);
    }
  };

  const handleCopyLatex = async () => {
    await navigator.clipboard.writeText(editableLatex);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadTex = () => {
    if (!activeResume) return;
    const blob = new Blob([editableLatex], { type: 'application/x-tex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeCompany = activeResume.company.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.download = `resume-${safeCompany}-v${activeResume.version}.tex`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveLatex = async () => {
    if (!activeResume) return;
    setSavingLatex(true);
    try {
      const reqSkills = selectedJob?.requiredSkills || [];
      const validation = validateAtsResume(
        editableLatex,
        activeResume.structuredContent,
        reqSkills
      );
      await onSaveLatexEdits(
        activeResume.id,
        editableLatex,
        validation.atsChecks,
        validation.atsScore
      );
    } finally {
      setSavingLatex(false);
    }
  };

  const handlePrintPdf = () => {
    setViewMode('preview');
    setTimeout(() => {
      window.print();
    }, 100);
  };

  return (
    <div className="space-y-6">
      {/* Studio Controls */}
      <section className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex-1 min-w-[240px]">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Target Job Opportunity
            </label>
            <select
              value={selectedJob?.id || ''}
              onChange={(e) => {
                onSelectJob(e.target.value);
                setSelectedResumeId(null);
              }}
              disabled={jobs.length === 0}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {jobs.length === 0 ? (
                <option value="">Discover or add a job first</option>
              ) : (
                jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.company} — {j.role} ({j.matchScore}/100 · {j.eligibilityStatus})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={!selectedJob || isGenerating}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              {isGenerating ? 'Tailoring Resume...' : 'Generate Tailored Resume'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {RESUME_VARIANTS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVariant(v)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  variant === v
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            Master profile remains read-only source of truth; every version is preserved.
          </p>
        </div>
      </section>

      {!activeResume ? (
        <section className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-900">No tailored resume generated yet</p>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            Select a discovered job and resume variant above to compile a single-column ATS resume with editable LaTeX source for Overleaf and instant print-ready PDF export.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Version History & ATS Validation */}
          <aside className="no-print xl:col-span-4 space-y-6">
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">ATS Validation Audit</h2>
                <span className="text-sm font-semibold font-mono tabular-nums text-emerald-700">
                  {activeResume.atsScore}/100
                </span>
              </div>
              <ul className="space-y-2 text-xs text-slate-600">
                {activeResume.atsChecks.map((check, i) => (
                  <li key={i} className="leading-relaxed">
                    {check}
                  </li>
                ))}
              </ul>
            </section>

            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">
                  Version History ({jobResumes.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-200 max-h-[340px] overflow-y-auto">
                {jobResumes.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => setSelectedResumeId(res.id)}
                    className={`w-full text-left px-5 py-3 transition-colors flex items-center justify-between ${
                      res.id === activeResume.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        v{res.version} · {res.resumeType}
                      </p>
                      <p className="text-xs text-slate-500 truncate max-w-[200px]">
                        {res.company} — {res.role}
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-700">
                      ATS {res.atsScore}%
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </aside>

          {/* Right Panel: ATS PDF Preview & LaTeX Source */}
          <section className="xl:col-span-8 space-y-4">
            <div className="no-print bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    viewMode === 'preview'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  ATS PDF Preview
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('latex')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    viewMode === 'latex'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  LaTeX Source (.tex)
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Export PDF
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTex}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .tex
                </button>
                <button
                  type="button"
                  onClick={handleCopyLatex}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy LaTeX'}
                </button>
              </div>
            </div>

            {viewMode === 'preview' ? (
              <div className="ats-print-sheet bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-slate-900 shadow-sm max-w-[820px] mx-auto">
                {/* Single-Column ATS Header */}
                <header className="text-center pb-3 border-b border-slate-900">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    {activeResume.structuredContent.fullName}
                  </h1>
                  <p className="mt-1 text-xs text-slate-700">
                    {activeResume.structuredContent.contactLine}
                  </p>
                </header>

                {activeResume.structuredContent.summary && (
                  <section className="mt-4">
                    <h2 className="text-xs font-bold tracking-wider uppercase border-b border-slate-300 pb-0.5 text-slate-900">
                      Summary
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-800">
                      {activeResume.structuredContent.summary}
                    </p>
                  </section>
                )}

                {activeResume.structuredContent.education.length > 0 && (
                  <section className="mt-4">
                    <h2 className="text-xs font-bold tracking-wider uppercase border-b border-slate-300 pb-0.5 text-slate-900">
                      Education
                    </h2>
                    <div className="mt-1.5 space-y-1.5">
                      {activeResume.structuredContent.education.map((edu, i) => (
                        <div key={i} className="text-xs">
                          <div className="flex justify-between font-semibold text-slate-900">
                            <span>{edu.institution}</span>
                            <span>{edu.dateRange}</span>
                          </div>
                          <div className="flex justify-between text-slate-700">
                            <span>{edu.degreeLine}</span>
                            <span>{edu.details}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {activeResume.structuredContent.skills.length > 0 && (
                  <section className="mt-4">
                    <h2 className="text-xs font-bold tracking-wider uppercase border-b border-slate-300 pb-0.5 text-slate-900">
                      Technical Skills
                    </h2>
                    <ul className="mt-1.5 space-y-1 text-xs text-slate-800">
                      {activeResume.structuredContent.skills.map((sk, i) => (
                        <li key={i}>
                          <span className="font-semibold text-slate-900">{sk.label}:</span> {sk.items}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {activeResume.structuredContent.experience.length > 0 && (
                  <section className="mt-4">
                    <h2 className="text-xs font-bold tracking-wider uppercase border-b border-slate-300 pb-0.5 text-slate-900">
                      Experience
                    </h2>
                    <div className="mt-2 space-y-3">
                      {activeResume.structuredContent.experience.map((exp, i) => (
                        <div key={i} className="text-xs">
                          <div className="flex justify-between font-semibold text-slate-900">
                            <span>
                              {exp.title} — {exp.subtitle}
                            </span>
                            <span>{exp.dateRange}</span>
                          </div>
                          <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-800 leading-relaxed">
                            {exp.bullets.map((b, j) => (
                              <li key={j}>{b}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {activeResume.structuredContent.projects.length > 0 && (
                  <section className="mt-4">
                    <h2 className="text-xs font-bold tracking-wider uppercase border-b border-slate-300 pb-0.5 text-slate-900">
                      Projects
                    </h2>
                    <div className="mt-2 space-y-3">
                      {activeResume.structuredContent.projects.map((proj, i) => (
                        <div key={i} className="text-xs">
                          <div className="flex justify-between font-semibold text-slate-900">
                            <span>
                              {proj.title} — <span className="font-normal italic">{proj.subtitle}</span>
                            </span>
                            <span>{proj.dateRange}</span>
                          </div>
                          <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-800 leading-relaxed">
                            {proj.bullets.map((b, j) => (
                              <li key={j}>{b}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {activeResume.structuredContent.certifications.length > 0 && (
                  <section className="mt-4">
                    <h2 className="text-xs font-bold tracking-wider uppercase border-b border-slate-300 pb-0.5 text-slate-900">
                      Certifications
                    </h2>
                    <ul className="mt-1.5 list-disc pl-4 space-y-0.5 text-xs text-slate-800">
                      {activeResume.structuredContent.certifications.map((cert, i) => (
                        <li key={i}>{cert}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            ) : (
              <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-slate-600">
                    Overleaf-compatible LaTeX source (`v{activeResume.version}` · {activeResume.resumeType})
                  </p>
                  <button
                    type="button"
                    disabled={savingLatex}
                    onClick={handleSaveLatex}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingLatex ? 'Saving...' : 'Save & Re-validate ATS'}
                  </button>
                </div>
                <textarea
                  rows={24}
                  value={editableLatex}
                  onChange={(e) => setEditableLatex(e.target.value)}
                  className="w-full p-4 font-mono text-xs bg-slate-50 text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
                />
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
