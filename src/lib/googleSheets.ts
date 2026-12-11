import type { DiscoveredJob, JobApplication, TailoredResume } from '../types/jobHunter.ts';

export const SHEET_HEADERS = [
  'Job ID',
  'Company',
  'Role',
  'Posted Date',
  'Discovered Date',
  'Location',
  'Job Type',
  'Graduation Batch',
  'Required Skills',
  'Match Score',
  'Eligibility',
  'Job URL',
  'Resume URL',
  'Application Status',
  'Applied Date',
  'Notes',
] as const;

export interface SheetSyncRow {
  jobId: string;
  values: string[];
}

export interface SheetSyncPreview {
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetTabTitle: string;
  toInsert: number;
  toUpdate: number;
  existingRowIndexByJobId: Record<string, number>;
  rows: SheetSyncRow[];
}

export function buildSyncRows(
  jobs: DiscoveredJob[],
  applications: JobApplication[],
  resumes: TailoredResume[]
): SheetSyncRow[] {
  const appByJob = new Map(applications.map((a) => [a.jobId, a]));
  const latestResumeByJob = new Map<string, TailoredResume>();
  for (const r of resumes) {
    const prev = latestResumeByJob.get(r.jobId);
    if (!prev || r.version > prev.version) {
      latestResumeByJob.set(r.jobId, r);
    }
  }

  return jobs.map((job) => {
    const app = appByJob.get(job.id);
    const res = latestResumeByJob.get(job.id);
    const resumeLabel = res ? `${res.resumeType} v${res.version} (ATS ${res.atsScore}%)` : 'Not generated';

    return {
      jobId: job.id,
      values: [
        job.id,
        job.company,
        job.role,
        job.postedDateVerified ? job.postedAt : `${job.postedAt} (Unverified)`,
        job.discoveredAt,
        `${job.location} (${job.workMode})`,
        job.jobType,
        job.graduationBatch,
        job.requiredSkills.join(', '),
        `${job.matchScore}`,
        job.eligibilityStatus,
        job.jobUrl,
        resumeLabel,
        app ? app.applicationStatus : job.eligibilityStatus === 'eligible' ? 'Eligible' : 'Discovered',
        app?.appliedAt || '',
        app?.notes || '',
      ],
    };
  });
}

export async function createTrackerSpreadsheet(
  accessToken: string,
  title: string
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; sheetTabTitle: string }> {
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [{ properties: { title: 'Job Tracker 2027' } }],
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Failed to create Google Sheet (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl: string;
    sheets?: { properties?: { title?: string } }[];
  };
  const sheetTabTitle = created.sheets?.[0]?.properties?.title || 'Job Tracker 2027';

  // Write the 16 PRD columns as header row
  const headerRange = `${sheetTabTitle}!A1:P1`;
  const headerRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${created.spreadsheetId}/values/${encodeURIComponent(
      headerRange
    )}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [Array.from(SHEET_HEADERS)] }),
    }
  );

  if (!headerRes.ok) {
    const errText = await headerRes.text();
    throw new Error(`Created sheet, but failed to write headers (${headerRes.status}): ${errText}`);
  }

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    sheetTabTitle,
  };
}

export async function inspectSheetSyncPlan(
  accessToken: string,
  spreadsheetId: string,
  rows: SheetSyncRow[]
): Promise<SheetSyncPreview> {
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=properties.title,sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    throw new Error(`Unable to inspect Google Sheet (${metaRes.status}): ${errText}`);
  }

  const meta = (await metaRes.json()) as {
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  };
  const spreadsheetTitle = meta.properties?.title || 'Job Tracker';
  const sheetTabTitle = meta.sheets?.[0]?.properties?.title || 'Sheet1';

  const valuesRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`${sheetTabTitle}!A1:A1000`)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  const existingRowIndexByJobId: Record<string, number> = {};
  if (valuesRes.ok) {
    const data = (await valuesRes.json()) as { values?: string[][] };
    const colA = data.values || [];
    for (let i = 1; i < colA.length; i++) {
      const id = (colA[i]?.[0] || '').trim();
      if (id) {
        existingRowIndexByJobId[id] = i + 1; // 1-indexed spreadsheet row
      }
    }
  }

  let toUpdate = 0;
  let toInsert = 0;
  for (const r of rows) {
    if (existingRowIndexByJobId[r.jobId]) {
      toUpdate += 1;
    } else {
      toInsert += 1;
    }
  }

  return {
    spreadsheetId,
    spreadsheetTitle,
    sheetTabTitle,
    toInsert,
    toUpdate,
    existingRowIndexByJobId,
    rows,
  };
}

export async function executeSheetSync(
  accessToken: string,
  preview: SheetSyncPreview
): Promise<{ inserted: number; updated: number }> {
  const { spreadsheetId, sheetTabTitle, existingRowIndexByJobId, rows } = preview;

  // Ensure headers exist in row 1
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`${sheetTabTitle}!A1:P1`)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [Array.from(SHEET_HEADERS)] }),
    }
  );

  const updateData: { range: string; values: string[][] }[] = [];
  const appendRows: string[][] = [];

  for (const r of rows) {
    const existingRow = existingRowIndexByJobId[r.jobId];
    if (existingRow) {
      updateData.push({
        range: `${sheetTabTitle}!A${existingRow}:P${existingRow}`,
        values: [r.values],
      });
    } else {
      appendRows.push(r.values);
    }
  }

  if (updateData.length > 0) {
    const batchRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: updateData,
        }),
      }
    );
    if (!batchRes.ok) {
      const errText = await batchRes.text();
      throw new Error(`Failed updating existing sheet rows (${batchRes.status}): ${errText}`);
    }
  }

  if (appendRows.length > 0) {
    const appendRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`${sheetTabTitle}!A:P`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: appendRows }),
      }
    );
    if (!appendRes.ok) {
      const errText = await appendRes.text();
      throw new Error(`Failed appending new sheet rows (${appendRes.status}): ${errText}`);
    }
  }

  return { inserted: appendRows.length, updated: updateData.length };
}

export function exportRowsToCsv(rows: SheetSyncRow[]): void {
  const escapeCsv = (val: string) => {
    const s = String(val ?? '');
    if (/[",\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csvLines = [
    Array.from(SHEET_HEADERS).map(escapeCsv).join(','),
    ...rows.map((r) => r.values.map(escapeCsv).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ai-job-hunter-2027-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
