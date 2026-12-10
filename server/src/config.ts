import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === 'production';
export const IS_PRODUCTION = isProduction;

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}
if (isProduction && !process.env.ADMIN_EMAIL) {
  throw new Error('ADMIN_EMAIL must be set in production');
}
if (isProduction && !process.env.ADMIN_PASSWORD) {
  throw new Error('ADMIN_PASSWORD must be set in production');
}

export const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-fallback';
export const CLIENT_BUILD_PATH = path.resolve(__dirname, '../../client/dist');
export const MONGODB_URI = process.env.MONGODB_URI || '';
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@yooz.com';
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';


export const MEDIA_BUCKET = process.env.MEDIA_BUCKET || '';
export const MEDIA_REGION = process.env.MEDIA_REGION || 'eu-west-1';
export const MEDIA_CDN_URL = (process.env.MEDIA_CDN_URL || '').replace(/\/+$/, '');
export const USE_LOCAL_MEDIA = !MEDIA_BUCKET && !isProduction;
export const LOCAL_MEDIA_DIR = path.resolve(__dirname, '../.local-media');
export const LOCAL_MEDIA_ROUTE = '/api/local-media';
export const LOCAL_MEDIA_URL = `http://localhost:${PORT}${LOCAL_MEDIA_ROUTE}`;

export const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

export const AZURE_SPEECH_KEY = process.env.AZURE_SPEECH_KEY || '';
export const AZURE_SPEECH_REGION = process.env.AZURE_SPEECH_REGION || '';

export const REGISTER_PHONE_KEY = process.env.REGISTER_PHONE_KEY || '';

export const TEXTME_API_TOKEN = process.env.TEXTME_API_TOKEN || '';
export const TEXTME_USERNAME = process.env.TEXTME_USERNAME || '';
export const TEXTME_SOURCE = process.env.TEXTME_SOURCE || 'Yooz';
export const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN || '';
export const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
export const WHATSAPP_TEMPLATE = process.env.WHATSAPP_TEMPLATE || 'yooz_learning';
export const WHATSAPP_TEMPLATE_LANG = process.env.WHATSAPP_TEMPLATE_LANG || 'he';

export const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
export const EMAIL_FROM = 'דוחות אוטומטיים Yooz <reports@yooz.org.il>';

if (!process.env.JWT_SECRET) {
  console.warn('⚠ JWT_SECRET not set in .env, using fallback (not safe for production)');
}
