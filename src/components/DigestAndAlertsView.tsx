import { Bell, CheckCheck, Sparkles } from 'lucide-react';
import React from 'react';
import { buildDigestMetrics } from '../lib/firestoreStore.ts';
import type {
  CandidateProfile,
  DigestNotification,
  DiscoveredJob,
  JobApplication,
} from '../types/jobHunter.ts';

interface DigestAndAlertsViewProps {
  profile: CandidateProfile;
  jobs: DiscoveredJob[];
  applications: JobApplication[];
  notifications: DigestNotification[];
  onGenerateDigest: () => Promise<void>;
  onMarkRead: (notificationId: string) => Promise<void>;
  isGeneratingDigest: boolean;
}

export const DigestAndAlertsView: React.FC<DigestAndAlertsViewProps> = ({
  profile,
  jobs,
  applications,
  notifications,
  onGenerateDigest,
  onMarkRead,
  isGeneratingDigest,
}) => {
  const liveMetrics = buildDigestMetrics(jobs, applications);

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Daily Job Digest & Deadline Alerts
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Scheduled cadence: {profile.dailyDigestTime} · Summarizes 2027-eligible opportunities, high-match roles, pending resume reviews, and deadlines.
          </p>
        </div>
        <button
          type="button"
          onClick={onGenerateDigest}
          disabled={isGeneratingDigest}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {isGeneratingDigest ? 'Compiling Digest...' : 'Generate Today’s Digest'}
        </button>
      </section>

      {/* Live Digest Snapshot */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          {[
            { label: 'Discovered', value: liveMetrics.totalDiscovered },
            { label: '2027 Eligible', value: liveMetrics.eligible2027 },
            { label: 'High Match', value: liveMetrics.highMatch },
            { label: 'AI / GenAI Roles', value: liveMetrics.aiRoles },
            { label: 'SDE / Full-stack', value: liveMetrics.sdeFullstackRoles },
            { label: 'Pending Review', value: liveMetrics.pendingReviews },
            { label: 'Tracked Deadlines', value: liveMetrics.deadlinesCount },
          ].map((m) => (
            <div key={m.label} className="p-4">
              <p className="text-xs text-slate-500 truncate">{m.label}</p>
              <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                {m.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Historical Digests */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
          <Bell className="w-4 h-4 text-slate-600" />
          <h3 className="text-sm font-semibold text-slate-900">
            Digest History ({notifications.length})
          </h3>
        </div>

        {notifications.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No digest notifications recorded yet. Click Generate Today’s Digest above to create a snapshot.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {notifications.map((notif) => (
              <div
                key={notif.id}
                className={`p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                  notif.read ? 'bg-white' : 'bg-blue-50/40'
                }`}
              >
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">
                      {notif.notificationType === 'daily_digest'
                        ? 'Daily Digest'
                        : notif.notificationType === 'deadline'
                          ? 'Deadline Alert'
                          : 'System Notice'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{notif.read ? 'Read' : 'Unread'}</span>
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">{notif.title}</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{notif.summary}</p>
                </div>

                {!notif.read && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(notif.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
