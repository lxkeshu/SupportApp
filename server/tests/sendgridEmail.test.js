import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { createLoginRateLimiter } from '../src/middleware/rateLimit.js';
import { Counter } from '../src/models/Counter.js';
import { Message } from '../src/models/Message.js';
import { Notification } from '../src/models/Notification.js';
import { Ticket } from '../src/models/Ticket.js';
import { TicketEvent } from '../src/models/TicketEvent.js';
import { User } from '../src/models/User.js';
import { signAuthToken } from '../src/services/auth.js';
import { parseEmailAddress } from '../src/services/email.js';
import { extractGmailParts } from '../src/services/gmail.js';
import { processInboundGmailMessage } from '../src/services/ticket.js';

function createHybridEmailStores() {
  const users = new Map();
  const tickets = new Map();
  const messages = new Map();
  const events = new Map();
  const counters = new Map();

  const matchesFilter = (doc, filter = {}) => {
    for (const [key, val] of Object.entries(filter)) {
      if (key === 'gmailMessageIds') {
        if (!Array.isArray(doc.gmailMessageIds) || !doc.gmailMessageIds.includes(val)) {
          return false;
        }
        continue;
      }
      if (val && typeof val === 'object' && '$gte' in val) {
        if (!doc[key] || new Date(doc[key]) < new Date(val.$gte)) return false;
        continue;
      }
      if (String(doc[key]) !== String(val)) return false;
    }
    return true;
  };

  const makeListQuery = (getDocs) => {
    let sortSpec = null;
    const execute = () => {
      const arr = [...getDocs()];
      if (sortSpec) {
        const [[field, dir]] = Object.entries(sortSpec);
        arr.sort((a, b) => String(a[field] || '').localeCompare(String(b[field] || '')) * dir);
      }
      return arr;
    };
    const q = {
      sort(spec) {
        sortSpec = spec;
        return q;
      },
      then: (resolve, reject) => Promise.resolve(execute()).then(resolve, reject),
    };
    return q;
  };

  vi.spyOn(Counter, 'findOneAndUpdate').mockImplementation(async ({ _id }) => {
    const next = (counters.get(_id) || 0) + 1;
    counters.set(_id, next);
    return { _id, seq: next };
  });

  vi.spyOn(User, 'findById').mockImplementation(async (id) => users.get(String(id)) || null);
  vi.spyOn(User, 'find').mockImplementation((filter) =>
    makeListQuery(() => [...users.values()].filter((u) => matchesFilter(u, filter)))
  );

  vi.spyOn(Ticket, 'create').mockImplementation(async (data) => {
    const now = new Date();
    const doc = new Ticket({ ...data, createdAt: now, updatedAt: now });
    doc.save = async () => {
      doc.updatedAt = new Date();
      tickets.set(doc.id, doc);
      return doc;
    };
    tickets.set(doc.id, doc);
    return doc;
  });

  vi.spyOn(Ticket, 'findById').mockImplementation((id) => {
    const doc = tickets.get(String(id)) || null;
    return {
      populate: async () => doc,
      then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
    };
  });

  vi.spyOn(Ticket, 'findOne').mockImplementation(async (filter) => {
    return [...tickets.values()].find((t) => matchesFilter(t, filter)) || null;
  });

  vi.spyOn(Message, 'create').mockImplementation(async (data) => {
    const now = new Date();
    const doc = new Message({ ...data, createdAt: now, updatedAt: now });
    messages.set(doc.id, doc);
    return doc;
  });

  vi.spyOn(Notification, 'create').mockImplementation(async (data) => new Notification(data));

  vi.spyOn(TicketEvent, 'create').mockImplementation(async (data) => {
    const doc = new TicketEvent(data);
    events.set(doc.id, doc);
    return doc;
  });

  vi.spyOn(TicketEvent, 'insertMany').mockImplementation(async (items) =>
    items.map((item) => {
      const doc = new TicketEvent(item);
      events.set(doc.id, doc);
      return doc;
    })
  );

  return { users, tickets, messages, events };
}

