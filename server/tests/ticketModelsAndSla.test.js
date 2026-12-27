import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { Category } from '../src/models/Category.js';
import { Client } from '../src/models/Client.js';
import { Message } from '../src/models/Message.js';
import { TICKET_PRIORITIES, TICKET_STATUSES, Ticket } from '../src/models/Ticket.js';
import { TicketEvent } from '../src/models/TicketEvent.js';
import { computeFirstResponseDueAt } from '../src/services/sla.js';

describe('SLA service', () => {
  it('computes firstResponseDueAt in calendar hours by priority', () => {
    const base = new Date('2026-12-01T10:00:00.000Z');

    expect(computeFirstResponseDueAt('urgent', base).toISOString()).toBe('2026-12-01T11:00:00.000Z');
    expect(computeFirstResponseDueAt('high', base).toISOString()).toBe('2026-12-01T14:00:00.000Z');
    expect(computeFirstResponseDueAt('medium', base).toISOString()).toBe('2026-12-01T18:00:00.000Z');
    expect(computeFirstResponseDueAt('low', base).toISOString()).toBe('2026-12-02T10:00:00.000Z');
  });

  it('supports custom SLA hour overrides', () => {
    const base = new Date('2026-12-01T10:00:00.000Z');
    const custom = { urgent: 2, high: 6, medium: 12, low: 48 };
    expect(computeFirstResponseDueAt('urgent', base, custom).toISOString()).toBe(
      '2026-12-01T12:00:00.000Z'
    );
  });
});

describe('Ticket, Message, Category, Client, TicketEvent models', () => {
  it('exposes spec-aligned status and priority enums', () => {
    expect(TICKET_STATUSES).toEqual(['new', 'open', 'pending', 'resolved', 'closed']);
    expect(TICKET_PRIORITIES).toEqual(['low', 'medium', 'high', 'urgent']);
  });

  it('validates Ticket with customerDetails and strips internal keys in toJSON()', () => {
    const agentId = new mongoose.Types.ObjectId();
    const ticket = new Ticket({
      ticketNumber: 'TKT-0001',
      subject: 'Cannot login to portal',
      description: 'Getting 401 when signing in.',
      createdById: agentId,
      customerDetails: {
        name: 'Jane Doe',
        number: '+1-555-0100',
        email: 'jane@example.com',
        isAnonymousClient: true,
        clientName: 'Anonymous',
      },
    });

    expect(ticket.validateSync()).toBeUndefined();
    expect(ticket.status).toBe('new');
    expect(ticket.priority).toBe('medium');

    const json = ticket.toJSON();
    expect(json.id).toBeTypeOf('string');
    expect(json._id).toBeUndefined();
    expect(json.__v).toBeUndefined();
  });

  it('validates Message, TicketEvent, Category, and Client schemas', () => {
    const id = new mongoose.Types.ObjectId();
    const msg = new Message({ ticketId: id, authorId: id, body: 'Hello there' });
    expect(msg.validateSync()).toBeUndefined();
    expect(msg.kind).toBe('note');
    expect(msg.attachments).toEqual([]);

    const ev = new TicketEvent({
      ticketId: id,
      actorId: id,
      action: 'status_changed',
      oldValue: 'new',
      newValue: 'open',
    });
    expect(ev.validateSync()).toBeUndefined();

    const invalidEv = new TicketEvent({
      ticketId: id,
      actorId: id,
      action: 'deleted_something',
    });
    expect(invalidEv.validateSync()?.errors?.action).toBeDefined();

    const cat = new Category({ name: 'Billing', subCategories: ['Invoice', 'Refund'] });
    expect(cat.validateSync()).toBeUndefined();

    const client = new Client({ name: 'Acme Corp' });
    expect(client.validateSync()).toBeUndefined();
  });
});
