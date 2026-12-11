import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  buildSyncRows,
  createTrackerSpreadsheet,
  executeSheetSync,
  exportRowsToCsv,
  inspectSheetSyncPlan,
  type SheetSyncPreview,
} from '../lib/googleSheets.ts';
import type {
  ApplicationStage,
  CandidateProfile,
  DiscoveredJob,
  JobApplication,
  TailoredResume,
} from '../types/jobHunter.ts';

interface ApplicationTrackerViewProps {
  profile: CandidateProfile;
  jobs: DiscoveredJob[];
  resumes: TailoredResume[];
  applications: JobApplication[];
  accessToken: string | null;
  onRefreshGoogleToken: () => Promise<string | null>;
  onSaveSheetLink: (sheetId: string, sheetUrl: string, sheetTitle: string) => Promise<void>;
  onUpdateApplication: (app: JobApplication) => Promise<void>;
  onMarkAppsSynced: (appIds: string[], syncedAt: string) => Promise<void>;
  onToast: (msg: string) => void;
}

const ALL_STAGES: ApplicationStage[] = [
  'Discovered',
  'Analyzed',
  'Eligible',
  'Resume Generated',
  'Pending Review',
  'Approved',
  'Applied',
  'Assessment',
  'Interview',
  'Rejected',
  'Offer',
  'Withdrawn',
];

const POST_APPROVAL_STAGES: ApplicationStage[] = [
  'Approved',
  'Applied',
  'Assessment',
  'Interview',
  'Rejected',
  'Offer',
  'Withdrawn',
];

