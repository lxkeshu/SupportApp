import { AppError } from '../middleware/errors.js';
import { Category } from '../models/Category.js';
import { Client } from '../models/Client.js';
import { getNextCounterValue, getNextTicketNumber } from '../models/Counter.js';
import { Message } from '../models/Message.js';
import { Notification } from '../models/Notification.js';
import { Ticket } from '../models/Ticket.js';
import { TicketEvent } from '../models/TicketEvent.js';
import { User } from '../models/User.js';
import { parseEmailAddress, sendEmailViaSendGrid } from './email.js';
import { fetchAndParseUnreadGmail } from './gmail.js';
import { computeFirstResponseDueAt } from './sla.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export function extractId(value) {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') return value.toHexString();
    if (typeof value.id === 'string') return value.id;
    if (value._id) return extractId(value._id);
  }
  return String(value);
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getDateRangeBounds({ dateRange, startDate, endDate, now = new Date() }) {
  if (dateRange === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return { $gte: start };
  }
  if (dateRange === 'yesterday') {
    const start = new Date(now);
    start.setDate(start.getDate() - 1);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setDate(end.getDate() - 1);
    end.setHours(23, 59, 59, 999);
    return { $gte: start, $lte: end };
  }
  if (dateRange === '7d') {
    const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return { $gte: start };
  }
  if (dateRange === 'custom') {
    const bounds = {};
    if (startDate) {
      const parsedStart = new Date(`${startDate}T00:00:00.000`);
      if (!Number.isNaN(parsedStart.getTime())) {
        bounds.$gte = parsedStart;
      }
    }
    if (endDate) {
      const parsedEnd = new Date(`${endDate}T23:59:59.999`);
      if (!Number.isNaN(parsedEnd.getTime())) {
        bounds.$lte = parsedEnd;
      }
    }
    return Object.keys(bounds).length > 0 ? bounds : null;
  }
  return null;
}

export function isTicketOwner(user, ticket) {
  if (!user || !ticket) return false;
  return extractId(ticket.assigneeId) === extractId(user);
}

export function buildTicketListFilter({
  user,
  status,
  priority,
  assignee,
  client,
  dateRange,
  startDate,
  endDate,
  q,
}) {
  const andClauses = [];

  if (assignee && assignee !== 'all') {
    if (assignee === 'unassigned') {
      andClauses.push({ assigneeId: null });
    } else if (assignee === 'me') {
      andClauses.push({ assigneeId: user._id });
    } else {
      andClauses.push({ assigneeId: assignee });
    }
  }

  if (status) andClauses.push({ status });
  if (priority) andClauses.push({ priority });

  if (client) {
    if (client === 'anonymous') {
      andClauses.push({ 'customerDetails.isAnonymousClient': true });
    } else {
      andClauses.push({ 'customerDetails.clientId': client });
    }
  }

  if (dateRange) {
    const dateBounds = getDateRangeBounds({ dateRange, startDate, endDate });
    if (dateBounds) {
      andClauses.push({ createdAt: dateBounds });
    }
  }

  if (q && q.trim()) {
    const trimmed = q.trim();
    const pattern = new RegExp(escapeRegExp(trimmed), 'i');
    const searchOr = [{ ticketNumber: pattern }];
    if (OBJECT_ID_REGEX.test(trimmed)) {
      searchOr.push({ _id: trimmed });
    }
    andClauses.push({ $or: searchOr });
  }

  if (andClauses.length === 0) return {};
  if (andClauses.length === 1) return andClauses[0];
  return { $and: andClauses };
}

async function resolveCategoryAndSubCategory({ categoryId, subCategory }) {
  if (!categoryId) {
    if (subCategory) {
      throw new AppError(
        'Select a category before specifying a sub-category.',
        400,
        'INVALID_CATEGORY'
      );
    }
    return { category: null, subCategory: '' };
  }

  const category = await Category.findById(categoryId);
  if (!category) {
    throw new AppError('Invalid category.', 400, 'INVALID_CATEGORY');
  }

  if (
    subCategory &&
    Array.isArray(category.subCategories) &&
    category.subCategories.length > 0 &&
    !category.subCategories.includes(subCategory)
  ) {
    throw new AppError('Invalid sub-category for the selected category.', 400, 'INVALID_SUBCATEGORY');
  }

  return { category, subCategory: subCategory || '' };
}

