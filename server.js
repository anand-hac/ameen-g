import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { env, hasConfiguredOpenAIKey } from './src/config/env.js';
import { sessionMiddleware } from './src/middleware/session.js';
import { apiRateLimiter } from './src/middleware/rateLimiter.js';
import chatRoutes from './src/routes/chatRoutes.js';
import conversationRoutes from './src/routes/conversationRoutes.js';
import workspaceRoutes from './src/routes/workspaceRoutes.js';
import studyLabRoutes from './src/routes/studyLabRoutes.js';

const app = express();

app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);

app.use(express.json({ limit: '4mb' }));
app.use(cookieParser());

app.use('/vendor/marked', express.static(path.join(env.rootDir, 'node_modules', 'marked')));
app.use('/vendor/dompurify', express.static(path.join(env.rootDir, 'node_modules', 'dompurify', 'dist')));
app.use('/vendor/katex', express.static(path.join(env.rootDir, 'node_modules', 'katex', 'dist')));

app.use(express.static(path.join(env.rootDir, 'public')));

app.use('/api', apiRateLimiter, sessionMiddleware);
app.use('/api', chatRoutes);
app.use('/api', conversationRoutes);
app.use('/api', workspaceRoutes);
app.use('/api', studyLabRoutes);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((err, _req, res, _next) => {
  const status = err.statusCode || 500;
  const message =
    status >= 500 && env.nodeEnv === 'production' && !err.code
      ? 'An unexpected server error occurred. Please try again.'
      : err.message || 'An unexpected error occurred.';

  if (status >= 500) {
    console.error('[ScholarAI Error]', err);
  }

  res.status(status).json({
    error: message,
    code: err.code || 'INTERNAL_ERROR',
  });
});

app.listen(env.port, () => {
  console.log(`ScholarAI server running at http://localhost:${env.port}`);
  if (!hasConfiguredOpenAIKey()) {
    console.warn(
      '[ScholarAI Warning] OPENAI_API_KEY is not configured. Add it to .env to enable AI responses.'
    );
  }
});
