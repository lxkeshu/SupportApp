import { describe, expect, it } from 'vitest';
import { User } from '../src/models/User.js';
import { hashPassword, signAuthToken, verifyPassword } from '../src/services/auth.js';

describe('User model & auth service', () => {
  it('validates a valid agent user and normalizes email', () => {
    const user = new User({
      name: '  Alice Example  ',
      email: '  Alice@Example.COM ',
      passwordHash: 'hashed-value',
    });

    const err = user.validateSync();
    expect(err).toBeUndefined();
    expect(user.name).toBe('Alice Example');
    expect(user.email).toBe('alice@example.com');
    expect(user.role).toBe('agent');
    expect(user.isActive).toBe(true);
    expect(user.availabilityStatus).toBe('available');
    expect(user.statusChangedAt).toBeInstanceOf(Date);
  });

  it('rejects invalid availabilityStatus values', () => {
    const user = new User({
      name: 'Bob',
      email: 'bob@example.com',
      passwordHash: 'hash',
      availabilityStatus: 'vacation',
    });
    expect(user.validateSync()?.errors?.availabilityStatus).toBeDefined();
  });

  it('rejects invalid roles (including customer) and missing required fields', () => {
    const invalidRoleUser = new User({
      name: 'Bob',
      email: 'bob@example.com',
      passwordHash: 'hash',
      role: 'customer',
    });
    expect(invalidRoleUser.validateSync()?.errors?.role).toBeDefined();

    const missingFieldsUser = new User({});
    const missingErr = missingFieldsUser.validateSync();
    expect(missingErr?.errors?.name).toBeDefined();
    expect(missingErr?.errors?.email).toBeDefined();
    expect(missingErr?.errors?.passwordHash).toBeDefined();
  });

  it('strips passwordHash and __v in toJSON()', () => {
    const user = new User({
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: 'secret-hash',
      role: 'agent',
    });

    const json = user.toJSON();
    expect(json.id).toBeTypeOf('string');
    expect(json._id).toBeUndefined();
    expect(json.__v).toBeUndefined();
    expect(json.passwordHash).toBeUndefined();
    expect(json.role).toBe('agent');
  });

  it('hashes and verifies passwords and signs JWT', async () => {
    const hash = await hashPassword('StrongPass123!');
    expect(hash).not.toBe('StrongPass123!');
    expect(await verifyPassword('StrongPass123!', hash)).toBe(true);
    expect(await verifyPassword('WrongPass', hash)).toBe(false);

    const user = new User({
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: hash,
      role: 'agent',
    });
    const token = signAuthToken(user);
    expect(token.split('.')).toHaveLength(3);
  });
});