describe('Hybrid Email Architecture (Gmail Inbound + SendGrid Outbound Tracking)', () => {
  let stores;
  let app;

  beforeEach(() => {
    vi.restoreAllMocks();
    stores = createHybridEmailStores();
    const unlimited = createLoginRateLimiter({ windowMs: 60_000, max: 200 });
    app = createApp({ authRateLimiter: unlimited, ticketRateLimiter: unlimited });
  });

  it('parses email addresses and Gmail MIME payloads with attachments', () => {
    expect(parseEmailAddress('Jane Doe <Jane@Acme.com>')).toEqual({
      name: 'Jane Doe',
      email: 'jane@acme.com',
    });

    const encodedBody = Buffer.from('Hello from Gmail!', 'utf8').toString('base64url');
    const extracted = extractGmailParts({
      headers: [
        { name: 'From', value: 'Alice <alice@client.com>' },
        { name: 'Subject', value: 'Need help with billing' },
      ],
      parts: [
        { mimeType: 'text/plain', body: { data: encodedBody } },
        {
          mimeType: 'image/png',
          filename: 'invoice.png',
          body: { attachmentId: 'att-1', size: 1024 },
        },
      ],
    });

    expect(extracted.from).toBe('Alice <alice@client.com>');
    expect(extracted.subject).toBe('Need help with billing');
    expect(extracted.text).toBe('Hello from Gmail!');
    expect(extracted.attachmentRefs).toHaveLength(1);
    expect(extracted.attachmentRefs[0].name).toBe('invoice.png');
  });

  it('creates tickets from Gmail inbound messages with round-robin assignment and detects customer replies', async () => {
    const now = new Date();
    const ag1 = new User({
      name: 'Available One',
      email: 'av1@example.com',
      passwordHash: 'hash',
      role: 'agent',
      isActive: true,
      availabilityStatus: 'available',
      lastSeenAt: now,
    });
    const ag2 = new User({
      name: 'Available Two',
      email: 'av2@example.com',
      passwordHash: 'hash',
      role: 'agent',
      isActive: true,
      availabilityStatus: 'available',
      lastSeenAt: now,
    });
    const staleOrLoggedOut = new User({
      name: 'Logged Out Agent',
      email: 'loggedout@example.com',
      passwordHash: 'hash',
      role: 'agent',
      isActive: true,
      availabilityStatus: 'available',
      lastSeenAt: new Date(Date.now() - 5 * 60 * 1000),
    });
    const onBreak = new User({
      name: 'On Break',
      email: 'break@example.com',
      passwordHash: 'hash',
      role: 'agent',
      isActive: true,
      availabilityStatus: 'lunch',
      lastSeenAt: now,
    });

    stores.users.set(ag1.id, ag1);
    stores.users.set(ag2.id, ag2);
    stores.users.set(staleOrLoggedOut.id, staleOrLoggedOut);
    stores.users.set(onBreak.id, onBreak);

    const res1 = await processInboundGmailMessage({
      gmailMessageId: 'gm-1',
      gmailThreadId: 'th-1',
      from: 'Alice <alice@client.com>',
      subject: 'Cannot export report',
      text: 'Export button does nothing.',
      attachments: [
        {
          name: 'screenshot.png',
          mimeType: 'image/png',
          size: 120,
          dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        },
      ],
    });

    expect(res1.action).toBe('created');
    expect(res1.ticket.ticketNumber).toBe('TKT-0001');
    expect(res1.ticket.images).toHaveLength(1);
    expect([ag1.id, ag2.id]).toContain(res1.assignedAgent.id);

    const res2 = await processInboundGmailMessage({
      gmailMessageId: 'gm-2',
      gmailThreadId: 'th-2',
      from: 'Bob <bob@client.com>',
      subject: 'Login error 500',
      text: 'Getting 500 on login.',
    });

    expect(res2.action).toBe('created');
    expect(res2.ticket.ticketNumber).toBe('TKT-0002');
    expect(res2.assignedAgent.id).not.toBe(res1.assignedAgent.id);

    // Duplicate Gmail message is skipped idempotently
    const dup = await processInboundGmailMessage({
      gmailMessageId: 'gm-1',
      gmailThreadId: 'th-1',
      from: 'Alice <alice@client.com>',
      subject: 'Cannot export report',
      text: 'Export button does nothing.',
    });
    expect(dup.action).toBe('skipped');

    // Customer reply matching [TKT-0001] reopens a pending ticket and appends a customer_reply message
    res1.ticket.status = 'pending';
    const replyRes = await processInboundGmailMessage({
      gmailMessageId: 'gm-3',
      gmailThreadId: 'th-999',
      from: 'Alice <alice@client.com>',
      subject: 'Re: [TKT-0001] Cannot export report',
      text: 'Here are the extra steps you asked for.',
    });

    expect(replyRes.action).toBe('replied');
    expect(replyRes.ticket.id).toBe(res1.ticket.id);
    expect(replyRes.ticket.status).toBe('open');
    expect(replyRes.message.kind).toBe('customer_reply');
    expect(replyRes.message.senderEmail).toBe('alice@client.com');
  });

  it('leaves inbound Gmail ticket unassigned when no agents are available and allows claiming', async () => {
    const onBreak = new User({
      name: 'On Break',
      email: 'break@example.com',
      passwordHash: 'hash',
      role: 'agent',
      isActive: true,
      availabilityStatus: 'short_break',
    });
    stores.users.set(onBreak.id, onBreak);

    const res = await processInboundGmailMessage({
      gmailMessageId: 'gm-off-1',
      gmailThreadId: 'th-off-1',
      from: 'caller@client.com',
      subject: 'After hours issue',
      text: 'Need help.',
    });

    expect(res.action).toBe('created');
    expect(res.assignedAgent).toBeNull();
    expect(res.ticket.status).toBe('new');

    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/auth/csrf');
    const jwt = signAuthToken(onBreak);

    const claimRes = await request(app)
      .post(`/api/tickets/${res.ticket.id}/claim`)
      .set('Cookie', `token=${jwt}; csrfToken=${csrfRes.body.csrfToken}`)
      .set('X-CSRF-Token', csrfRes.body.csrfToken);

    expect(claimRes.status).toBe(200);
    expect(String(claimRes.body.ticket.assigneeId)).toBe(onBreak.id);
    expect(claimRes.body.ticket.status).toBe('open');
  });

  it('tracks SendGrid delivery, bounce, open, and click events via webhook', async () => {
    const agent = new User({
      name: 'Agent',
      email: 'ag@example.com',
      passwordHash: 'hash',
      role: 'agent',
    });
    stores.users.set(agent.id, agent);

    const ticket = await Ticket.create({
      ticketNumber: 'TKT-0001',
      subject: 'Tracked email ticket',
      description: 'Testing SendGrid events',
      createdById: agent._id,
      assigneeId: agent._id,
      customerDetails: {
        name: 'Jane',
        number: '555-0000',
        email: 'jane@client.com',
        isAnonymousClient: true,
      },
    });

    const webhookRes = await request(app)
      .post('/api/webhooks/sendgrid/events')
      .set('x-webhook-secret', env.sendgrid.eventWebhookSecret || '')
      .send([
        { event: 'delivered', email: 'jane@client.com', ticketId: ticket.id, timestamp: 1700000000 },
        { event: 'open', email: 'jane@client.com', ticketId: ticket.id, timestamp: 1700000060 },
        {
          event: 'click',
          email: 'jane@client.com',
          url: 'https://example.com',
          ticketId: ticket.id,
          timestamp: 1700000120,
        },
        {
          event: 'bounce',
          email: 'jane@client.com',
          reason: '550 User unknown',
          ticketId: ticket.id,
          timestamp: 1700000180,
        },
      ]);

    expect(webhookRes.status).toBe(200);
    expect(webhookRes.body.processed).toBe(4);
    expect(ticket.emailTracking.deliveredCount).toBe(1);
    expect(ticket.emailTracking.openCount).toBe(1);
    expect(ticket.emailTracking.clickCount).toBe(1);
    expect(ticket.emailTracking.bounceCount).toBe(1);
    expect(ticket.emailTracking.lastBounceReason).toBe('550 User unknown');
  });
});