export async function createTicketForUser({
  user,
  subject,
  description,
  priority = 'medium',
  customerDetails,
  categoryId = null,
  subCategory = '',
  rca = '',
  images = [],
  reviews = { g2: '', capterra: '', google: '', social: '' },
}) {
  let resolvedClientId = null;
  let resolvedClientName = 'Anonymous';
  const isAnonymous = Boolean(customerDetails.isAnonymousClient);

  if (!isAnonymous) {
    const client = await Client.findById(customerDetails.clientId);
    if (!client || !client.isActive) {
      throw new AppError(
        'Selected company client was not found or is inactive.',
        400,
        'INVALID_CLIENT'
      );
    }
    resolvedClientId = client._id;
    resolvedClientName = client.name;
  }

  const { category, subCategory: resolvedSubCategory } = await resolveCategoryAndSubCategory({
    categoryId,
    subCategory,
  });

  const ticketNumber = await getNextTicketNumber();
  const now = new Date();

  const ticket = await Ticket.create({
    ticketNumber,
    subject,
    description,
    priority,
    status: 'new',
    customerDetails: {
      name: customerDetails.name,
      number: customerDetails.number,
      email: customerDetails.email.toLowerCase(),
      clientId: resolvedClientId,
      clientName: resolvedClientName,
      isAnonymousClient: isAnonymous,
    },
    categoryId: category ? category._id : null,
    subCategory: resolvedSubCategory,
    rca: rca || '',
    images,
    reviews: {
      g2: reviews?.g2 || '',
      capterra: reviews?.capterra || '',
      google: reviews?.google || '',
      social: reviews?.social || '',
    },
    createdById: user._id,
    assigneeId: user._id,
    assignedById: user._id,
    teamId: category?.defaultTeamId || null,
    firstResponseDueAt: computeFirstResponseDueAt(priority, now),
  });

  return ticket;
}

export async function updateTicketProperties({ ticket, actor, updates }) {
  if (!isTicketOwner(actor, ticket)) {
    throw new AppError(
      'Only the agent who currently holds this ticket can update it.',
      403,
      'FORBIDDEN'
    );
  }

  const eventsToCreate = [];
  const actorId = actor._id;
  let nonEventFieldsChanged = false;

  const trackChange = (action, oldVal, newVal) => {
    eventsToCreate.push({
      ticketId: ticket._id,
      actorId,
      action,
      oldValue: oldVal,
      newValue: newVal,
    });
  };

  if (updates.categoryId !== undefined) {
    const oldCatId = extractId(ticket.categoryId);
    const newCatId = updates.categoryId || null;

    if (newCatId) {
      const category = await Category.findById(newCatId);
      if (!category) {
        throw new AppError('Invalid category.', 400, 'INVALID_CATEGORY');
      }
      if (oldCatId !== newCatId) {
        ticket.categoryId = category._id;
        ticket.teamId = category.defaultTeamId || null;
        if (
          updates.subCategory === undefined &&
          Array.isArray(category.subCategories) &&
          category.subCategories.length > 0 &&
          !category.subCategories.includes(ticket.subCategory)
        ) {
          ticket.subCategory = '';
        }
        trackChange('category_changed', oldCatId, newCatId);
      }
    } else if (oldCatId !== null) {
      ticket.categoryId = null;
      ticket.teamId = null;
      if (updates.subCategory === undefined) {
        ticket.subCategory = '';
      }
      trackChange('category_changed', oldCatId, null);
    }
  }

  if (updates.subCategory !== undefined) {
    const currentCatId = extractId(ticket.categoryId);
    await resolveCategoryAndSubCategory({
      categoryId: currentCatId,
      subCategory: updates.subCategory,
    });
    if (updates.subCategory !== ticket.subCategory) {
      ticket.subCategory = updates.subCategory;
      nonEventFieldsChanged = true;
    }
  }

  if (updates.rca !== undefined && updates.rca !== ticket.rca) {
    ticket.rca = updates.rca;
    nonEventFieldsChanged = true;
  }

  if (updates.images !== undefined) {
    ticket.images = updates.images;
    nonEventFieldsChanged = true;
  }

  if (updates.reviews !== undefined) {
    ticket.reviews = {
      g2: updates.reviews.g2 ?? ticket.reviews?.g2 ?? '',
      capterra: updates.reviews.capterra ?? ticket.reviews?.capterra ?? '',
      google: updates.reviews.google ?? ticket.reviews?.google ?? '',
      social: updates.reviews.social ?? ticket.reviews?.social ?? '',
    };
    nonEventFieldsChanged = true;
  }

  if (updates.priority !== undefined && updates.priority !== ticket.priority) {
    const oldPriority = ticket.priority;
    ticket.priority = updates.priority;
    if (!ticket.firstRespondedAt) {
      ticket.firstResponseDueAt = computeFirstResponseDueAt(
        updates.priority,
        ticket.createdAt || new Date()
      );
    }
    trackChange('priority_changed', oldPriority, updates.priority);
  }

  if (updates.status !== undefined && updates.status !== ticket.status) {
    if (updates.status === 'resolved' || updates.status === 'closed') {
      const hasCategory = Boolean(extractId(ticket.categoryId));
      const hasSubCategory = Boolean(ticket.subCategory && ticket.subCategory.trim());
      const hasRca = Boolean(ticket.rca && ticket.rca.trim());
      if (!hasCategory || !hasSubCategory || !hasRca) {
        throw new AppError(
          'Issue section (category, sub-category, and RCA notes) is required before resolving or closing a ticket.',
          400,
          'ISSUE_SECTION_REQUIRED'
        );
      }
      if (!ticket.customerEmailSentAt) {
        throw new AppError(
          'An email must be sent to the customer before resolving or closing a ticket.',
          400,
          'CUSTOMER_EMAIL_REQUIRED'
        );
      }
    }
    const oldStatus = ticket.status;
    ticket.status = updates.status;
    trackChange('status_changed', oldStatus, updates.status);
  }

  if (eventsToCreate.length > 0 || nonEventFieldsChanged) {
    await ticket.save();
  }

  if (eventsToCreate.length > 0) {
    await TicketEvent.insertMany(eventsToCreate);
  }

  return { ticket, eventsCreated: eventsToCreate.length };
}

