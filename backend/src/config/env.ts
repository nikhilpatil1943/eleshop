import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import type { BusinessConfig, IntegrationStatusItem } from '../../../shared/types/index.js';

dotenv.config();

/**
 * Validates BUSINESS_CONFIG_ID strictly as lowercase slug characters to prevent
 * path traversal when resolving business JSON files from BUSINESS_CONFIG_DIR.
 */
const rawConfigId = (process.env.BUSINESS_CONFIG_ID || 'sarwadnya-computer').trim();
if (!/^[a-z0-9-]+$/.test(rawConfigId)) {
  throw new Error(
    'Invalid BUSINESS_CONFIG_ID: only lowercase alphanumeric characters and hyphens are allowed.'
  );
}

/**
 * Parses boolean environment flags with safe defaults.
 */
function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  return value.trim().toLowerCase() === 'true';
}

// Ephemeral in-memory signing secrets used ONLY when .env secrets are absent in dev.
// Never written to disk or exported to public JSON.
const ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');
const ephemeralRazorpayTestSecret = crypto.randomBytes(24).toString('hex');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isVercel: Boolean(process.env.VERCEL),
  port: Number(process.env.PORT || 3000),
  backendPort: Number(process.env.BACKEND_PORT || 5000),
  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:3000').trim(),

  // Reusable business JSON folder & active client ID (kept outside public/ static assets)
  businessConfigDir: (process.env.BUSINESS_CONFIG_DIR || './config/businesses').trim(),
  businessConfigId: rawConfigId,

  // Database — MongoDB Atlas URI
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  requireMongoDb: parseBool(process.env.REQUIRE_MONGODB, false),

  // Session signing & Bootstrap Super Admin (created once on first init; never resets on restart)
  jwtSecret: (process.env.JWT_SECRET || '').trim() || ephemeralJwtSecret,
  adminUsername: (process.env.ADMIN_USERNAME || '').trim().toLowerCase(),
  adminEmail: (process.env.ADMIN_EMAIL || process.env.INITIAL_OWNER_EMAIL || '').trim().toLowerCase(),
  adminPassword: (process.env.ADMIN_PASSWORD || process.env.INITIAL_OWNER_PASSWORD || '').trim(),

  // Explicit optional-env bypass switch (affects OPTIONAL third-party integrations ONLY)
  bypassOptionalEnvChecks: parseBool(process.env.BYPASS_OPTIONAL_ENV_CHECKS, true),

  // Simulated/Mock providers stay OFF by default unless explicitly enabled for development/testing
  mockIntegrationsEnabled: parseBool(process.env.MOCK_INTEGRATIONS_ENABLED, false),

  // Optional third-party integrations (detected independently)
  razorpayKeyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
  razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
  razorpayWebhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  razorpaySimulatorSecret: ephemeralRazorpayTestSecret,

  shiprocketEmail: (process.env.SHIPROCKET_EMAIL || '').trim(),
  shiprocketPassword: (process.env.SHIPROCKET_PASSWORD || '').trim(),

  cloudinaryCloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
  cloudinaryApiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
  cloudinaryApiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),

  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  googleClientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
};

/**
 * Resolves the configured business JSON directory safely within the workspace root.
 * Blocks any path traversal attempt outside the project workspace.
 */
export function resolveSafeBusinessConfigDir(): string {
  const workspaceRoot = path.resolve(process.cwd());
  const resolved = path.resolve(workspaceRoot, env.businessConfigDir);
  if (resolved !== workspaceRoot && !resolved.startsWith(workspaceRoot + path.sep)) {
    throw new Error('Invalid BUSINESS_CONFIG_DIR: directory must remain inside the project root.');
  }
  return resolved;
}

export function isRazorpayConfigured(): boolean {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret && env.razorpayWebhookSecret);
}

export function isRazorpayTestKeysConfigured(): boolean {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}

export function isShiprocketConfigured(): boolean {
  return Boolean(env.shiprocketEmail && env.shiprocketPassword);
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret);
}

export function isGoogleAuthConfigured(): boolean {
  return Boolean(env.googleClientId);
}

/**
 * Computes live, honest status for each integration independently.
 * Never returns credential values — only missing variable names and actionable guidance.
 */
