import 'dotenv/config';

const isTest = process.env.NODE_ENV === 'test';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || (isTest ? 'test-jwt-secret-at-least-32-chars-long' : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieSecure:
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === 'true'
      : process.env.NODE_ENV === 'production',
  cookieSameSite: process.env.COOKIE_SAME_SITE || 'lax',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  seedAdminName: process.env.SEED_ADMIN_NAME || 'System Admin',
  seedAdminEmail: process.env.SEED_ADMIN_EMAIL || 'admin@supportdesk.local',
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!',
  slaHours: {
    urgent: Number(process.env.SLA_HOURS_URGENT) || 1,
    high: Number(process.env.SLA_HOURS_HIGH) || 4,
    medium: Number(process.env.SLA_HOURS_MEDIUM) || 8,
    low: Number(process.env.SLA_HOURS_LOW) || 24,
  },
  sendgrid: {
    apiKey: process.env.SENDGRID_API_KEY || '',
    fromEmail: process.env.SENDGRID_FROM_EMAIL || 'support@supportdesk.local',
    fromName: process.env.SENDGRID_FROM_NAME || 'We Support',
    eventWebhookSecret: process.env.SENDGRID_EVENT_WEBHOOK_SECRET || '',
  },
  gmail: {
    clientId: process.env.GMAIL_CLIENT_ID || '',
    clientSecret: process.env.GMAIL_CLIENT_SECRET || '',
    refreshToken: process.env.GMAIL_REFRESH_TOKEN || '',
    userEmail: process.env.GMAIL_USER_EMAIL || 'me',
    pollIntervalSeconds: Number(process.env.GMAIL_POLL_INTERVAL_SECONDS) || 0,
    syncSecret: process.env.GMAIL_SYNC_SECRET || '',
  },
};

export function assertRequiredEnv() {
  const missing = [];
  if (!env.mongodbUri) missing.push('MONGODB_URI');
  if (!env.jwtSecret || env.jwtSecret.length < 16) {
    missing.push('JWT_SECRET (at least 16 characters)');
  }
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}
