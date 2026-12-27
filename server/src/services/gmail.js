import { env } from '../config/env.js';
import { AppError } from '../middleware/errors.js';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const MAX_INLINE_IMAGE_BYTES = 2 * 1024 * 1024;

export function isGmailConfigured() {
  return Boolean(env.gmail.clientId && env.gmail.clientSecret && env.gmail.refreshToken);
}

export function decodeBase64Url(data = '') {
  if (!data) return '';
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf8');
}

function base64UrlToStandardBase64(data = '') {
  return data.replace(/-/g, '+').replace(/_/g, '/');
}

export async function getGmailAccessToken() {
  if (!isGmailConfigured()) {
    throw new AppError(
      'Gmail API is not configured (missing GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, or GMAIL_REFRESH_TOKEN).',
      503,
      'GMAIL_NOT_CONFIGURED'
    );
  }

  const body = new URLSearchParams({
    client_id: env.gmail.clientId,
    client_secret: env.gmail.clientSecret,
    refresh_token: env.gmail.refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AppError(
      `Failed to refresh Gmail OAuth token (${res.status}): ${errText}`,
      502,
      'GMAIL_AUTH_FAILED'
    );
  }

  const data = await res.json();
  return data.access_token;
}

function getHeader(headers = [], name) {
  const lower = name.toLowerCase();
  const found = headers.find((h) => String(h.name || '').toLowerCase() === lower);
  return found ? String(found.value || '') : '';
}

export function extractGmailParts(payload) {
  let textBody = '';
  let htmlBody = '';
  const attachmentRefs = [];

  function walk(part) {
    if (!part) return;
    const mime = String(part.mimeType || '').toLowerCase();

    if (part.filename && part.body?.attachmentId) {
      attachmentRefs.push({
        attachmentId: part.body.attachmentId,
        name: part.filename,
        mimeType: mime || 'application/octet-stream',
        size: Number(part.body.size) || 0,
      });
    } else if (mime === 'text/plain' && part.body?.data && !textBody) {
      textBody = decodeBase64Url(part.body.data);
    } else if (mime === 'text/html' && part.body?.data && !htmlBody) {
      htmlBody = decodeBase64Url(part.body.data);
    }

    if (Array.isArray(part.parts)) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  }

  walk(payload);

  const headers = payload?.headers || [];
  return {
    from: getHeader(headers, 'From'),
    to: getHeader(headers, 'To'),
    subject: getHeader(headers, 'Subject'),
    inReplyTo: getHeader(headers, 'In-Reply-To'),
    references: getHeader(headers, 'References'),
    text: textBody,
    html: htmlBody,
    attachmentRefs,
  };
}

export async function listUnreadGmailMessages({ accessToken, maxResults = 20 }) {
  const userId = encodeURIComponent(env.gmail.userEmail || 'me');
  const params = new URLSearchParams({
    q: 'in:inbox is:unread',
    maxResults: String(maxResults),
  });
  const res = await fetch(`${GMAIL_API_BASE}/${userId}/messages?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new AppError(`Gmail list messages failed (${res.status})`, 502, 'GMAIL_FETCH_FAILED');
  }
  const data = await res.json();
  return data.messages || [];
}

export async function getGmailMessage({ accessToken, messageId }) {
  const userId = encodeURIComponent(env.gmail.userEmail || 'me');
  const res = await fetch(`${GMAIL_API_BASE}/${userId}/messages/${messageId}?format=full`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new AppError(`Gmail get message failed (${res.status})`, 502, 'GMAIL_FETCH_FAILED');
  }
  return res.json();
}

export async function getGmailAttachment({ accessToken, messageId, attachmentId }) {
  const userId = encodeURIComponent(env.gmail.userEmail || 'me');
  const res = await fetch(
    `${GMAIL_API_BASE}/${userId}/messages/${messageId}/attachments/${attachmentId}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    return null;
  }
  return res.json();
}

export async function markGmailMessageRead({ accessToken, messageId }) {
  const userId = encodeURIComponent(env.gmail.userEmail || 'me');
  const res = await fetch(`${GMAIL_API_BASE}/${userId}/messages/${messageId}/modify`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ removeLabelIds: ['UNREAD'] }),
  });
  return res.ok;
}

export async function checkGmailUnreadStatus() {
  if (!isGmailConfigured()) {
    return { configured: false, hasUnread: false, unreadEstimate: 0 };
  }
  try {
    const accessToken = await getGmailAccessToken();
    const list = await listUnreadGmailMessages({ accessToken, maxResults: 5 });
    return {
      configured: true,
      hasUnread: list.length > 0,
      unreadEstimate: list.length,
    };
  } catch {
    return { configured: true, hasUnread: false, unreadEstimate: 0 };
  }
}

export async function fetchAndParseUnreadGmail({ maxResults = 20 } = {}) {
  const accessToken = await getGmailAccessToken();
  const list = await listUnreadGmailMessages({ accessToken, maxResults });
  const results = [];

  for (const item of list) {
    const rawMsg = await getGmailMessage({ accessToken, messageId: item.id });
    const extracted = extractGmailParts(rawMsg.payload);
    const attachments = [];

    for (const ref of extracted.attachmentRefs.slice(0, 5)) {
      if (!ALLOWED_IMAGE_MIMES.has(ref.mimeType) || ref.size > MAX_INLINE_IMAGE_BYTES) {
        continue;
      }
      const attData = await getGmailAttachment({
        accessToken,
        messageId: item.id,
        attachmentId: ref.attachmentId,
      });
      if (attData?.data) {
        const stdBase64 = base64UrlToStandardBase64(attData.data);
        attachments.push({
          name: ref.name,
          mimeType: ref.mimeType,
          size: ref.size || Buffer.byteLength(stdBase64, 'base64'),
          dataUrl: `data:${ref.mimeType};base64,${stdBase64}`,
        });
      }
    }

    results.push({
      gmailMessageId: rawMsg.id,
      gmailThreadId: rawMsg.threadId,
      ...extracted,
      attachments,
      markRead: () => markGmailMessageRead({ accessToken, messageId: rawMsg.id }),
    });
  }

  return results;
}
