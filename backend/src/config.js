import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const env = process.env;

export const PORT = env.PORT || 5000;
export const MONGO_URI = env.MONGO_URI || 'mongodb://mongo:27017/predefined-replies';
export const JWT_SECRET = env.JWT_SECRET || 'change-this-secret';
export const ADMIN_EMAIL = env.ADMIN_EMAIL || 'admin@example.com';
export const ADMIN_PASSWORD = env.ADMIN_PASSWORD || 'ChangeMe123!';
export const NODE_ENV = env.NODE_ENV || 'development';
export const ORIGIN = env.ORIGIN || '*';
export const LOG_LEVEL = env.LOG_LEVEL || 'dev';

// Comma-separated allowlist of browser origins permitted to call the API.
// Empty list => same-origin / non-browser clients only.
export const CORS_ORIGINS = (env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
