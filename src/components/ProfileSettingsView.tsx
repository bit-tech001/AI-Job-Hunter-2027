import { Check, Plus, Save, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import type {
  CandidateExperience,
  CandidateProfile,
  CandidateSkill,
  ExperienceType,
  SkillCategory,
  SkillProficiency,
} from '../types/jobHunter.ts';

interface ProfileSettingsViewProps {
  profile: CandidateProfile;
  skills: CandidateSkill[];
  experiences: CandidateExperience[];
  onSaveProfile: (
    patch: Partial<Omit<CandidateProfile, 'ownerId' | 'email' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onAddSkill: (skill: Omit<CandidateSkill, 'id' | 'ownerId'>) => Promise<void>;
  onToggleSkillVerified: (skillId: string, verified: boolean) => Promise<void>;
  onDeleteSkill: (skillId: string) => Promise<void>;
  onAddExperience: (exp: Omit<CandidateExperience, 'id' | 'ownerId'>) => Promise<void>;
  onDeleteExperience: (expId: string) => Promise<void>;
}

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
  profile,
  skills,
  experiences,
  onSaveProfile,
  onAddSkill,
  onToggleSkillVerified,
  onDeleteSkill,
  onAddExperience,
  onDeleteExperience,
}) => {
  const [form, setForm] = useState({
    fullName: profile.fullName,
    phone: profile.phone,
    location: profile.location,
    linkedinUrl: profile.linkedinUrl,
    githubUrl: profile.githubUrl,
    portfolioUrl: profile.portfolioUrl,
    collegeName: profile.collegeName,
    degree: profile.degree,
    specialization: profile.specialization,
    graduationYear: profile.graduationYear,
    cgpa: profile.cgpa,
    preferredRoles: profile.preferredRoles.join(', '),
    preferredLocations: profile.preferredLocations.join(', '),
    freshnessHours: profile.freshnessHours,
    dailyDigestTime: profile.dailyDigestTime,
    masterResumeSummary: profile.masterResumeSummary,
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState<SkillCategory>('framework');
  const [newSkillProficiency, setNewSkillProficiency] = useState<SkillProficiency>('core');

  const [showExpForm, setShowExpForm] = useState(false);
  const [expForm, setExpForm] = useState({
    title: '',
    organization: '',
    role: '',
    experienceType: 'project' as ExperienceType,
    startDate: '',
    endDate: '',
    summary: '',
    highlights: '',
    technologies: '',
  });

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await onSaveProfile({
        fullName: form.fullName,
        phone: form.phone,
        location: form.location,
        linkedinUrl: form.linkedinUrl,
        githubUrl: form.githubUrl,
        portfolioUrl: form.portfolioUrl,
        collegeName: form.collegeName,
        degree: form.degree,
        specialization: form.specialization,
        graduationYear: Number(form.graduationYear) || 2027,
        cgpa: form.cgpa,
        preferredRoles: form.preferredRoles
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        preferredLocations: form.preferredLocations
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        freshnessHours: Number(form.freshnessHours) || 24,
        dailyDigestTime: form.dailyDigestTime,
        masterResumeSummary: form.masterResumeSummary,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddSkillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSkillName.trim()) return;
    await onAddSkill({
      name: newSkillName.trim(),
      category: newSkillCategory,
      proficiency: newSkillProficiency,
      verified: true,
    });
    setNewSkillName('');
  };

  const handleAddExperienceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expForm.title.trim() || !expForm.summary.trim()) return;
    await onAddExperience({
      title: expForm.title.trim(),
      organization: expForm.organization.trim() || 'Personal / Academic',
      role: expForm.role.trim() || 'Developer',
      experienceType: expForm.experienceType,
      startDate: expForm.startDate.trim() || '2026',
      endDate: expForm.endDate.trim() || 'Present',
      summary: expForm.summary.trim(),
      highlights: expForm.highlights
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      technologies: expForm.technologies
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      verified: true,
    });
    setExpForm({
      title: '',
      organization: '',
      role: '',
      experienceType: 'project',
      startDate: '',
      endDate: '',
      summary: '',
      highlights: '',
      technologies: '',
    });
    setShowExpForm(false);
  };

  return (
    <div className="space-y-8">
      {/* Master Candidate Profile & Preferences */}
      <form
        onSubmit={handleProfileSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Verified Candidate Profile & Preferences
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Treated as the single source of truth for eligibility checks and AI resume generation.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            {savingProfile ? 'Saving Profile...' : 'Save Profile'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Email (Google Account)</label>
            <input
              type="email"
              value={profile.email}
              disabled
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-slate-50 text-slate-500"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Current Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">College / University</label>
            <input
              type="text"
              value={form.collegeName}
              onChange={(e) => setForm({ ...form, collegeName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Degree</label>
              <input
                type="text"
                value={form.degree}
                onChange={(e) => setForm({ ...form, degree: e.target.value })}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Batch</label>
              <input
                type="number"
                value={form.graduationYear}
                onChange={(e) => setForm({ ...form, graduationYear: Number(e.target.value) })}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">CGPA</label>
              <input
                type="text"
                value={form.cgpa}
                onChange={(e) => setForm({ ...form, cgpa: e.target.value })}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Specialization</label>
            <input
              type="text"
              value={form.specialization}
              onChange={(e) => setForm({ ...form, specialization: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">LinkedIn URL</label>
            <input
              type="url"
              value={form.linkedinUrl}
              onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">GitHub URL</label>
            <input
              type="url"
              value={form.githubUrl}
              onChange={(e) => setForm({ ...form, githubUrl: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Preferred Roles (comma separated)</label>
            <input
              type="text"
              value={form.preferredRoles}
              onChange={(e) => setForm({ ...form, preferredRoles: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Preferred Locations</label>
            <input
              type="text"
              value={form.preferredLocations}
              onChange={(e) => setForm({ ...form, preferredLocations: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Freshness (hrs)</label>
              <input
                type="number"
                value={form.freshnessHours}
                onChange={(e) => setForm({ ...form, freshnessHours: Number(e.target.value) })}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Daily Digest</label>
              <input
                type="text"
                value={form.dailyDigestTime}
                onChange={(e) => setForm({ ...form, dailyDigestTime: e.target.value })}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm font-mono"
              />
            </div>
          </div>
        </div>

        <div className="text-xs">
          <label className="block font-medium text-slate-700 mb-1">
            Master Resume Summary
          </label>
          <textarea
            rows={3}
            value={form.masterResumeSummary}
            onChange={(e) => setForm({ ...form, masterResumeSummary: e.target.value })}
            className="w-full p-3 border border-slate-200 rounded-lg text-sm leading-relaxed"
          />
        </div>
      </form>

      {/* Verified Technical Skills */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Verified Technical Skills ({skills.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Only verified skills are eligible for inclusion in tailored resumes and matching calculations.
          </p>
        </div>

        <form onSubmit={handleAddSkillSubmit} className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={newSkillName}
            onChange={(e) => setNewSkillName(e.target.value)}
            placeholder="Add skill (e.g. Docker, LangChain, Redis)"
            className="flex-1 min-w-[200px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <select
            value={newSkillCategory}
            onChange={(e) => setNewSkillCategory(e.target.value as SkillCategory)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="language">Language</option>
            <option value="framework">Framework</option>
            <option value="database">Database</option>
            <option value="ai_ml">AI / LLM</option>
            <option value="tool">Tool / Cloud</option>
          </select>
          <select
            value={newSkillProficiency}
            onChange={(e) => setNewSkillProficiency(e.target.value as SkillProficiency)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="core">Core</option>
            <option value="intermediate">Intermediate</option>
            <option value="familiar">Familiar</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Skill
          </button>
        </form>

        <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
          {skills.map((sk) => (
            <div key={sk.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-semibold text-slate-900">{sk.name}</span>
                <span className="text-slate-500">
                  {sk.category} · {sk.proficiency}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleSkillVerified(sk.id, !sk.verified)}
                  className={`inline-flex items-center gap-1 font-medium ${
                    sk.verified ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  {sk.verified ? 'Verified' : 'Unverified'}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSkill(sk.id)}
                  aria-label={`Remove ${sk.name}`}
                  className="text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Verified Experiences, Freelance, Projects & Certifications */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Verified Experience, Freelance & Projects ({experiences.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Source repository for role-specific resume bullet tailoring.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowExpForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Entry
          </button>
        </div>

        {showExpForm && (
          <form
            onSubmit={handleAddExperienceSubmit}
            className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={expForm.title}
                onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
                placeholder="Title (e.g. AI Resume Matcher)"
                className="px-3 py-2 bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                value={expForm.organization}
                onChange={(e) => setExpForm({ ...expForm, organization: e.target.value })}
                placeholder="Organization / Client"
                className="px-3 py-2 bg-white border border-slate-200 rounded-lg"
              />
              <select
                value={expForm.experienceType}
                onChange={(e) =>
                  setExpForm({ ...expForm, experienceType: e.target.value as ExperienceType })
                }
                className="px-3 py-2 bg-white border border-slate-200 rounded-lg"
              >
                <option value="project">Project</option>
                <option value="internship">Internship</option>
                <option value="freelance">Freelance</option>
                <option value="certification">Certification</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={expForm.role}
                onChange={(e) => setExpForm({ ...expForm, role: e.target.value })}
                placeholder="Role (e.g. Backend Developer)"
                className="px-3 py-2 bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                value={expForm.startDate}
                onChange={(e) => setExpForm({ ...expForm, startDate: e.target.value })}
                placeholder="Start (e.g. Aug 2026)"
                className="px-3 py-2 bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                value={expForm.endDate}
                onChange={(e) => setExpForm({ ...expForm, endDate: e.target.value })}
                placeholder="End (e.g. Nov 2026)"
                className="px-3 py-2 bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <input
              type="text"
              value={expForm.technologies}
              onChange={(e) => setExpForm({ ...expForm, technologies: e.target.value })}
              placeholder="Technologies (comma separated, e.g. React.js, Node.js, PostgreSQL)"
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
            />
            <textarea
              rows={2}
              required
              value={expForm.summary}
              onChange={(e) => setExpForm({ ...expForm, summary: e.target.value })}
              placeholder="Concise summary of what you built or delivered..."
              className="w-full p-2.5 bg-white border border-slate-200 rounded-lg"
            />
            <textarea
              rows={2}
              value={expForm.highlights}
              onChange={(e) => setExpForm({ ...expForm, highlights: e.target.value })}
              placeholder="Key verified bullets (one per line)..."
              className="w-full p-2.5 bg-white border border-slate-200 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowExpForm(false)}
                className="px-3 py-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                Save Entry
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
          {experiences.map((exp) => (
            <div key={exp.id} className="p-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs text-slate-500">
                  {exp.experienceType} · {exp.organization} · {exp.startDate} – {exp.endDate}
                </p>
                <h3 className="text-sm font-semibold text-slate-900">{exp.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{exp.summary}</p>
                {exp.technologies.length > 0 && (
                  <p className="text-xs text-slate-500 pt-1">
                    Stack: {exp.technologies.join(' · ')}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDeleteExperience(exp.id)}
                aria-label={`Delete ${exp.title}`}
                className="text-slate-400 hover:text-rose-600 p-1"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
