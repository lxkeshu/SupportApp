import 'dotenv/config';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { Category } from '../src/models/Category.js';
import { Client } from '../src/models/Client.js';
import { User } from '../src/models/User.js';
import { hashPassword } from '../src/services/auth.js';

export async function seedAdmin({
  name = env.seedAdminName,
  email = env.seedAdminEmail,
  password = env.seedAdminPassword,
} = {}) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });

  if (existing) {
    if (existing.role !== 'admin') {
      existing.role = 'admin';
      existing.isActive = true;
      await existing.save();
      return { action: 'promoted', user: existing.toJSON() };
    }
    return { action: 'skipped', user: existing.toJSON() };
  }

  const passwordHash = await hashPassword(password);
  const admin = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'admin',
    isActive: true,
  });

  return { action: 'created', user: admin.toJSON() };
}

const DEFAULT_CATEGORIES = [
  {
    name: 'Technical Support',
    subCategories: ['Bug / Error', 'Performance', 'Integration / API', 'Configuration'],
  },
  {
    name: 'Billing & Payments',
    subCategories: ['Invoice', 'Refund', 'Subscription Plan', 'Payment Failed'],
  },
  {
    name: 'Account Management',
    subCategories: ['Login / SSO', 'Permissions / Roles', 'Password Reset', 'Onboarding'],
  },
  {
    name: 'Feature Request',
    subCategories: ['UI / UX', 'Reporting', 'Automation', 'Other'],
  },
];

const DEFAULT_CLIENTS = [
  { name: 'Acme Corp' },
  { name: 'Globex Industries' },
  { name: 'Initech Solutions' },
  { name: 'Umbrella Systems' },
];

export async function seedCategories() {
  const results = [];
  for (const cat of DEFAULT_CATEGORIES) {
    const existing = await Category.findOne({ name: cat.name });
    if (existing) {
      if (!existing.subCategories || existing.subCategories.length === 0) {
        existing.subCategories = cat.subCategories;
        await existing.save();
        results.push({ action: 'updated', name: cat.name });
      } else {
        results.push({ action: 'skipped', name: cat.name });
      }
    } else {
      const created = await Category.create(cat);
      results.push({ action: 'created', name: created.name });
    }
  }
  return results;
}

export async function seedClients() {
  const results = [];
  for (const client of DEFAULT_CLIENTS) {
    const existing = await Client.findOne({ name: client.name });
    if (existing) {
      results.push({ action: 'skipped', name: client.name });
    } else {
      const created = await Client.create({ name: client.name, isActive: true });
      results.push({ action: 'created', name: created.name });
    }
  }
  return results;
}

// Run directly when invoked via CLI: `node scripts/seed.js`
const isDirectRun =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectRun) {
  if (!env.mongodbUri) {
    console.error('MONGODB_URI is required to run seed.');
    process.exit(1);
  }

  connectDB(env.mongodbUri)
    .then(async () => {
      const adminResult = await seedAdmin();
      console.log(`Admin seed ${adminResult.action}: ${adminResult.user.email} (${adminResult.user.role})`);

      const catResults = await seedCategories();
      for (const r of catResults) {
        console.log(`Category seed ${r.action}: ${r.name}`);
      }

      const clientResults = await seedClients();
      for (const r of clientResults) {
        console.log(`Client seed ${r.action}: ${r.name}`);
      }
    })
    .catch((err) => {
      console.error('Seed failed:', err.message);
      process.exitCode = 1;
    })
    .finally(() => disconnectDB());
}