export async function requestTicketAssignment({ ticket, actor, toAgentId, note }) {
  if (!isTicketOwner(actor, ticket)) {
    throw new AppError(
      'Only the agent who currently holds this ticket can assign it.',
      403,
      'FORBIDDEN'
    );
  }

  if (ticket.status === 'closed') {
    throw new AppError('Closed tickets cannot be reassigned.', 400, 'TICKET_CLOSED');
  }

  if (ticket.assignmentRequest?.status === 'pending') {
    throw new AppError(
      'An assignment request is already pending for this ticket.',
      409,
      'ASSIGNMENT_REQUEST_PENDING'
    );
  }

  const targetAgent = await User.findById(toAgentId);
  if (!targetAgent || !targetAgent.isActive) {
    throw new AppError('Target agent not found or inactive.', 400, 'INVALID_ASSIGNEE');
  }

  if (extractId(ticket.assigneeId) === extractId(targetAgent)) {
    throw new AppError('Ticket is already assigned to this agent.', 400, 'ALREADY_ASSIGNED');
  }

  if (!ticket.ticketNumber) {
    ticket.ticketNumber = await getNextTicketNumber();
  }

  ticket.assignmentRequest = {
    toAgentId: targetAgent._id,
    fromAgentId: actor._id,
    note,
    status: 'pending',
    requestedAt: new Date(),
    respondedAt: null,
    responseNote: '',
  };

  await ticket.save();

  await Message.create({
    ticketId: ticket._id,
    authorId: actor._id,
    kind: 'assignment_request',
    heading: `Assignment Requested: ${actor.name} → ${targetAgent.name}`,
    body: note,
  });

  await TicketEvent.create({
    ticketId: ticket._id,
    actorId: actor._id,
    action: 'assignment_requested',
    oldValue: extractId(ticket.assigneeId),
    newValue: extractId(targetAgent),
    note,
  });

  await Notification.create({
    userId: targetAgent._id,
    ticketId: ticket._id,
    ticketNumber: ticket.ticketNumber || '',
    type: 'assignment_request',
    title: `Assignment Request (${ticket.ticketNumber || 'Ticket'})`,
    message: `${actor.name} requested to assign "${ticket.subject}" to you: ${note}`,
  });

  return ticket;
}

