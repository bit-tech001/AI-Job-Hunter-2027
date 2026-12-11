import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  GeminiHttpError,
  analyzeJobInput,
  discoverJobsWithSearch,
  generateApplicationPackage,
  generateInterviewPrep,
  generateTailoredResumeContent,
} from './src/server/aiService.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

function sendAiError(res: express.Response, error: unknown, fallback: string) {
  console.error(fallback, error);
  if (error instanceof GeminiHttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  const message = error instanceof Error ? error.message : fallback;
  res.status(500).json({ error: message });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/ai/discover', async (req, res) => {
    try {
      const { roles, location, graduationYear, freshnessHours } = req.body ?? {};
      const result = await discoverJobsWithSearch({
        roles: Array.isArray(roles) ? roles : [],
        location: typeof location === 'string' ? location : 'India',
        graduationYear: typeof graduationYear === 'number' ? graduationYear : 2027,
        freshnessHours: typeof freshnessHours === 'number' ? freshnessHours : 24,
      });
      res.json(result);
    } catch (error: unknown) {
      sendAiError(res, error, 'Job discovery failed');
    }
  });

  app.post('/api/ai/analyze-job', async (req, res) => {
    try {
      const { jobUrl, rawText } = req.body ?? {};
      const analyzed = await analyzeJobInput({
        jobUrl: typeof jobUrl === 'string' ? jobUrl : undefined,
        rawText: typeof rawText === 'string' ? rawText : undefined,
      });
      res.json({ job: analyzed });
    } catch (error: unknown) {
      sendAiError(res, error, 'Job analysis failed');
    }
  });

  app.post('/api/ai/generate-resume', async (req, res) => {
    try {
      const { job, profile, skills, experiences, resumeType } = req.body ?? {};
      if (!job || !profile) {
        res.status(400).json({ error: 'Job and candidate profile are required.' });
        return;
      }
      const structuredContent = await generateTailoredResumeContent({
        job,
        profile,
        skills: Array.isArray(skills) ? skills : [],
        experiences: Array.isArray(experiences) ? experiences : [],
        resumeType: resumeType || 'SDE',
      });
      res.json({ structuredContent });
    } catch (error: unknown) {
      sendAiError(res, error, 'Resume generation failed');
    }
  });

  app.post('/api/ai/prepare-application', async (req, res) => {
    try {
      const { job, profile, skills, experiences } = req.body ?? {};
      if (!job || !profile) {
        res.status(400).json({ error: 'Job and candidate profile are required.' });
        return;
      }
      const materials = await generateApplicationPackage({
        job,
        profile,
        skills: Array.isArray(skills) ? skills : [],
        experiences: Array.isArray(experiences) ? experiences : [],
      });
      res.json(materials);
    } catch (error: unknown) {
      sendAiError(res, error, 'Application preparation failed');
    }
  });

  app.post('/api/ai/interview-prep', async (req, res) => {
    try {
      const { job } = req.body ?? {};
      if (!job) {
        res.status(400).json({ error: 'Job record is required.' });
        return;
      }
      const prep = await generateInterviewPrep({ job });
      res.json(prep);
    } catch (error: unknown) {
      sendAiError(res, error, 'Interview prep failed');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Job Hunter 2027 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
