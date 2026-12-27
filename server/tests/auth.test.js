import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createLoginRateLimiter } from '../src/middleware/rateLimit.js';
import { User } from '../src/models/User.js';

function createInMemoryUserStore() {
  const users = new Map();

  function makeQuery(doc) {
    return {
      select: async () => doc,
      then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
    };
  }

  vi.spyOn(User, 'findOne').mockImplementation(({ email }) => {
    const found = [...users.values()].find((u) => u.email === email) || null;
    return makeQuery(found);
  });

  vi.spyOn(User, 'findById').mockImplementation((id) => {
    const found = users.get(String(id)) || null;
    return makeQuery(found);
  });

  vi.spyOn(User, 'create').mockImplementation(async (data) => {
    const doc = new User(data);
    doc.save = async () => doc;
    users.set(doc.id, doc);
    return doc;
  });

  return users;
}

async function getCsrf(agent) {
  const res = await agent.get('/api/auth/csrf');
  expect(res.status).toBe(200);
  expect(res.body.csrfToken).toBeTypeOf('string');
  return res.body.csrfToken;
}

describe('Auth API', () => {
  let users;
  let app;

  beforeEach(() => {
    vi.restoreAllMocks();
    users = createInMemoryUserStore();
    app = createApp({
      authRateLimiter: createLoginRateLimiter({ windowMs: 60_000, max: 50 }),
    });
  });

  it('responds to GET /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, status: 'up' });
  });

  it('rejects mutating requests without a valid CSRF token', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'alice@example.com', password: 'Password123!' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('registers an agent, sets httpOnly cookie, and ignores injected admin role', async () => {
    const agent = request.agent(app);
    const csrfToken = await getCsrf(agent);

    const res = await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Alice Agent',
        email: 'Alice@Example.com',
        password: 'Password123!',
        role: 'admin',
      });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('alice@example.com');
    expect(res.body.user.role).toBe('agent');
    expect(res.body.user.passwordHash).toBeUndefined();

    const setCookieHeader = res.headers['set-cookie']?.join('; ') || '';
    expect(setCookieHeader).toContain('token=');
    expect(setCookieHeader).toContain('HttpOnly');

    // Duplicate registration should return 409
    const dupRes = await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Alice Two',
        email: 'alice@example.com',
        password: 'Password123!',
      });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('EMAIL_EXISTS');
  });

  it('validates register input with Zod', async () => {
    const agent = request.agent(app);
    const csrfToken = await getCsrf(agent);

    const res = await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'A', email: 'not-an-email', password: '123' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(3);
  });

  it('logs in, hydrates /me, and logs out', async () => {
    const agent = request.agent(app);
    const csrfToken = await getCsrf(agent);

    await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Bob User',
        email: 'bob@example.com',
        password: 'Password123!',
      });

    // Logout first
    const logoutRes = await agent
      .post('/api/auth/logout')
      .set('X-CSRF-Token', csrfToken);
    expect(logoutRes.status).toBe(200);

    const unauthMe = await agent.get('/api/auth/me');
    expect(unauthMe.status).toBe(401);

    // Wrong password
    const badLogin = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'bob@example.com', password: 'WrongPassword' });
    expect(badLogin.status).toBe(401);

    // Correct login
    const loginRes = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'bob@example.com', password: 'Password123!' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe('bob@example.com');
    expect(loginRes.body.user.passwordHash).toBeUndefined();

    // Hydrate /me
    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('bob@example.com');
  });

  it('blocks deactivated accounts on login and /me', async () => {
    const agent = request.agent(app);
    const csrfToken = await getCsrf(agent);

    const regRes = await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Inactive User',
        email: 'inactive@example.com',
        password: 'Password123!',
      });

    const userDoc = users.get(regRes.body.user.id);
    userDoc.isActive = false;

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(403);
    expect(meRes.body.error.code).toBe('ACCOUNT_INACTIVE');

    const loginRes = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'inactive@example.com', password: 'Password123!' });
    expect(loginRes.status).toBe(403);
    expect(loginRes.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('enforces rate limiting on auth endpoints', async () => {
    const limitedApp = createApp({
      authRateLimiter: createLoginRateLimiter({ windowMs: 60_000, max: 2 }),
    });
    const agent = request.agent(limitedApp);
    const csrfToken = await getCsrf(agent);

    await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'nobody@example.com', password: 'Password123!' });

    await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'nobody@example.com', password: 'Password123!' });

    const thirdRes = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'nobody@example.com', password: 'Password123!' });

    expect(thirdRes.status).toBe(429);
    expect(thirdRes.body.error.code).toBe('RATE_LIMITED');
  });

  it('updates agent availability status and timestamp via PATCH /api/auth/availability', async () => {
    const agent = request.agent(app);
    const csrfToken = await getCsrf(agent);

    await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Break Agent',
        email: 'break@example.com',
        password: 'Password123!',
      });

    const res = await agent
      .patch('/api/auth/availability')
      .set('X-CSRF-Token', csrfToken)
      .send({ availabilityStatus: 'lunch' });

    expect(res.status).toBe(200);
    expect(res.body.user.availabilityStatus).toBe('lunch');
    expect(res.body.user.statusChangedAt).toBeTruthy();

    const invalidRes = await agent
      .patch('/api/auth/availability')
      .set('X-CSRF-Token', csrfToken)
      .send({ availabilityStatus: 'invalid_status' });
    expect(invalidRes.status).toBe(400);
  });
});