export async function respondToAssignmentRequest({ ticket, actor, decision, note = '' }) {
  const reqData = ticket.assignmentRequest;
  if (!reqData || reqData.status !== 'pending') {
    throw new AppError('No pending assignment request for this ticket.', 400, 'NO_PENDING_REQUEST');
  }

  if (extractId(reqData.toAgentId) !== extractId(actor)) {
    throw new AppError(
      'Only the requested agent can accept or reject this assignment request.',
      403,
      'FORBIDDEN'
    );
  }

  const events = [];
  const oldAssigneeId = extractId(ticket.assigneeId);

  if (decision === 'accept') {
    ticket.assigneeId = reqData.toAgentId;
    ticket.assignedById = reqData.fromAgentId;
    reqData.status = 'accepted';
    reqData.respondedAt = new Date();
    reqData.responseNote = note;

    events.push({
      ticketId: ticket._id,
      actorId: actor._id,
      action: 'assignment_accepted',
      oldValue: oldAssigneeId,
      newValue: extractId(reqData.toAgentId),
      note,
    });
    events.push({
      ticketId: ticket._id,
      actorId: actor._id,
      action: 'assignee_changed',
      oldValue: oldAssigneeId,
      newValue: extractId(reqData.toAgentId),
      note: reqData.note,
    });

    if (ticket.status === 'new') {
      ticket.status = 'open';
      events.push({
        ticketId: ticket._id,
        actorId: actor._id,
        action: 'status_changed',
        oldValue: 'new',
        newValue: 'open',
      });
    }

    await ticket.save();
    await TicketEvent.insertMany(events);
    await Message.create({
      ticketId: ticket._id,
      authorId: actor._id,
      kind: 'assignment_accepted',
      heading: `Assignment Accepted by ${actor.name}`,
      body: note || 'Accepted ticket assignment.',
    });
    await Notification.create({
      userId: reqData.fromAgentId,
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber || '',
      type: 'ticket_assigned',
      title: `Assignment Accepted (${ticket.ticketNumber || 'Ticket'})`,
      message: `${actor.name} accepted "${ticket.subject}".`,
    });
  } else {
    if (!note || note.trim().length < 2) {
      throw new AppError(
        'Please provide a note explaining why you are rejecting this assignment.',
        400,
        'REJECTION_NOTE_REQUIRED'
      );
    }

    reqData.status = 'rejected';
    reqData.respondedAt = new Date();
    reqData.responseNote = note.trim();

    await ticket.save();
    await TicketEvent.create({
      ticketId: ticket._id,
      actorId: actor._id,
      action: 'assignment_rejected',
      oldValue: oldAssigneeId,
      newValue: extractId(reqData.toAgentId),
      note: note.trim(),
    });
    await Message.create({
      ticketId: ticket._id,
      authorId: actor._id,
      kind: 'assignment_rejected',
      heading: `Assignment Rejected by ${actor.name}`,
      body: note.trim(),
    });
    await Notification.create({
      userId: reqData.fromAgentId,
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber || '',
      type: 'assignment_request',
      title: `Assignment Rejected (${ticket.ticketNumber || 'Ticket'})`,
      message: `${actor.name} rejected "${ticket.subject}": ${note.trim()}`,
    });
  }

  return ticket;
}

export async function cancelAssignmentRequest({ ticket, actor }) {
  const reqData = ticket.assignmentRequest;
  if (!reqData || reqData.status !== 'pending') {
    throw new AppError('No pending assignment request to cancel.', 400, 'NO_PENDING_REQUEST');
  }

  const isSender = extractId(reqData.fromAgentId) === extractId(actor);
  const isOwner = isTicketOwner(actor, ticket);
  if (!isSender && !isOwner) {
    throw new AppError(
      'Only the assigned agent who sent the request can cancel it.',
      403,
      'FORBIDDEN'
    );
  }

  reqData.status = 'cancelled';
  reqData.respondedAt = new Date();
  await ticket.save();

  await TicketEvent.create({
    ticketId: ticket._id,
    actorId: actor._id,
    action: 'assignment_cancelled',
    oldValue: extractId(reqData.toAgentId),
    newValue: null,
  });

  return ticket;
}

