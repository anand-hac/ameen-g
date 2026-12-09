import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..', '..');

const rawKey = (process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY || '').trim();
const isGeminiKey = rawKey.startsWith('AQ.') || rawKey.startsWith('AIza');
const defaultBaseUrl = isGeminiKey
  ? 'https://generativelanguage.googleapis.com/v1beta/openai/'
  : undefined;
const defaultModel = isGeminiKey ? 'gemini-3.1-flash-lite' : 'gpt-4o-mini';

export const env = {
  port: Number.parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  openaiApiKey: rawKey,
  openaiBaseUrl: (process.env.OPENAI_BASE_URL || '').trim() || defaultBaseUrl,
  openaiModel: (process.env.OPENAI_MODEL || process.env.GEMINI_MODEL || '').trim() || defaultModel,
  isGeminiKey,
  rateLimitWindowMs: Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
  rateLimitMaxRequests: Number.parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '30', 10),
  databasePath: path.resolve(rootDir, process.env.DATABASE_PATH || './data/scholarai.db'),
  rootDir,
};

export function hasConfiguredOpenAIKey() {
  return Boolean(
    env.openaiApiKey &&
    env.openaiApiKey !== 'your_openai_api_key_here' &&
    !env.openaiApiKey.startsWith('sk-your')
  );
}
