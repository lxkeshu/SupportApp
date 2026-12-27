import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createLoginRateLimiter } from '../src/middleware/rateLimit.js';
import { Category } from '../src/models/Category.js';
import { Client } from '../src/models/Client.js';
import { Ticket } from '../src/models/Ticket.js';
import { BREAK_LIMIT_MINUTES, User } from '../src/models/User.js';
import { signAuthToken } from '../src/services/auth.js';

function createAdminTestStores() {
  const users = new Map();
  const categories = new Map();
  const clients = new Map();
  const tickets = new Map();

  const matchesFilter = (doc, filter = {}) => {
    for (const [key, val] of Object.entries(filter)) {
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

  vi.spyOn(User, 'findById').mockImplementation(async (id) => users.get(String(id)) || null);
  vi.spyOn(User, 'find').mockImplementation((filter) =>
    makeListQuery(() => [...users.values()].filter((u) => matchesFilter(u, filter)))
  );

  vi.spyOn(Category, 'find').mockImplementation(() => makeListQuery(() => [...categories.values()]));
  vi.spyOn(Category, 'findById').mockImplementation(async (id) => categories.get(String(id)) || null);
  vi.spyOn(Category, 'create').mockImplementation(async (data) => {
    const doc = new Category(data);
    doc.save = async () => doc;
    doc.deleteOne = async () => {
      categories.delete(doc.id);
    };
    categories.set(doc.id, doc);
    return doc;
  });

  vi.spyOn(Client, 'find').mockImplementation(() => makeListQuery(() => [...clients.values()]));
  vi.spyOn(Client, 'findById').mockImplementation(async (id) => clients.get(String(id)) || null);
  vi.spyOn(Client, 'create').mockImplementation(async (data) => {
    const doc = new Client(data);
    doc.save = async () => doc;
    clients.set(doc.id, doc);
    return doc;
  });

  vi.spyOn(Ticket, 'find').mockImplementation(() => makeListQuery(() => [...tickets.values()]));

  return { users, categories, clients, tickets };
}

async function authHeaders(app, userDoc) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const csrfToken = csrfRes.body.csrfToken;
  const jwt = signAuthToken(userDoc);
  return { csrfToken, cookie: `token=${jwt}; csrfToken=${csrfToken}` };
}

describe('Admin API & Break Limits', () => {
  let stores;
  let app;
  let adminUser;
  let agentUser;

  beforeEach(() => {
    vi.restoreAllMocks();
    stores = createAdminTestStores();
    const unlimited = createLoginRateLimiter({ windowMs: 60_000, max: 200 });
    app = createApp({ authRateLimiter: unlimited, ticketRateLimiter: unlimited });

    adminUser = new User({
      name: 'Admin User',
      email: 'admin@example.com',
      passwordHash: 'hash',
      role: 'admin',
    });
    agentUser = new User({
      name: 'Break Agent',
      email: 'agent@example.com',
      passwordHash: 'hash',
      role: 'agent',
      availabilityStatus: 'short_break',
      lastSeenAt: new Date(),
    });

    stores.users.set(adminUser.id, adminUser);
    stores.users.set(agentUser.id, agentUser);
  });

  it('defines exact break duration limits', () => {
    expect(BREAK_LIMIT_MINUTES).toEqual({
      available: null,
      short_break: 15,
      lunch: 45,
      bio_break: 5,
      training: null,
      team_meeting: null,
      offline: null,
    });
  });

  it('blocks agents from accessing admin endpoints', async () => {
    const ag = await authHeaders(app, agentUser);
    expect((await request(app).get('/api/admin/categories').set('Cookie', ag.cookie)).status).toBe(
      403
    );
    expect((await request(app).get('/api/admin/agents').set('Cookie', ag.cookie)).status).toBe(403);
    expect((await request(app).get('/api/admin/insights').set('Cookie', ag.cookie)).status).toBe(
      403
    );
  });

  it('allows admin to configure categories, sub-categories, and clients', async () => {
    const adm = await authHeaders(app, adminUser);

    const catRes = await request(app)
      .post('/api/admin/categories')
      .set('Cookie', adm.cookie)
      .set('X-CSRF-Token', adm.csrfToken)
      .send({ name: 'Security', subCategories: ['SSO', 'Permissions'] });
    expect(catRes.status).toBe(201);
    expect(catRes.body.category.subCategories).toEqual(['SSO', 'Permissions']);

    const patchCat = await request(app)
      .patch(`/api/admin/categories/${catRes.body.category.id}`)
      .set('Cookie', adm.cookie)
      .set('X-CSRF-Token', adm.csrfToken)
      .send({ subCategories: ['SSO', 'Permissions', '2FA'] });
    expect(patchCat.status).toBe(200);
    expect(patchCat.body.category.subCategories).toHaveLength(3);

    const clientRes = await request(app)
      .post('/api/admin/clients')
      .set('Cookie', adm.cookie)
      .set('X-CSRF-Token', adm.csrfToken)
      .send({ name: 'Stark Industries' });
    expect(clientRes.status).toBe(201);
    expect(clientRes.body.client.isActive).toBe(true);
  });

  it('returns agent availability with break limits and organization insights', async () => {
    const adm = await authHeaders(app, adminUser);

    const t1 = new Ticket({
      ticketNumber: 'TKT-0001',
      subject: 'Resolved issue',
      description: 'Fixed it',
      status: 'resolved',
      priority: 'high',
      createdById: agentUser._id,
      assigneeId: agentUser._id,
      customerDetails: {
        name: 'John',
        number: '555-0001',
        email: 'john@acme.com',
        isAnonymousClient: true,
      },
      reviews: { g2: 'https://g2.com/r/1' },
    });
    stores.tickets.set(t1.id, t1);

    const agentsRes = await request(app).get('/api/admin/agents').set('Cookie', adm.cookie);
    expect(agentsRes.status).toBe(200);
    expect(agentsRes.body.agents[0].isOnline).toBe(true);
    expect(agentsRes.body.agents[0].availabilityStatus).toBe('short_break');
    expect(agentsRes.body.agents[0].breakLimitMinutes).toBe(15);

    // Stale lastSeenAt -> shown as offline in real time
    agentUser.lastSeenAt = new Date(Date.now() - 2 * 60 * 1000);
    const staleAgentsRes = await request(app).get('/api/admin/agents').set('Cookie', adm.cookie);
    expect(staleAgentsRes.body.agents[0].isOnline).toBe(false);
    expect(staleAgentsRes.body.agents[0].availabilityStatus).toBe('offline');

    const insightsRes = await request(app).get('/api/admin/insights').set('Cookie', adm.cookie);
    expect(insightsRes.status).toBe(200);
    expect(insightsRes.body.tickets.total).toBe(1);
    expect(insightsRes.body.reviews.total).toBe(1);
    expect(insightsRes.body.agentPerformance[0].resolvedCount).toBe(1);
    expect(insightsRes.body.agentPerformance[0].resolutionRate).toBe(100);
  });
});