export async function addTicketMessage({ ticket, author, body, attachments = [] }) {
  if (ticket.status === 'closed') {
    throw new AppError('Closed tickets do not accept new notes.', 400, 'TICKET_CLOSED');
  }

  const message = await Message.create({
    ticketId: ticket._id,
    authorId: author._id,
    kind: 'note',
    body,
    attachments,
  });

  let statusChangedEvent = null;
  let ticketModified = false;

  if (!ticket.firstRespondedAt) {
    ticket.firstRespondedAt = new Date();
    ticketModified = true;
  }

  if (ticket.status === 'new' && isTicketOwner(author, ticket)) {
    ticket.status = 'open';
    ticketModified = true;
    statusChangedEvent = {
      ticketId: ticket._id,
      actorId: author._id,
      action: 'status_changed',
      oldValue: 'new',
      newValue: 'open',
    };
  }

  if (ticketModified) {
    await ticket.save();
  }

  if (statusChangedEvent) {
    await TicketEvent.create(statusChangedEvent);
  }

  return message;
}

export const AGENT_ONLINE_TIMEOUT_MS = 60 * 1000;

export function isAgentOnline(agent, nowMs = Date.now()) {
  if (!agent?.isActive || agent.availabilityStatus === 'offline') return false;
  if (!agent.lastSeenAt) return false;
  return nowMs - new Date(agent.lastSeenAt).getTime() <= AGENT_ONLINE_TIMEOUT_MS;
}

/**
 * Pick the next online, available active agent in round-robin order, or null if none are available.
 */
export async function pickRoundRobinAvailableAgent() {
  const cutoff = new Date(Date.now() - AGENT_ONLINE_TIMEOUT_MS);
  const availableAgents = await User.find({
    role: 'agent',
    isActive: true,
    availabilityStatus: 'available',
    lastSeenAt: { $gte: cutoff },
  }).sort({ _id: 1 });

  const onlineAgents = (availableAgents || []).filter((ag) => isAgentOnline(ag));
  if (onlineAgents.length === 0) {
    return null;
  }

  const seq = await getNextCounterValue('emailRoundRobin');
  const index = (seq - 1) % onlineAgents.length;
  return onlineAgents[index];
}

