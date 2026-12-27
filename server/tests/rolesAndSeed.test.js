import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seedAdmin } from '../scripts/seed.js';
import { requireAuth } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errors.js';
import { requireRole } from '../src/middleware/roles.js';
import { User } from '../src/models/User.js';
import { signAuthToken } from '../src/services/auth.js';

describe('Role authorization middleware', () => {
  let users;

  beforeEach(() => {
    vi.restoreAllMocks();
    users = new Map();
    vi.spyOn(User, 'findById').mockImplementation(async (id) => users.get(String(id)) || null);
  });

  function buildRoleTestApp() {
    const app = express();
    app.use(cookieParser());
    app.get('/admin-only', requireAuth, requireRole('admin'), (req, res) => {
      res.json({ ok: true, role: req.user.role });
    });
    app.get('/staff-only', requireAuth, requireRole('agent', 'admin'), (req, res) => {
      res.json({ ok: true, role: req.user.role });
    });
    app.use(errorHandler);
    return app;
  }

  it('enforces role boundaries on protected routes', async () => {
    const app = buildRoleTestApp();

    const agentUser = new User({
      name: 'Agent',
      email: 'agent@example.com',
      passwordHash: 'hash',
      role: 'agent',
    });
    const admin = new User({
      name: 'Admin',
      email: 'admin@example.com',
      passwordHash: 'hash',
      role: 'admin',
    });

    users.set(agentUser.id, agentUser);
    users.set(admin.id, admin);

    const agentToken = signAuthToken(agentUser);
    const adminToken = signAuthToken(admin);

    // Unauthenticated -> 401
    expect((await request(app).get('/admin-only')).status).toBe(401);

    // Agent -> 200 on staff, 403 on admin
    expect(
      (await request(app).get('/staff-only').set('Cookie', `token=${agentToken}`)).status
    ).toBe(200);
    expect(
      (await request(app).get('/admin-only').set('Cookie', `token=${agentToken}`)).status
    ).toBe(403);

    // Admin -> 200 on both
    expect(
      (await request(app).get('/staff-only').set('Cookie', `token=${adminToken}`)).status
    ).toBe(200);
    expect(
      (await request(app).get('/admin-only').set('Cookie', `token=${adminToken}`)).status
    ).toBe(200);
  });
});

describe('Admin seed script', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('creates admin on first run and skips on second run', async () => {
    let storedUser = null;

    vi.spyOn(User, 'findOne').mockImplementation(async () => storedUser);
    vi.spyOn(User, 'create').mockImplementation(async (data) => {
      storedUser = new User(data);
      return storedUser;
    });

    const first = await seedAdmin({
      name: 'Root Admin',
      email: 'Admin@SupportDesk.local',
      password: 'Password123!',
    });

    expect(first.action).toBe('created');
    expect(first.user.email).toBe('admin@supportdesk.local');
    expect(first.user.role).toBe('admin');

    const second = await seedAdmin({
      name: 'Root Admin',
      email: 'admin@supportdesk.local',
      password: 'Password123!',
    });

    expect(second.action).toBe('skipped');
  });

  it('promotes an existing non-admin agent account when seeded', async () => {
    const existing = new User({
      name: 'Existing',
      email: 'admin@supportdesk.local',
      passwordHash: 'hash',
      role: 'agent',
      isActive: false,
    });
    existing.save = vi.fn().mockResolvedValue(existing);

    vi.spyOn(User, 'findOne').mockResolvedValue(existing);

    const result = await seedAdmin({
      email: 'admin@supportdesk.local',
    });

    expect(result.action).toBe('promoted');
    expect(existing.role).toBe('admin');
    expect(existing.isActive).toBe(true);
    expect(existing.save).toHaveBeenCalledOnce();
  });
});