export function getIntegrationHealth(
  config: BusinessConfig,
  storageMode: 'mongodb' | 'local_json'
): IntegrationStatusItem[] {
  const rzpMissing: string[] = [];
  if (!env.razorpayKeyId) rzpMissing.push('RAZORPAY_KEY_ID');
  if (!env.razorpayKeySecret) rzpMissing.push('RAZORPAY_KEY_SECRET');
  if (!env.razorpayWebhookSecret) rzpMissing.push('RAZORPAY_WEBHOOK_SECRET');

  const shipMissing: string[] = [];
  if (!env.shiprocketEmail) shipMissing.push('SHIPROCKET_EMAIL');
  if (!env.shiprocketPassword) shipMissing.push('SHIPROCKET_PASSWORD');

  const cloudMissing: string[] = [];
  if (!env.cloudinaryCloudName) cloudMissing.push('CLOUDINARY_CLOUD_NAME');
  if (!env.cloudinaryApiKey) cloudMissing.push('CLOUDINARY_API_KEY');
  if (!env.cloudinaryApiSecret) cloudMissing.push('CLOUDINARY_API_SECRET');

  const googleMissing: string[] = [];
  if (!env.googleClientId) googleMissing.push('GOOGLE_CLIENT_ID');

  const rzpEnabled = config.integrations.razorpayEnabled !== false;
  const rzpConfigured = isRazorpayConfigured();
  const rzpMock = !rzpConfigured && env.mockIntegrationsEnabled;

  const shipEnabled = Boolean(config.integrations.shiprocketEnabled);
  const shipConfigured = isShiprocketConfigured();
  const shipMock = !shipConfigured && env.mockIntegrationsEnabled;

  const cloudConfigured = isCloudinaryConfigured();
  const googleEnabled = Boolean(config.integrations.googleSignInEnabled);
  const googleConfigured = isGoogleAuthConfigured();

  return [
    {
      key: 'mongodb',
      name: 'MongoDB Atlas Primary Database',
      required: true,
      enabledInConfig: true,
      credentialsConfigured: Boolean(env.mongodbUri),
      mockActive: false,
      status: storageMode === 'mongodb' ? 'connected' : 'not_configured',
      missingEnvVars: env.mongodbUri ? [] : ['MONGODB_URI'],
      guidance:
        storageMode === 'mongodb'
          ? 'Connected to MongoDB Atlas for persistent storage.'
          : 'Set MONGODB_URI in .env (or Vercel Environment Variables) for persistent MongoDB Atlas storage. Currently using local development file storage.',
    },
    {
      key: 'razorpay',
      name: 'Razorpay Online Payments',
      required: false,
      enabledInConfig: rzpEnabled,
      credentialsConfigured: rzpConfigured,
      mockActive: rzpMock,
      status: !rzpEnabled
        ? 'disabled'
        : rzpConfigured
        ? 'connected'
        : rzpMock
        ? 'mock_mode'
        : 'not_configured',
      missingEnvVars: rzpMissing,
      guidance: rzpConfigured
        ? 'Razorpay keys and webhook secret configured.'
        : rzpMock
        ? 'Running explicit Razorpay Test Simulator because MOCK_INTEGRATIONS_ENABLED=true. Never use mock mode in production.'
        : 'Online payment is hidden at checkout until RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET are configured. COD remains available.',
    },
    {
      key: 'shiprocket',
      name: 'Shiprocket Live Shipping & Tracking',
      required: false,
      enabledInConfig: shipEnabled,
      credentialsConfigured: shipConfigured,
      mockActive: shipMock,
      status: !shipEnabled
        ? 'disabled'
        : shipConfigured
        ? 'connected'
        : shipMock
        ? 'mock_mode'
        : 'not_configured',
      missingEnvVars: shipMissing,
      guidance: shipConfigured
        ? 'Shiprocket API credentials detected.'
        : 'Manual branch dispatch & tracking workflow is active. Add SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD to enable live courier quotes.',
    },
    {
      key: 'cloudinary',
      name: 'Cloudinary Media Storage',
      required: false,
      enabledInConfig: config.integrations.mediaMode === 'cloudinary',
      credentialsConfigured: cloudConfigured,
      mockActive: false,
      status: cloudConfigured ? 'connected' : 'not_configured',
      missingEnvVars: cloudMissing,
      guidance: cloudConfigured
        ? 'Cloudinary object storage active for product and brand uploads.'
        : 'Using local filesystem upload adapter (.uploads/) automatically. Add Cloudinary credentials before scaling to production.',
    },
    {
      key: 'google_auth',
      name: 'Google Sign-In (Optional)',
      required: false,
      enabledInConfig: googleEnabled,
      credentialsConfigured: googleConfigured,
      mockActive: false,
      status: !googleEnabled ? 'disabled' : googleConfigured ? 'connected' : 'not_configured',
      missingEnvVars: googleMissing,
      guidance: !googleEnabled
        ? 'Disabled by default. Email/username + password sign-in is active.'
        : googleConfigured
        ? 'Google ID token verification active on backend.'
        : 'Enable after configuring GOOGLE_CLIENT_ID in .env.',
    },
  ];
}

/**
 * Validates optional integration environment variables ONLY when
 * BYPASS_OPTIONAL_ENV_CHECKS=false AND the integration is explicitly enabled in config.
 * Never bypasses MongoDB, auth, or core validation.
 */
export function validateOptionalIntegrationsOrThrow(config: BusinessConfig): void {
  if (env.bypassOptionalEnvChecks) return;

  const missingMessages: string[] = [];
  if (config.integrations.razorpayEnabled && !isRazorpayConfigured() && !env.mockIntegrationsEnabled) {
    missingMessages.push(
      'Razorpay is enabled in config but missing RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, or RAZORPAY_WEBHOOK_SECRET.'
    );
  }
  if (config.integrations.shiprocketEnabled && !isShiprocketConfigured() && !env.mockIntegrationsEnabled) {
    missingMessages.push(
      'Shiprocket is enabled in config but missing SHIPROCKET_EMAIL or SHIPROCKET_PASSWORD.'
    );
  }
  if (config.integrations.mediaMode === 'cloudinary' && !isCloudinaryConfigured()) {
    missingMessages.push(
      'Cloudinary media mode is enabled in config but missing CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, or CLOUDINARY_API_SECRET.'
    );
  }
  if (config.integrations.googleSignInEnabled && !isGoogleAuthConfigured()) {
    missingMessages.push('Google Sign-In is enabled in config but missing GOOGLE_CLIENT_ID.');
  }

  if (missingMessages.length > 0) {
    throw new Error(
      `Configuration error (BYPASS_OPTIONAL_ENV_CHECKS=false):\n- ${missingMessages.join('\n- ')}\nSet BYPASS_OPTIONAL_ENV_CHECKS=true to allow optional integrations to degrade cleanly, or supply the missing credentials in .env.`
    );
  }
}