export const ApplicationTrackerView: React.FC<ApplicationTrackerViewProps> = ({
  profile,
  jobs,
  resumes,
  applications,
  accessToken,
  onRefreshGoogleToken,
  onSaveSheetLink,
  onUpdateApplication,
  onMarkAppsSynced,
  onToast,
}) => {
  const [stageFilter, setStageFilter] = useState<'all' | ApplicationStage>('all');
  const [selectedAppId, setSelectedAppId] = useState<string | null>(applications[0]?.id || null);
  const [savingApp, setSavingApp] = useState(false);

  // Google Sheets modal states
  const [syncLoading, setSyncLoading] = useState(false);
  const [sheetError, setSheetError] = useState('');
  const [confirmCreateSheet, setConfirmCreateSheet] = useState(false);
  const [syncPreview, setSyncPreview] = useState<SheetSyncPreview | null>(null);
  const [manualSheetId, setManualSheetId] = useState(profile.sheetId || '');

  const filteredApps = useMemo(() => {
    if (stageFilter === 'all') return applications;
    return applications.filter((a) => a.applicationStatus === stageFilter);
  }, [applications, stageFilter]);

  const selectedApp = useMemo(
    () => applications.find((a) => a.id === selectedAppId) || null,
    [applications, selectedAppId]
  );

  const [draftNotes, setDraftNotes] = useState('');
  const [draftCover, setDraftCover] = useState('');
  const [draftOutreach, setDraftOutreach] = useState('');

  React.useEffect(() => {
    if (selectedApp) {
      setDraftNotes(selectedApp.notes);
      setDraftCover(selectedApp.coverLetter);
      setDraftOutreach(selectedApp.outreachMessage);
    }
  }, [selectedApp?.id]);

  const syncRows = useMemo(
    () => buildSyncRows(jobs, applications, resumes),
    [jobs, applications, resumes]
  );

  const ensureToken = async (): Promise<string | null> => {
    if (accessToken) return accessToken;
    return await onRefreshGoogleToken();
  };

  const handleConfirmCreateSheet = async () => {
    setSyncLoading(true);
    setSheetError('');
    try {
      const token = await ensureToken();
      if (!token) {
        setSheetError('Google Sheets authorization is required to create a spreadsheet.');
        return;
      }
      const title = `AI Job Hunter 2027 — ${profile.fullName}`;
      const created = await createTrackerSpreadsheet(token, title);
      await onSaveSheetLink(created.spreadsheetId, created.spreadsheetUrl, title);
      setManualSheetId(created.spreadsheetId);
      setConfirmCreateSheet(false);
      onToast('Created linked Google Sheet with 16 tracker columns.');
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : 'Failed to create Google Sheet.');
    } finally {
      setSyncLoading(false);
    }
  };

  const handlePrepareSync = async () => {
    setSheetError('');
    if (!profile.sheetId) {
      setConfirmCreateSheet(true);
      return;
    }
    setSyncLoading(true);
    try {
      const token = await ensureToken();
      if (!token) {
        setSheetError('Sign in with Google Sheets access to inspect and sync your sheet.');
        return;
      }
      const preview = await inspectSheetSyncPlan(token, profile.sheetId, syncRows);
      setSyncPreview(preview);
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : 'Unable to inspect Google Sheet.');
    } finally {
      setSyncLoading(false);
    }
  };

  const handleExecuteSync = async () => {
    if (!syncPreview) return;
    setSyncLoading(true);
    setSheetError('');
    try {
      const token = await ensureToken();
      if (!token) {
        setSheetError('Google Sheets authorization expired. Please re-authorize.');
        return;
      }
      const res = await executeSheetSync(token, syncPreview);
      const syncedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
      await onMarkAppsSynced(
        applications.map((a) => a.id),
        syncedAt
      );
      setSyncPreview(null);
      onToast(`Synced Google Sheet: ${res.inserted} added, ${res.updated} updated.`);
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : 'Failed to sync Google Sheet.');
    } finally {
      setSyncLoading(false);
    }
  };

  const handleApproveAndAdvance = async (app: JobApplication, nextStage: ApplicationStage) => {
    setSavingApp(true);
    try {
      const isApplied = nextStage === 'Applied' && !app.appliedAt;
      await onUpdateApplication({
        ...app,
        approvalStatus: 'approved',
        applicationStatus: nextStage,
        appliedAt: isApplied ? new Date().toISOString().slice(0, 10) : app.appliedAt,
        coverLetter: draftCover,
        outreachMessage: draftOutreach,
        notes: draftNotes,
      });
      onToast(`Updated ${app.company} to ${nextStage}.`);
    } finally {
      setSavingApp(false);
    }
  };

  const handleSaveDetails = async (app: JobApplication) => {
    setSavingApp(true);
    try {
      await onUpdateApplication({
        ...app,
        coverLetter: draftCover,
        outreachMessage: draftOutreach,
        notes: draftNotes,
      });
      onToast('Saved application notes and cover letter.');
    } finally {
      setSavingApp(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Google Sheets & Export Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                Google Sheets Synchronization (16-Column Tracker)
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              {profile.sheetId
                ? `Connected to "${profile.sheetTitle || profile.sheetId}". Existing Job IDs update in place without duplicates.`
                : 'Create a dedicated Google Sheet or connect an existing spreadsheet ID to sync discovered jobs and application statuses.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!profile.sheetId && (
              <button
                type="button"
                onClick={() => setConfirmCreateSheet(true)}
                disabled={syncLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Create Google Sheet
              </button>
            )}
            <button
              type="button"
              onClick={handlePrepareSync}
              disabled={syncLoading || jobs.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncLoading ? 'animate-spin' : ''}`} />
              Sync to Google Sheets ({syncRows.length})
            </button>
            {profile.sheetUrl && (
              <a
                href={profile.sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Open Sheet
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={() => exportRowsToCsv(syncRows)}
              disabled={syncRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Link existing spreadsheet ID */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-600 font-medium">Linked Spreadsheet ID:</span>
          <input
            type="text"
            value={manualSheetId}
            onChange={(e) => setManualSheetId(e.target.value)}
            placeholder="Paste Google Sheet ID (e.g. 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms)"
            className="flex-1 min-w-[240px] max-w-md px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg"
          />
          <button
            type="button"
            onClick={() =>
              onSaveSheetLink(
                manualSheetId.trim(),
                manualSheetId.trim()
                  ? `https://docs.google.com/spreadsheets/d/${manualSheetId.trim()}`
                  : '',
                'Linked Tracker Sheet'
              )
            }
            className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            Save Sheet ID
          </button>
        </div>

        {sheetError && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {sheetError}
          </p>
        )}
      </section>

      {/* Stage Filter Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-3 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          <button
            type="button"
            onClick={() => setStageFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              stageFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            All ({applications.length})
          </button>
          {ALL_STAGES.map((stage) => {
            const count = applications.filter((a) => a.applicationStatus === stage).length;
            if (count === 0 && !['Pending Review', 'Approved', 'Applied', 'Interview', 'Offer'].includes(stage)) {
              return null;
            }
            return (
              <button
                key={stage}
                type="button"
                onClick={() => setStageFilter(stage)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  stageFilter === stage
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {stage} ({count})
              </button>
            );
          })}
        </div>
      </section>

      {/* Pipeline Table + Review Drawer */}
      <div className={`grid grid-cols-1 ${selectedApp ? 'xl:grid-cols-12' : ''} gap-6 items-start`}>
        <section className={`${selectedApp ? 'xl:col-span-6' : ''} bg-white border border-slate-200 rounded-xl overflow-hidden`}>
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Application Pipeline ({filteredApps.length})
            </h2>
            <span className="text-xs text-slate-500">
              Human approval required before submission
            </span>
          </div>

          {filteredApps.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">No applications in this stage</p>
              <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                Open any job in the Jobs Explorer and click Prepare Application to draft your cover letter, outreach message, and queue it for approval.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredApps.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => setSelectedAppId(app.id)}
                  className={`w-full text-left px-5 py-4 transition-colors flex items-center justify-between gap-4 ${
                    app.id === selectedAppId ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{app.role}</p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {app.company} · {app.appliedAt ? `Applied ${app.appliedAt}` : 'Not yet submitted'}
                      {app.sheetSyncedAt ? ` · Sheet synced ${app.sheetSyncedAt}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-semibold text-slate-900">{app.applicationStatus}</p>
                    <p
                      className={`text-xs mt-0.5 ${
                        app.approvalStatus === 'approved' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {app.approvalStatus === 'approved' ? 'Approved' : 'Pending Review'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {selectedApp && (
          <section className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs text-slate-500">
                  {selectedApp.company} · Stage: {selectedApp.applicationStatus}
                </p>
                <h3 className="mt-1 text-lg font-semibold text-slate-900">{selectedApp.role}</h3>
              </div>
              <div className="flex items-center gap-2">
                {selectedApp.jobUrl && (
                  <a
                    href={selectedApp.jobUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    Apply Portal
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedAppId(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Human Approval Gate */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  {selectedApp.approvalStatus === 'approved' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-amber-600" />
                  )}
                  {selectedApp.approvalStatus === 'approved'
                    ? 'Candidate Approval Confirmed'
                    : 'Manual Approval Required Before Submission'}
                </span>
                {(selectedApp.applicationStatus === 'Offer' ||
                  selectedApp.applicationStatus === 'Withdrawn') && (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <Lock className="w-3 h-3" /> Terminal Stage Locked
                  </span>
                )}
              </div>

              {selectedApp.approvalStatus === 'pending_review' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={savingApp}
                    onClick={() => handleApproveAndAdvance(selectedApp, 'Approved')}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors"
                  >
                    Approve Application
                  </button>
                  <button
                    type="button"
                    disabled={savingApp}
                    onClick={() => handleApproveAndAdvance(selectedApp, 'Applied')}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors"
                  >
                    Approve & Mark Applied
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-600">Move stage:</span>
                  {POST_APPROVAL_STAGES.map((st) => {
                    const isTerminalLocked =
                      selectedApp.applicationStatus === 'Offer' ||
                      selectedApp.applicationStatus === 'Withdrawn';
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={savingApp || isTerminalLocked || selectedApp.applicationStatus === st}
                        onClick={() => handleApproveAndAdvance(selectedApp, st)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                          selectedApp.applicationStatus === st
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 disabled:opacity-50'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Cover Letter, Outreach & Draft Answers */}
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Tailored Cover Letter
                </label>
                <textarea
                  rows={5}
                  value={draftCover}
                  onChange={(e) => setDraftCover(e.target.value)}
                  className="w-full p-3 bg-white border border-slate-200 rounded-lg text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Recruiter Outreach Message
                </label>
                <textarea
                  rows={3}
                  value={draftOutreach}
                  onChange={(e) => setDraftOutreach(e.target.value)}
                  className="w-full p-3 bg-white border border-slate-200 rounded-lg text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {selectedApp.draftAnswers && (
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Verified Screening Q&A Drafts
                  </label>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {selectedApp.draftAnswers}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Follow-up & Interview Notes
                </label>
                <textarea
                  rows={2}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Add assessment links, recruiter contacts, or interview dates..."
                  className="w-full p-3 bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingApp}
                  onClick={() => handleSaveDetails(selectedApp)}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors"
                >
                  {savingApp ? 'Saving...' : 'Save Application Drafts'}
                </button>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Confirmation Modal: Create New Google Sheet */}
      {confirmCreateSheet && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Create Google Sheets Job Tracker?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will create a new spreadsheet in your Google Drive titled{' '}
              <span className="font-medium text-slate-900">
                AI Job Hunter 2027 — {profile.fullName}
              </span>{' '}
              with the 16 tracking columns (Job ID, Company, Role, Match Score, Eligibility, Resume URL, Application Status, and Notes).
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCreateSheet(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={syncLoading}
                onClick={handleConfirmCreateSheet}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
              >
                {syncLoading ? 'Creating...' : 'Confirm & Create Sheet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Sync Rows to Google Sheets */}
      {syncPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Confirm Google Sheets Update
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Ready to synchronize your job records with spreadsheet{' '}
              <span className="font-semibold text-slate-900">{syncPreview.spreadsheetTitle}</span> (tab:{' '}
              <span className="font-mono text-slate-900">{syncPreview.sheetTabTitle}</span>).
            </p>
            <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs">
              <div>
                <p className="text-slate-500">New Jobs to Append</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                  {syncPreview.toInsert}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Existing Job IDs to Update</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                  {syncPreview.toUpdate}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSyncPreview(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={syncLoading}
                onClick={handleExecuteSync}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
              >
                {syncLoading ? 'Syncing...' : 'Confirm Sync'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
