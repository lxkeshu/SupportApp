import { AppError } from '../middleware/errors.js';
import { Message } from '../models/Message.js';
import '../models/Team.js';
import { Ticket } from '../models/Ticket.js';
import { TicketEvent } from '../models/TicketEvent.js';
import { checkGmailUnreadStatus } from '../services/gmail.js';
import {
  addTicketMessage,
  buildTicketListFilter,
  cancelAssignmentRequest,
  claimUnassignedTicket,
  createTicketForUser,
  requestTicketAssignment,
  respondToAssignmentRequest,
  sendCustomerEmailForTicket,
  syncGmailInbox,
  updateTicketProperties,
} from '../services/ticket.js';

const TICKET_POPULATE = [
  { path: 'createdById', select: 'name email role' },
  { path: 'assigneeId', select: 'name email role' },
  { path: 'assignedById', select: 'name email role' },
  { path: 'assignmentRequest.toAgentId', select: 'name email role' },
  { path: 'assignmentRequest.fromAgentId', select: 'name email role' },
  { path: 'categoryId', select: 'name subCategories defaultTeamId' },
  { path: 'teamId', select: 'name' },
];

export async function listTickets(req, res, next) {
  try {
    const {
      status,
      priority,
      assignee,
      client,
      dateRange,
      startDate,
      endDate,
      q,
      page = 1,
      limit = 20,
    } = req.query;
    const filter = buildTicketListFilter({
      user: req.user,
      status,
      priority,
      assignee,
      client,
      dateRange,
      startDate,
      endDate,
      q,
    });

    const skip = (page - 1) * limit;

    const [tickets, total] = await Promise.all([
      Ticket.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate(TICKET_POPULATE),
      Ticket.countDocuments(filter),
    ]);

    res.json({
      tickets: tickets.map((t) => t.toJSON()),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createTicket(req, res, next) {
  try {
    const {
      subject,
      description,
      priority,
      customerDetails,
      categoryId,
      subCategory,
      rca,
      images,
      reviews,
    } = req.body;

    const ticket = await createTicketForUser({
      user: req.user,
      subject,
      description,
      priority,
      customerDetails,
      categoryId,
      subCategory,
      rca,
      images,
      reviews,
    });

    const populated = await Ticket.findById(ticket._id).populate(TICKET_POPULATE);
    res.status(201).json({ ticket: (populated || ticket).toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function getTicket(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.id).populate(TICKET_POPULATE);
    if (!ticket) {
      throw new AppError('Ticket not found.', 404, 'NOT_FOUND');
    }

    res.json({ ticket: ticket.toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function updateTicket(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      throw new AppError('Ticket not found.', 404, 'NOT_FOUND');
    }

    await updateTicketProperties({
      ticket,
      actor: req.user,
      updates: req.body,
    });

    const populated = await Ticket.findById(ticket._id).populate(TICKET_POPULATE);
    res.json({ ticket: (populated || ticket).toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function createAssignmentRequestHandler(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      throw new AppError('Ticket not found.', 404, 'NOT_FOUND');
    }

    await requestTicketAssignment({
      ticket,
      actor: req.user,
      toAgentId: req.body.toAgentId,
      note: req.body.note,
    });

    const populated = await Ticket.findById(ticket._id).populate(TICKET_POPULATE);
    res.status(201).json({ ticket: (populated || ticket).toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function respondAssignmentRequestHandler(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      throw new AppError('Ticket not found.', 404, 'NOT_FOUND');
    }

    await respondToAssignmentRequest({
      ticket,
      actor: req.user,
      decision: req.body.decision,
      note: req.body.note,
    });

    const populated = await Ticket.findById(ticket._id).populate(TICKET_POPULATE);
    res.json({ ticket: (populated || ticket).toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function cancelAssignmentRequestHandler(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      throw new AppError('Ticket not found.', 404, 'NOT_FOUND');
    }

    await cancelAssignmentRequest({
      ticket,
      actor: req.user,
    });

    const populated = await Ticket.findById(ticket._id).populate(TICKET_POPULATE);
    res.json({ ticket: (populated || ticket).toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function listTicketMessages(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      throw new AppError('Ticket not found.', 404, 'NOT_FOUND');
    }

    const messages = await Message.find({ ticketId: ticket._id })
      .sort({ createdAt: 1 })
      .populate('authorId', 'name email role');

    res.json({ messages: messages.map((m) => m.toJSON()) });
  } catch (err) {
    next(err);
  }
}

export async function createTicketMessage(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      throw new AppError('Ticket not found.', 404, 'NOT_FOUND');
    }

    const message = await addTicketMessage({
      ticket,
      author: req.user,
      body: req.body.body,
      attachments: req.body.attachments || [],
    });

    const populated = await Message.findById(message._id).populate('authorId', 'name email role');
    res.status(201).json({
      message: (populated || message).toJSON(),
      ticketStatus: ticket.status,
    });
  } catch (err) {
    next(err);
  }
}

export async function listTicketEvents(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      throw new AppError('Ticket not found.', 404, 'NOT_FOUND');
    }

    const events = await TicketEvent.find({ ticketId: ticket._id })
      .sort({ createdAt: 1 })
      .populate('actorId', 'name email role');

    res.json({ events: events.map((e) => e.toJSON()) });
  } catch (err) {
    next(err);
  }
}

export async function claimTicketHandler(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      throw new AppError('Ticket not found.', 404, 'NOT_FOUND');
    }

    await claimUnassignedTicket({ ticket, actor: req.user });
    const populated = await Ticket.findById(ticket._id).populate(TICKET_POPULATE);
    res.json({ ticket: (populated || ticket).toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function sendCustomerEmailHandler(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      throw new AppError('Ticket not found.', 404, 'NOT_FOUND');
    }

    const { message, delivery } = await sendCustomerEmailForTicket({
      ticket,
      actor: req.user,
      to: req.body.to,
      subject: req.body.subject,
      body: req.body.body,
      templateId: req.body.templateId,
      markResolved: req.body.markResolved,
    });

    const populatedTicket = await Ticket.findById(ticket._id).populate(TICKET_POPULATE);
    const populatedMsg = await Message.findById(message._id).populate('authorId', 'name email role');

    res.status(201).json({
      ticket: (populatedTicket || ticket).toJSON(),
      message: (populatedMsg || message).toJSON(),
      delivery,
    });
  } catch (err) {
    next(err);
  }
}

export async function syncGmailInboxHandler(_req, res, next) {
  try {
    const summary = await syncGmailInbox();
    res.json(summary);
  } catch (err) {
    next(err);
  }
}

export async function getGmailInboxStatusHandler(_req, res, next) {
  try {
    const status = await checkGmailUnreadStatus();
    res.json(status);
  } catch (err) {
    next(err);
  }
}
