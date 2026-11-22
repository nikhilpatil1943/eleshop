import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const rawConfigId = process.env.BUSINESS_CONFIG_ID || 'sarwadnya-computer';
if (!/^[a-z0-9-]+$/.test(rawConfigId)) {
  throw new Error('Invalid BUSINESS_CONFIG_ID: only lowercase alphanumeric characters and hyphens are allowed.');
}

// Ephemeral secure in-memory fallbacks when local development secrets are not configured in .env
const ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');
const ephemeralRazorpayTestSecret = crypto.randomBytes(24).toString('hex');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 3000),
  backendPort: Number(process.env.BACKEND_PORT || 5000),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  businessConfigId: rawConfigId,
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  jwtSecret: (process.env.JWT_SECRET || '').trim() || ephemeralJwtSecret,
  initialOwnerEmail: (process.env.INITIAL_OWNER_EMAIL || '').trim().toLowerCase(),
  initialOwnerPassword: (process.env.INITIAL_OWNER_PASSWORD || '').trim(),
  razorpayKeyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
  razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
  razorpayWebhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  razorpaySimulatorSecret: ephemeralRazorpayTestSecret,
  shiprocketEmail: (process.env.SHIPROCKET_EMAIL || '').trim(),
  shiprocketPassword: (process.env.SHIPROCKET_PASSWORD || '').trim(),
  cloudinaryCloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
};

export function isRazorpayConfigured(): boolean {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}