function stripHtmlToText(html = '') {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Process an inbound email from Gmail API:
 * - If it matches an existing ticket (by gmailThreadId or [TKT-XXXX] in subject), append a customer_reply.
 * - Otherwise create a new email ticket and assign round-robin to an available agent (or leave unassigned).
 */
export async function processInboundGmailMessage({
  gmailMessageId = null,
  gmailThreadId = null,
  from,
  subject,
  text,
  html,
  attachments = [],
}) {
  const parsedFrom = parseEmailAddress(from);
  if (!parsedFrom.email) {
    throw new AppError('Inbound email is missing a valid sender address.', 400, 'INVALID_SENDER');
  }

  // Idempotency check so the same Gmail message is never imported twice
  if (gmailMessageId) {
    const duplicate = await Ticket.findOne({ gmailMessageIds: gmailMessageId });
    if (duplicate) {
      return { action: 'skipped', ticket: duplicate, assignedAgent: null };
    }
  }

  const cleanSubject = String(subject || '').trim().slice(0, 200) || '(No Subject)';
  const cleanBody = (String(text || '').trim() || stripHtmlToText(html) || '(Empty email body)').slice(
    0,
    10000
  );

  // Detect customer reply via Gmail threadId or [TKT-XXXX] in subject
  let existingTicket = null;
  if (gmailThreadId) {
    existingTicket = await Ticket.findOne({ gmailThreadId });
  }
  if (!existingTicket) {
    const ticketRefMatch = cleanSubject.match(/\[(TKT-\d+)\]/i);
    if (ticketRefMatch) {
      existingTicket = await Ticket.findOne({ ticketNumber: ticketRefMatch[1].toUpperCase() });
    }
  }

  if (existingTicket) {
    if (gmailMessageId && !existingTicket.gmailMessageIds?.includes(gmailMessageId)) {
      existingTicket.gmailMessageIds = [...(existingTicket.gmailMessageIds || []), gmailMessageId];
    }
    if (!existingTicket.gmailThreadId && gmailThreadId) {
      existingTicket.gmailThreadId = gmailThreadId;
    }

    const events = [
      {
        ticketId: existingTicket._id,
        actorId: null,
        action: 'customer_replied',
        oldValue: null,
        newValue: parsedFrom.email,
        note: cleanSubject,
      },
    ];

    if (existingTicket.status === 'pending' || existingTicket.status === 'resolved') {
      const oldStatus = existingTicket.status;
      existingTicket.status = 'open';
      events.push({
        ticketId: existingTicket._id,
        actorId: null,
        action: 'status_changed',
        oldValue: oldStatus,
        newValue: 'open',
      });
    }

    await existingTicket.save();
    await TicketEvent.insertMany(events);

    const message = await Message.create({
      ticketId: existingTicket._id,
      authorId: null,
      senderName: parsedFrom.name,
      senderEmail: parsedFrom.email,
      kind: 'customer_reply',
      heading: `Customer Reply from ${parsedFrom.name} (${parsedFrom.email})`,
      body: cleanBody,
      attachments,
    });

    if (existingTicket.assigneeId) {
      await Notification.create({
        userId: existingTicket.assigneeId,
        ticketId: existingTicket._id,
        ticketNumber: existingTicket.ticketNumber || '',
        type: 'customer_reply',
        title: `Customer Replied (${existingTicket.ticketNumber || 'Ticket'})`,
        message: `${parsedFrom.name} replied on "${existingTicket.subject}".`,
      });
    }

    return { action: 'replied', ticket: existingTicket, message, assignedAgent: null };
  }

  const ticketNumber = await getNextTicketNumber();
  const assignedAgent = await pickRoundRobinAvailableAgent();
  const now = new Date();

  const ticket = await Ticket.create({
    ticketNumber,
    subject: cleanSubject,
    description: cleanBody,
    priority: 'medium',
    status: assignedAgent ? 'open' : 'new',
    source: 'email',
    customerDetails: {
      name: parsedFrom.name,
      number: 'Email',
      email: parsedFrom.email,
      clientId: null,
      clientName: 'Anonymous',
      isAnonymousClient: true,
    },
    images: attachments,
    gmailThreadId: gmailThreadId || null,
    gmailMessageIds: gmailMessageId ? [gmailMessageId] : [],
    createdById: null,
    assigneeId: assignedAgent ? assignedAgent._id : null,
    assignedById: null,
    firstResponseDueAt: computeFirstResponseDueAt('medium', now),
  });

  if (assignedAgent) {
    await Notification.create({
      userId: assignedAgent._id,
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      type: 'ticket_assigned',
      title: `Ticket Assigned (${ticket.ticketNumber})`,
      message: `New email ticket "${cleanSubject}" from ${parsedFrom.name} was assigned to you.`,
    });
  }

  return { action: 'created', ticket, assignedAgent };
}

/**
 * Sync unread emails from the configured Gmail inbox into tickets / customer replies.
 */
export async function syncGmailInbox({
  fetchUnread = fetchAndParseUnreadGmail,
  maxResults = 20,
} = {}) {
  const unreadMessages = await fetchUnread({ maxResults });
  const summary = { fetched: unreadMessages.length, created: 0, replied: 0, skipped: 0 };

  for (const msg of unreadMessages) {
    const result = await processInboundGmailMessage(msg);
    if (result.action === 'created') summary.created += 1;
    else if (result.action === 'replied') summary.replied += 1;
    else summary.skipped += 1;

    if (typeof msg.markRead === 'function') {
      await msg.markRead();
    }
  }

  return summary;
}

/**
 * Record SendGrid Event Webhook delivery, bounce, open, and click tracking on tickets.
 */
export async function processSendGridTrackingEvents(events = []) {
  if (!Array.isArray(events)) return { processed: 0 };
  let processed = 0;

  for (const ev of events) {
    const ticketId = ev?.ticketId || ev?.unique_args?.ticketId;
    if (!ticketId) continue;

    const ticket = await Ticket.findById(ticketId);
    if (!ticket) continue;

    const type = String(ev.event || '').toLowerCase();
    const tracking = ticket.emailTracking || {
      deliveredCount: 0,
      bounceCount: 0,
      openCount: 0,
      clickCount: 0,
      lastEvent: '',
      lastEventAt: null,
      lastBounceReason: '',
    };

    let eventAction = null;
    let note = '';

    if (type === 'delivered') {
      tracking.deliveredCount += 1;
      eventAction = 'email_delivered';
      note = `Delivered to ${ev.email || ticket.customerDetails?.email || ''}`;
    } else if (type === 'bounce' || type === 'dropped') {
      tracking.bounceCount += 1;
      tracking.lastBounceReason = ev.reason || type;
      eventAction = 'email_bounced';
      note = ev.reason || `Email ${type}`;
    } else if (type === 'open') {
      tracking.openCount += 1;
      eventAction = 'email_opened';
      note = `Opened by ${ev.email || 'recipient'}`;
    } else if (type === 'click') {
      tracking.clickCount += 1;
      eventAction = 'email_clicked';
      note = ev.url ? `Clicked ${ev.url}` : 'Link clicked';
    } else {
      continue;
    }

    tracking.lastEvent = type;
    tracking.lastEventAt = ev.timestamp ? new Date(ev.timestamp * 1000) : new Date();
    ticket.emailTracking = tracking;

    await ticket.save();
    if (eventAction) {
      await TicketEvent.create({
        ticketId: ticket._id,
        actorId: null,
        action: eventAction,
        oldValue: null,
        newValue: type,
        note,
      });
    }
    processed += 1;
  }

  return { processed };
}

/**
 * Allow an agent to claim an unassigned (e.g. off-hours email) ticket.
 */
export async function claimUnassignedTicket({ ticket, actor }) {
  if (ticket.assigneeId) {
    throw new AppError('This ticket is already assigned to an agent.', 409, 'ALREADY_ASSIGNED');
  }

  ticket.assigneeId = actor._id;
  ticket.assignedById = actor._id;
  const events = [
    {
      ticketId: ticket._id,
      actorId: actor._id,
      action: 'assignee_changed',
      oldValue: null,
      newValue: extractId(actor),
      note: 'Claimed unassigned ticket',
    },
  ];

  if (ticket.status === 'new') {
    ticket.status = 'open';
    events.push({
      ticketId: ticket._id,
      actorId: actor._id,
      action: 'status_changed',
      oldValue: 'new',
      newValue: 'open',
    });
  }

  await ticket.save();
  await TicketEvent.insertMany(events);
  return ticket;
}

/**
 * Send an outbound email to the customer via SendGrid, record it in the conversation,
 * and optionally mark the ticket as resolved (enforcing Issue section completeness).
 */
export async function sendCustomerEmailForTicket({
  ticket,
  actor,
  to,
  subject,
  body,
  templateId = 'custom',
  markResolved = false,
  emailSender = sendEmailViaSendGrid,
}) {
  if (!isTicketOwner(actor, ticket)) {
    throw new AppError(
      'Only the agent who currently holds this ticket can send customer emails.',
      403,
      'FORBIDDEN'
    );
  }

  if (ticket.status === 'closed') {
    throw new AppError('Closed tickets cannot send customer emails.', 400, 'TICKET_CLOSED');
  }

  if (markResolved) {
    const hasCategory = Boolean(extractId(ticket.categoryId));
    const hasSubCategory = Boolean(ticket.subCategory && ticket.subCategory.trim());
    const hasRca = Boolean(ticket.rca && ticket.rca.trim());
    if (!hasCategory || !hasSubCategory || !hasRca) {
      throw new AppError(
        'Issue section (category, sub-category, and RCA notes) is required before resolving a ticket.',
        400,
        'ISSUE_SECTION_REQUIRED'
      );
    }
  }

  const delivery = await emailSender({
    to,
    subject,
    text: body,
    customArgs: {
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber || '',
    },
  });

  const now = new Date();
  ticket.customerEmailSentAt = now;
  if (!ticket.firstRespondedAt) {
    ticket.firstRespondedAt = now;
  }

  const events = [
    {
      ticketId: ticket._id,
      actorId: actor._id,
      action: 'email_sent',
      oldValue: templateId,
      newValue: to,
      note: subject,
    },
  ];

  if (markResolved && ticket.status !== 'resolved') {
    const oldStatus = ticket.status;
    ticket.status = 'resolved';
    events.push({
      ticketId: ticket._id,
      actorId: actor._id,
      action: 'status_changed',
      oldValue: oldStatus,
      newValue: 'resolved',
    });
  } else if (ticket.status === 'new') {
    ticket.status = 'open';
    events.push({
      ticketId: ticket._id,
      actorId: actor._id,
      action: 'status_changed',
      oldValue: 'new',
      newValue: 'open',
    });
  }

  await ticket.save();
  await TicketEvent.insertMany(events);

  const message = await Message.create({
    ticketId: ticket._id,
    authorId: actor._id,
    kind: 'email_sent',
    heading: `Email Sent to ${to} — ${subject}`,
    body,
  });

  return { ticket, message, delivery };
}
