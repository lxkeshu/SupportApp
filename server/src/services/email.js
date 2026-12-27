import { env } from '../config/env.js';
import { AppError } from '../middleware/errors.js';

const SENDGRID_SEND_URL = 'https://api.sendgrid.com/v3/mail/send';

/**
 * Parse a "Name <email@example.com>" or "email@example.com" header into { name, email }.
 */
export function parseEmailAddress(raw = '') {
  const trimmed = String(raw).trim();
  const angleMatch = trimmed.match(/^(?:"?([^"]*)"?\s*)?<([^>\s]+@[^>\s]+)>$/);
  if (angleMatch) {
    const email = angleMatch[2].trim().toLowerCase();
    const name = (angleMatch[1] || '').trim() || email.split('@')[0];
    return { name, email };
  }
  const simpleMatch = trimmed.match(/([^\s<>]+@[^\s<>]+)/);
  if (simpleMatch) {
    const email = simpleMatch[1].trim().toLowerCase();
    return { name: email.split('@')[0], email };
  }
  return { name: 'Email Sender', email: '' };
}

/**
 * Send an outbound email via SendGrid with delivery, bounce, open, and click tracking enabled.
 */
export async function sendEmailViaSendGrid({ to, subject, text, replyTo, customArgs = {} }) {
  if (!env.sendgrid.apiKey || env.nodeEnv === 'test') {
    if (env.nodeEnv !== 'production') {
      if (env.nodeEnv !== 'test') {
        console.info(`[Email Dev Preview] To: ${to} | Subject: ${subject}`);
      }
      return {
        delivered: true,
        provider: env.nodeEnv === 'test' ? 'test-mock' : 'dev-preview',
      };
    }
    throw new AppError(
      'SendGrid is not configured (missing SENDGRID_API_KEY).',
      503,
      'EMAIL_NOT_CONFIGURED'
    );
  }

  const payload = {
    personalizations: [
      {
        to: [{ email: to }],
        ...(Object.keys(customArgs).length > 0 ? { custom_args: customArgs } : {}),
      },
    ],
    from: {
      email: env.sendgrid.fromEmail,
      name: env.sendgrid.fromName,
    },
    ...(replyTo ? { reply_to: { email: replyTo } } : {}),
    subject,
    content: [{ type: 'text/plain', value: text }],
    tracking_settings: {
      click_tracking: { enable: true, enable_text: false },
      open_tracking: { enable: true },
    },
  };

  const response = await fetch(SENDGRID_SEND_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.sendgrid.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new AppError(
      `Failed to send email via SendGrid (${response.status}): ${errText || 'Unknown error'}`,
      502,
      'EMAIL_SEND_FAILED'
    );
  }

  return {
    delivered: true,
    provider: 'sendgrid',
    messageId: response.headers.get('x-message-id') || null,
  };
}
