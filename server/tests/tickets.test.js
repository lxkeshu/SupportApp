import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createLoginRateLimiter } from '../src/middleware/rateLimit.js';
import { Category } from '../src/models/Category.js';
import { Client } from '../src/models/Client.js';
import { Counter } from '../src/models/Counter.js';
import { Message } from '../src/models/Message.js';
import { Notification } from '../src/models/Notification.js';
import { Ticket } from '../src/models/Ticket.js';
import { TicketEvent } from '../src/models/TicketEvent.js';
import { User } from '../src/models/User.js';
import { signAuthToken } from '../src/services/auth.js';

function createInMemoryStores() {
  const users = new Map();
  const clients = new Map();
  const categories = new Map();
  const tickets = new Map();
  const messages = new Map();
  const events = new Map();
  let ticketSeq = 0;

  const getByPath = (obj, path) => {
    return path.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
  };

  const matchesFilter = (doc, filter = {}) => {
    for (const [key, val] of Object.entries(filter)) {
      if (key === '$and') {
        if (!val.every((sub) => matchesFilter(doc, sub))) return false;
        continue;
      }
      if (key === '$or') {
        if (!val.some((sub) => matchesFilter(doc, sub))) return false;
        continue;
      }
      const docVal = getByPath(doc, key);
      if (val && typeof val === 'object' && !(val instanceof RegExp) && !(val instanceof Date)) {
        if ('$gte' in val || '$lte' in val) {
          const docDate = docVal ? new Date(docVal) : null;
          if (!docDate) return false;
          if ('$gte' in val && docDate < new Date(val.$gte)) return false;
          if ('$lte' in val && docDate > new Date(val.$lte)) return false;
          continue;
        }
      }
      if (val instanceof RegExp) {
        if (!val.test(String(docVal || ''))) return false;
      } else if (val === null) {
        if (docVal !== null && docVal !== undefined) return false;
      } else if (String(docVal) !== String(val)) {
        return false;
      }
    }
    return true;
  };

  const attachPopulate = (doc, fields) => {
    if (!doc) return null;
    const populated = Object.assign(Object.create(Object.getPrototypeOf(doc)), doc);
    const jsonClone = doc.toJSON();
    populated.toJSON = () => {
      const out = { ...jsonClone };
      for (const spec of fields) {
        const path = typeof spec === 'string' ? spec : spec.path;
        if (path === 'assignmentRequest.toAgentId' && doc.assignmentRequest?.toAgentId) {
          const u = users.get(String(doc.assignmentRequest.toAgentId));
          if (u) {
            out.assignmentRequest = {
              ...(out.assignmentRequest || {}),
              toAgentId: { id: u.id, name: u.name, email: u.email, role: u.role },
            };
          }
          continue;
        }
        if (path === 'assignmentRequest.fromAgentId' && doc.assignmentRequest?.fromAgentId) {
          const u = users.get(String(doc.assignmentRequest.fromAgentId));
          if (u) {
            out.assignmentRequest = {
              ...(out.assignmentRequest || {}),
              fromAgentId: { id: u.id, name: u.name, email: u.email, role: u.role },
            };
          }
          continue;
        }
        const rawVal = doc[path];
        if (!rawVal) continue;
        const idStr = String(rawVal._id || rawVal);
        if (['createdById', 'assigneeId', 'assignedById', 'authorId', 'actorId'].includes(path)) {
          const u = users.get(idStr);
          if (u) out[path] = { id: u.id, name: u.name, email: u.email, role: u.role };
        } else if (path === 'categoryId') {
          const c = categories.get(idStr);
          if (c) out[path] = { id: c.id, name: c.name, subCategories: c.subCategories };
        }
      }
      return out;
    };
    return populated;
  };

  const makeSingleQuery = (getDoc) => ({
    populate(spec) {
      const fields = Array.isArray(spec) ? spec : [spec];
      return Promise.resolve(attachPopulate(getDoc(), fields));
    },
    then: (resolve, reject) => Promise.resolve(getDoc()).then(resolve, reject),
  });

  const makeListQuery = (getDocs) => {
    let sortSpec = null;
    let skipN = 0;
    let limitN = Infinity;

    const execute = () => {
      let arr = [...getDocs()];
      if (sortSpec) {
        const [[field, dir]] = Object.entries(sortSpec);
        arr.sort((a, b) => {
          const va = a[field];
          const vb = b[field];
          if (typeof va === 'string' && typeof vb === 'string') {
            return va.localeCompare(vb) * dir;
          }
          return ((va || 0) - (vb || 0)) * dir;
        });
      }
      return arr.slice(skipN, skipN + limitN);
    };

    const q = {
      select() {
        return q;
      },
      sort(spec) {
        sortSpec = spec;
        return q;
      },
      skip(n) {
        skipN = n;
        return q;
      },
      limit(n) {
        limitN = n;
        return q;
      },
      populate(spec) {
        const fields = Array.isArray(spec) ? spec : [spec];
        return Promise.resolve(execute().map((d) => attachPopulate(d, fields)));
      },
      then: (resolve, reject) => Promise.resolve(execute()).then(resolve, reject),
    };
    return q;
  };

  vi.spyOn(Counter, 'findOneAndUpdate').mockImplementation(async () => {
    ticketSeq += 1;
    return { _id: 'ticketNumber', seq: ticketSeq };
  });

  vi.spyOn(User, 'findById').mockImplementation((id) =>
    makeSingleQuery(() => users.get(String(id)) || null)
  );
  vi.spyOn(User, 'find').mockImplementation((filter) =>
    makeListQuery(() => [...users.values()].filter((u) => matchesFilter(u, filter)))
  );
  vi.spyOn(User, 'findOne').mockImplementation(({ email }) =>
    makeSingleQuery(() => [...users.values()].find((u) => u.email === email) || null)
  );
  vi.spyOn(Client, 'findById').mockImplementation((id) =>
    makeSingleQuery(() => clients.get(String(id)) || null)
  );
  vi.spyOn(Client, 'find').mockImplementation((filter) =>
    makeListQuery(() => [...clients.values()].filter((c) => matchesFilter(c, filter)))
  );
  vi.spyOn(Category, 'findById').mockImplementation((id) =>
    makeSingleQuery(() => categories.get(String(id)) || null)
  );
  vi.spyOn(Category, 'find').mockImplementation((filter) =>
    makeListQuery(() => [...categories.values()].filter((c) => matchesFilter(c, filter)))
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

  vi.spyOn(Ticket, 'findById').mockImplementation((id) =>
    makeSingleQuery(() => tickets.get(String(id)) || null)
  );

  vi.spyOn(Ticket, 'find').mockImplementation((filter) =>
    makeListQuery(() => [...tickets.values()].filter((t) => matchesFilter(t, filter)))
  );

  vi.spyOn(Ticket, 'countDocuments').mockImplementation(
    async (filter) => [...tickets.values()].filter((t) => matchesFilter(t, filter)).length
  );

  vi.spyOn(Message, 'create').mockImplementation(async (data) => {
    const now = new Date();
    const doc = new Message({ ...data, createdAt: now, updatedAt: now });
    messages.set(doc.id, doc);
    return doc;
  });

  vi.spyOn(Message, 'findById').mockImplementation((id) =>
    makeSingleQuery(() => messages.get(String(id)) || null)
  );

  vi.spyOn(Message, 'find').mockImplementation((filter) =>
    makeListQuery(() => [...messages.values()].filter((m) => matchesFilter(m, filter)))
  );

  vi.spyOn(Notification, 'create').mockImplementation(async (data) => new Notification(data));

  vi.spyOn(TicketEvent, 'create').mockImplementation(async (data) => {
    const now = new Date();
    const doc = new TicketEvent({ ...data, createdAt: now, updatedAt: now });
    events.set(doc.id, doc);
    return doc;
  });

  vi.spyOn(TicketEvent, 'insertMany').mockImplementation(async (items) =>
    items.map((item) => {
      const now = new Date();
      const doc = new TicketEvent({ ...item, createdAt: now, updatedAt: now });
      events.set(doc.id, doc);
      return doc;
    })
  );

  vi.spyOn(TicketEvent, 'find').mockImplementation((filter) =>
    makeListQuery(() => [...events.values()].filter((e) => matchesFilter(e, filter)))
  );

  return { users, clients, categories, tickets, messages, events };
}

async function createAuthedAgent(app, userDoc) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const csrfToken = csrfRes.body.csrfToken;
  const jwt = signAuthToken(userDoc);
  return { agent, csrfToken, cookie: `token=${jwt}; csrfToken=${csrfToken}` };
}

