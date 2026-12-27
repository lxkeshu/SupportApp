import { AppError } from '../middleware/errors.js';
import { Category } from '../models/Category.js';
import { Client } from '../models/Client.js';
import { Ticket } from '../models/Ticket.js';
import { BREAK_LIMIT_MINUTES, User } from '../models/User.js';
import { notifyAdminAgentsChanged } from '../services/realtime.js';
import { isAgentOnline } from '../services/ticket.js';

function getEffectiveAgentStatus(userJson, nowMs = Date.now()) {
  const online = isAgentOnline(userJson, nowMs);
  if (!online) {
    return {
      isOnline: false,
      availabilityStatus: 'offline',
      breakLimitMinutes: null,
    };
  }
  return {
    isOnline: true,
    availabilityStatus: userJson.availabilityStatus,
    breakLimitMinutes: BREAK_LIMIT_MINUTES[userJson.availabilityStatus] ?? null,
  };
}

export async function listAdminCategories(_req, res, next) {
  try {
    const categories = await Category.find().sort({ name: 1 });
    res.json({ categories: categories.map((c) => c.toJSON()) });
  } catch (err) {
    next(err);
  }
}

export async function createAdminCategory(req, res, next) {
  try {
    const { name, subCategories } = req.body;
    const uniqueSubs = [...new Set(subCategories.map((s) => s.trim()).filter(Boolean))];
    const category = await Category.create({ name, subCategories: uniqueSubs });
    res.status(201).json({ category: category.toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminCategory(req, res, next) {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) {
      throw new AppError('Category not found.', 404, 'NOT_FOUND');
    }

    if (req.body.name !== undefined) {
      category.name = req.body.name;
    }
    if (req.body.subCategories !== undefined) {
      category.subCategories = [
        ...new Set(req.body.subCategories.map((s) => s.trim()).filter(Boolean)),
      ];
    }

    await category.save();
    res.json({ category: category.toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminCategory(req, res, next) {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) {
      throw new AppError('Category not found.', 404, 'NOT_FOUND');
    }
    await category.deleteOne();
    res.json({ message: 'Category deleted' });
  } catch (err) {
    next(err);
  }
}

export async function listAdminClients(_req, res, next) {
  try {
    const clients = await Client.find().sort({ name: 1 });
    res.json({ clients: clients.map((c) => c.toJSON()) });
  } catch (err) {
    next(err);
  }
}

export async function createAdminClient(req, res, next) {
  try {
    const client = await Client.create({ name: req.body.name, isActive: true });
    res.status(201).json({ client: client.toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminClient(req, res, next) {
  try {
    const client = await Client.findById(req.params.id);
    if (!client) {
      throw new AppError('Client not found.', 404, 'NOT_FOUND');
    }

    if (req.body.name !== undefined) client.name = req.body.name;
    if (req.body.isActive !== undefined) client.isActive = req.body.isActive;

    await client.save();
    res.json({ client: client.toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function listAdminAgents(_req, res, next) {
  try {
    const nowMs = Date.now();
    const agents = await User.find({ role: 'agent' }).sort({ name: 1 });
    const enriched = agents.map((a) => {
      const json = a.toJSON();
      const presence = getEffectiveAgentStatus(json, nowMs);
      return {
        ...json,
        ...presence,
      };
    });
    res.json({ agents: enriched, breakLimits: BREAK_LIMIT_MINUTES });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminAgent(req, res, next) {
  try {
    const agent = await User.findById(req.params.id);
    if (!agent || agent.role !== 'agent') {
      throw new AppError('Agent not found.', 404, 'NOT_FOUND');
    }
    agent.isActive = req.body.isActive;
    await agent.save();
    notifyAdminAgentsChanged('agent_active_toggled');
    res.json({ agent: agent.toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function getAdminInsights(_req, res, next) {
  try {
    const [tickets, agents] = await Promise.all([
      Ticket.find().sort({ createdAt: -1 }),
      User.find({ role: 'agent' }).sort({ name: 1 }),
    ]);

    const byStatus = { new: 0, open: 0, pending: 0, resolved: 0, closed: 0 };
    const byPriority = { low: 0, medium: 0, high: 0, urgent: 0 };
    const reviewsByPlatform = { g2: 0, capterra: 0, google: 0, social: 0 };
    const reviewTickets = [];

    const nowMs = Date.now();
    const agentMap = new Map();
    for (const ag of agents) {
      const j = ag.toJSON();
      const presence = getEffectiveAgentStatus(j, nowMs);
      agentMap.set(j.id, {
        id: j.id,
        name: j.name,
        email: j.email,
        isActive: j.isActive,
        isOnline: presence.isOnline,
        availabilityStatus: presence.availabilityStatus,
        assignedCount: 0,
        openCount: 0,
        resolvedCount: 0,
        reviewsCollected: 0,
        responseTimeSumMs: 0,
        responseTimeCount: 0,
      });
    }

    for (const t of tickets) {
      const tj = t.toJSON();
      if (tj.status in byStatus) byStatus[tj.status] += 1;
      if (tj.priority in byPriority) byPriority[tj.priority] += 1;

      const r = tj.reviews || {};
      let ticketReviewCount = 0;
      for (const key of ['g2', 'capterra', 'google', 'social']) {
        if (r[key]) {
          reviewsByPlatform[key] += 1;
          ticketReviewCount += 1;
        }
      }
      if (ticketReviewCount > 0) {
        reviewTickets.push({
          id: tj.id,
          ticketNumber: tj.ticketNumber,
          subject: tj.subject,
          status: tj.status,
          clientName: tj.customerDetails?.clientName || 'Anonymous',
          reviews: r,
          updatedAt: tj.updatedAt,
        });
      }

      const assigneeId = tj.assigneeId ? String(tj.assigneeId) : null;
      if (assigneeId && agentMap.has(assigneeId)) {
        const entry = agentMap.get(assigneeId);
        entry.assignedCount += 1;
        if (['new', 'open', 'pending'].includes(tj.status)) entry.openCount += 1;
        if (['resolved', 'closed'].includes(tj.status)) entry.resolvedCount += 1;
        entry.reviewsCollected += ticketReviewCount;
        if (tj.firstRespondedAt && tj.createdAt) {
          const diff = new Date(tj.firstRespondedAt) - new Date(tj.createdAt);
          if (diff >= 0) {
            entry.responseTimeSumMs += diff;
            entry.responseTimeCount += 1;
          }
        }
      }
    }

    const agentPerformance = [...agentMap.values()].map((a) => ({
      id: a.id,
      name: a.name,
      email: a.email,
      isActive: a.isActive,
      isOnline: a.isOnline,
      availabilityStatus: a.availabilityStatus,
      assignedCount: a.assignedCount,
      openCount: a.openCount,
      resolvedCount: a.resolvedCount,
      resolutionRate:
        a.assignedCount > 0 ? Math.round((a.resolvedCount / a.assignedCount) * 100) : 0,
      avgFirstResponseMinutes:
        a.responseTimeCount > 0
          ? Math.round(a.responseTimeSumMs / a.responseTimeCount / 60000)
          : null,
      reviewsCollected: a.reviewsCollected,
    }));

    const totalReviews = Object.values(reviewsByPlatform).reduce((s, n) => s + n, 0);

    res.json({
      tickets: {
        total: tickets.length,
        byStatus,
        byPriority,
      },
      reviews: {
        total: totalReviews,
        byPlatform: reviewsByPlatform,
        recent: reviewTickets.slice(0, 20),
      },
      agentPerformance,
    });
  } catch (err) {
    next(err);
  }
}