describe('Tickets API (Phase 2)', () => {
  let stores;
  let app;
  let agentOne;
  let agentTwo;
  let acmeClient;
  let techCategory;

  beforeEach(() => {
    vi.restoreAllMocks();
    stores = createInMemoryStores();

    const unlimited = createLoginRateLimiter({ windowMs: 60_000, max: 200 });
    app = createApp({ authRateLimiter: unlimited, ticketRateLimiter: unlimited });

    agentOne = new User({
      name: 'Agent One',
      email: 'agent1@example.com',
      passwordHash: 'hash',
      role: 'agent',
    });
    agentTwo = new User({
      name: 'Agent Two',
      email: 'agent2@example.com',
      passwordHash: 'hash',
      role: 'agent',
    });
    acmeClient = new Client({ name: 'Acme Corp', isActive: true });
    techCategory = new Category({
      name: 'Technical Support',
      subCategories: ['Bug / Error', 'Performance'],
    });

    stores.users.set(agentOne.id, agentOne);
    stores.users.set(agentTwo.id, agentTwo);
    stores.clients.set(acmeClient.id, acmeClient);
    stores.categories.set(techCategory.id, techCategory);
  });

  it('requires authentication and lookup endpoints return clients, categories, and agents', async () => {
    expect((await request(app).get('/api/tickets')).status).toBe(401);

    const staff = await createAuthedAgent(app, agentOne);
    const clientsRes = await request(app).get('/api/clients').set('Cookie', staff.cookie);
    expect(clientsRes.status).toBe(200);
    expect(clientsRes.body.clients[0].name).toBe('Acme Corp');

    const catsRes = await request(app).get('/api/categories').set('Cookie', staff.cookie);
    expect(catsRes.status).toBe(200);
    expect(catsRes.body.categories[0].subCategories).toEqual(['Bug / Error', 'Performance']);

    const agentsRes = await request(app).get('/api/agents').set('Cookie', staff.cookie);
    expect(agentsRes.status).toBe(200);
    expect(agentsRes.body.agents.length).toBeGreaterThanOrEqual(2);
  });

  it('auto-assigns created ticket to creator with sequential ticketNumber and supports filters/ID search', async () => {
    const staff1 = await createAuthedAgent(app, agentOne);
    const staff2 = await createAuthedAgent(app, agentTwo);

    const createA = await request(app)
      .post('/api/tickets')
      .set('Cookie', staff1.cookie)
      .set('X-CSRF-Token', staff1.csrfToken)
      .send({
        subject: 'Invoice missing PDF',
        description: 'When downloading invoice it returns a blank page.',
        priority: 'high',
        customerDetails: {
          name: 'Jane Caller',
          number: '+1-555-0199',
          email: 'jane@acme.com',
          clientId: acmeClient.id,
          isAnonymousClient: false,
        },
      });

    expect(createA.status).toBe(201);
    expect(createA.body.ticket.ticketNumber).toBe('TKT-0001');
    expect(createA.body.ticket.assigneeId.id).toBe(agentOne.id);
    expect(createA.body.ticket.assignedById.id).toBe(agentOne.id);

    const createB = await request(app)
      .post('/api/tickets')
      .set('Cookie', staff2.cookie)
      .set('X-CSRF-Token', staff2.csrfToken)
      .send({
        subject: 'Password reset link expired',
        description: 'The reset link expires in 5 seconds.',
        customerDetails: {
          name: 'Anon Caller',
          number: '+1-555-0122',
          email: 'anon@example.com',
          isAnonymousClient: true,
        },
      });
    expect(createB.body.ticket.ticketNumber).toBe('TKT-0002');

    // Filter by assignee
    const agentOneList = await request(app)
      .get(`/api/tickets?assignee=${agentOne.id}`)
      .set('Cookie', staff1.cookie);
    expect(agentOneList.body.tickets).toHaveLength(1);
    expect(agentOneList.body.tickets[0].ticketNumber).toBe('TKT-0001');

    // Filter by client (Acme Corp vs anonymous)
    const acmeList = await request(app)
      .get(`/api/tickets?client=${acmeClient.id}`)
      .set('Cookie', staff1.cookie);
    expect(acmeList.body.tickets).toHaveLength(1);

    const anonList = await request(app)
      .get('/api/tickets?client=anonymous')
      .set('Cookie', staff1.cookie);
    expect(anonList.body.tickets).toHaveLength(1);
    expect(anonList.body.tickets[0].ticketNumber).toBe('TKT-0002');

    // Filter by dateRange & search by Ticket ID
    const idSearch = await request(app)
      .get('/api/tickets?q=TKT-0002&dateRange=today')
      .set('Cookie', staff1.cookie);
    expect(idSearch.status).toBe(200);
    expect(idSearch.body.tickets).toHaveLength(1);
    expect(idSearch.body.tickets[0].ticketNumber).toBe('TKT-0002');

    // Yesterday filter excludes today's tickets; custom range for today includes them
    const yesterdayList = await request(app)
      .get('/api/tickets?dateRange=yesterday')
      .set('Cookie', staff1.cookie);
    expect(yesterdayList.status).toBe(200);
    expect(yesterdayList.body.tickets).toHaveLength(0);

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const customList = await request(app)
      .get(`/api/tickets?dateRange=custom&startDate=${todayStr}&endDate=${todayStr}`)
      .set('Cookie', staff1.cookie);
    expect(customList.status).toBe(200);
    expect(customList.body.tickets).toHaveLength(2);
  });

  it('restricts updates and assignment requests to the ticket holder, requires rejection notes, and logs structured conversation entries', async () => {
    const staff1 = await createAuthedAgent(app, agentOne);
    const staff2 = await createAuthedAgent(app, agentTwo);

    const created = await request(app)
      .post('/api/tickets')
      .set('Cookie', staff1.cookie)
      .set('X-CSRF-Token', staff1.csrfToken)
      .send({
        subject: 'Handoff ticket',
        description: 'Needs another agent to investigate.',
        customerDetails: {
          name: 'Caller',
          number: '555-3333',
          email: 'caller@example.com',
          isAnonymousClient: true,
        },
      });
    const ticketId = created.body.ticket.id;

    // Non-holder (Agent Two) cannot update ticket or request assignment
    const nonHolderPatch = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Cookie', staff2.cookie)
      .set('X-CSRF-Token', staff2.csrfToken)
      .send({ priority: 'urgent' });
    expect(nonHolderPatch.status).toBe(403);

    const nonHolderAssignReq = await request(app)
      .post(`/api/tickets/${ticketId}/assign-request`)
      .set('Cookie', staff2.cookie)
      .set('X-CSRF-Token', staff2.csrfToken)
      .send({ toAgentId: agentOne.id, note: 'Trying to reassign someone else ticket' });
    expect(nonHolderAssignReq.status).toBe(403);

    // Direct assignment via PATCH is disabled even for ticket holder
    const directPatch = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Cookie', staff1.cookie)
      .set('X-CSRF-Token', staff1.csrfToken)
      .send({ assigneeId: agentTwo.id });
    expect(directPatch.status).toBe(400);

    // Ticket holder sends assignment request with note
    const reqRes = await request(app)
      .post(`/api/tickets/${ticketId}/assign-request`)
      .set('Cookie', staff1.cookie)
      .set('X-CSRF-Token', staff1.csrfToken)
      .send({ toAgentId: agentTwo.id, note: 'Escalating to billing specialist.' });
    expect(reqRes.status).toBe(201);
    expect(reqRes.body.ticket.assignmentRequest.status).toBe('pending');

    // Rejecting without a note fails validation
    const rejectWithoutNote = await request(app)
      .post(`/api/tickets/${ticketId}/assign-request/respond`)
      .set('Cookie', staff2.cookie)
      .set('X-CSRF-Token', staff2.csrfToken)
      .send({ decision: 'reject', note: '' });
    expect(rejectWithoutNote.status).toBe(400);

    // Agent Two rejects with a note -> assignee stays Agent One
    const rejectRes = await request(app)
      .post(`/api/tickets/${ticketId}/assign-request/respond`)
      .set('Cookie', staff2.cookie)
      .set('X-CSRF-Token', staff2.csrfToken)
      .send({ decision: 'reject', note: 'In a meeting right now' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.ticket.assignmentRequest.status).toBe('rejected');
    expect(rejectRes.body.ticket.assigneeId.id).toBe(agentOne.id);

    // Agent One sends another request -> Agent Two accepts -> assignee becomes Agent Two, status moves new -> open
    await request(app)
      .post(`/api/tickets/${ticketId}/assign-request`)
      .set('Cookie', staff1.cookie)
      .set('X-CSRF-Token', staff1.csrfToken)
      .send({ toAgentId: agentTwo.id, note: 'Please pick up after lunch.' });

    const acceptRes = await request(app)
      .post(`/api/tickets/${ticketId}/assign-request/respond`)
      .set('Cookie', staff2.cookie)
      .set('X-CSRF-Token', staff2.csrfToken)
      .send({ decision: 'accept', note: 'Taking over now' });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.ticket.ticketNumber).toBe(created.body.ticket.ticketNumber);
    expect(acceptRes.body.ticket.assigneeId.id).toBe(agentTwo.id);
    expect(acceptRes.body.ticket.status).toBe('open');

    // Conversation contains structured headings & descriptions for assigning and rejecting
    const msgsRes = await request(app)
      .get(`/api/tickets/${ticketId}/messages`)
      .set('Cookie', staff2.cookie);
    const kinds = msgsRes.body.messages.map((m) => m.kind);
    expect(kinds).toContain('assignment_request');
    expect(kinds).toContain('assignment_rejected');
    expect(kinds).toContain('assignment_accepted');
    const rejMsg = msgsRes.body.messages.find((m) => m.kind === 'assignment_rejected');
    expect(rejMsg.heading).toContain('Assignment Rejected');
    expect(rejMsg.body).toBe('In a meeting right now');
  });

  it('requires mandatory Issue section (category, subCategory, rca) to resolve or close', async () => {
    const staff = await createAuthedAgent(app, agentOne);

    const created = await request(app)
      .post('/api/tickets')
      .set('Cookie', staff.cookie)
      .set('X-CSRF-Token', staff.csrfToken)
      .send({
        subject: 'API timeout on sync',
        description: 'Sync job times out after 30s.',
        customerDetails: {
          name: 'External User',
          number: '555-1234',
          email: 'ext@example.com',
          isAnonymousClient: true,
        },
      });
    const ticketId = created.body.ticket.id;

    const failResolve = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Cookie', staff.cookie)
      .set('X-CSRF-Token', staff.csrfToken)
      .send({ status: 'resolved' });
    expect(failResolve.status).toBe(400);
    expect(failResolve.body.error.code).toBe('ISSUE_SECTION_REQUIRED');

    // Fill Issue section, but still cannot resolve without sending customer email
    const failNoEmail = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Cookie', staff.cookie)
      .set('X-CSRF-Token', staff.csrfToken)
      .send({
        categoryId: techCategory.id,
        subCategory: 'Performance',
        rca: 'Database query lacked an index on tenant_id; added index.',
        status: 'resolved',
      });
    expect(failNoEmail.status).toBe(400);
    expect(failNoEmail.body.error.code).toBe('CUSTOMER_EMAIL_REQUIRED');

    // Save Issue section, then send customer email & mark resolved
    await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Cookie', staff.cookie)
      .set('X-CSRF-Token', staff.csrfToken)
      .send({
        categoryId: techCategory.id,
        subCategory: 'Performance',
        rca: 'Database query lacked an index on tenant_id; added index.',
      });

    const sendAndResolve = await request(app)
      .post(`/api/tickets/${ticketId}/send-email`)
      .set('Cookie', staff.cookie)
      .set('X-CSRF-Token', staff.csrfToken)
      .send({
        to: 'ext@example.com',
        subject: 'Resolved: API timeout on sync',
        body: 'We added the missing database index and verified the fix.',
        templateId: 'resolution',
        markResolved: true,
      });

    expect(sendAndResolve.status).toBe(201);
    expect(sendAndResolve.body.ticket.status).toBe('resolved');
    expect(sendAndResolve.body.ticket.customerEmailSentAt).toBeTruthy();
  });

  it('allows any agent to add notes with downloadable image attachments and locks closed tickets', async () => {
    const staff1 = await createAuthedAgent(app, agentOne);
    const staff2 = await createAuthedAgent(app, agentTwo);

    const created = await request(app)
      .post('/api/tickets')
      .set('Cookie', staff1.cookie)
      .set('X-CSRF-Token', staff1.csrfToken)
      .send({
        subject: 'Export CSV stalls',
        description: 'Large exports never finish downloading.',
        customerDetails: {
          name: 'Jane Caller',
          number: '555-9999',
          email: 'jane@acme.com',
          clientId: acmeClient.id,
        },
        categoryId: techCategory.id,
        subCategory: 'Bug / Error',
        rca: 'Stream buffer overflow on >50k rows.',
      });
    const ticketId = created.body.ticket.id;

    // Another agent (not holding the ticket) can still add a note with an attached image
    const noteWithImage = await request(app)
      .post(`/api/tickets/${ticketId}/messages`)
      .set('Cookie', staff2.cookie)
      .set('X-CSRF-Token', staff2.csrfToken)
      .send({
        body: 'Attached log screenshot for investigation.',
        attachments: [
          {
            name: 'trace.png',
            mimeType: 'image/png',
            size: 120,
            dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
          },
        ],
      });
    expect(noteWithImage.status).toBe(201);
    expect(noteWithImage.body.message.attachments).toHaveLength(1);
    expect(noteWithImage.body.message.attachments[0].name).toBe('trace.png');
    // Non-owner adding a note keeps ticket status 'new'
    expect(noteWithImage.body.ticketStatus).toBe('new');

    // Ticket owner adds a note -> moves new -> open
    const ownerNote = await request(app)
      .post(`/api/tickets/${ticketId}/messages`)
      .set('Cookie', staff1.cookie)
      .set('X-CSRF-Token', staff1.csrfToken)
      .send({ body: 'We are looking into your export issue now.' });
    expect(ownerNote.status).toBe(201);
    expect(ownerNote.body.ticketStatus).toBe('open');

    // Send customer email first, then close ticket -> closed tickets accept no notes
    await request(app)
      .post(`/api/tickets/${ticketId}/send-email`)
      .set('Cookie', staff1.cookie)
      .set('X-CSRF-Token', staff1.csrfToken)
      .send({
        to: 'jane@acme.com',
        subject: 'Resolved: Export CSV stalls',
        body: 'Stream buffer size increased and verified.',
        templateId: 'resolution',
      });

    await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Cookie', staff1.cookie)
      .set('X-CSRF-Token', staff1.csrfToken)
      .send({ status: 'closed' });

    const replyOnClosed = await request(app)
      .post(`/api/tickets/${ticketId}/messages`)
      .set('Cookie', staff1.cookie)
      .set('X-CSRF-Token', staff1.csrfToken)
      .send({ body: 'One more thing' });
    expect(replyOnClosed.status).toBe(400);
    expect(replyOnClosed.body.error.code).toBe('TICKET_CLOSED');
  });
});
