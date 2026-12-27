# We Support — Support Ticketing Platform

**We Support** is a single-organization help desk and support operations platform built with the **MERN stack** using **JavaScript (ES Modules)**, **Tailwind CSS v4 + shadcn/ui (Light & Zinc Night Mode)**, **MongoDB Atlas + Mongoose**, **SendGrid (Outbound + Event Tracking)**, and **Gmail API (Inbound Support Inbox)**.

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Tech Stack](#2-tech-stack)
3. [Project Structure](#3-project-structure)
4. [Roles & Access Control](#4-roles--access-control)
5. [Authentication, Session & Security](#5-authentication-session--security)
6. [Real-Time Agent Availability, Break Limits & Monitoring](#6-real-time-agent-availability-break-limits--monitoring)
7. [Ticket Lifecycle & Business Rules](#7-ticket-lifecycle--business-rules)
8. [Assignment Request Workflow](#8-assignment-request-workflow)
9. [Hybrid Email Architecture (SendGrid + Gmail API)](#9-hybrid-email-architecture-sendgrid--gmail-api)
10. [Notifications, Bell Popover & Alerts](#10-notifications-bell-popover--alerts)
11. [Frontend Screens & Navigation](#11-frontend-screens--navigation)
12. [Data Models & Schemas](#12-data-models--schemas)
13. [Complete API Reference](#13-complete-api-reference)
14. [Environment Variables & Local Setup (No Docker)](#14-environment-variables--local-setup-no-docker)
15. [Testing & Verification](#15-testing--verification)

---

## 1. Architecture Overview

- **Agent-Operated Help Desk:** External customers do **not** have login accounts. They interact via email (Gmail inbound inbox) or phone/portal contact logged by support agents. All authenticated users in the system are either **`agent`** or **`admin`**.
- **Hybrid Email Flow:**
  - **Inbound (Gmail API):** Polls or syncs unread emails from the support Gmail inbox, extracts sender/subject/body/image attachments, detects customer replies (by `gmailThreadId` or `[TKT-XXXX]` in subject), and creates new email tickets assigned **round-robin** to online, available agents (or leaves them unassigned if no agent is online and available).
  - **Outbound (SendGrid v3 API):** Sends all customer emails (Acknowledgement, Need More Info, Unresponsive Follow-up, Resolution, Custom) with open and click tracking enabled. SendGrid Event Webhooks update delivery, bounce, open, and click counters on each ticket.
- **Real-Time Admin Monitoring (SSE + Heartbeat):** Active sessions send periodic heartbeats; logouts and stale sessions automatically transition agents to `offline`. Admin dashboards subscribe to a Server-Sent Events (SSE) stream (`/api/admin/stream`) for instant status updates without page reloads.

---

## 2. Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8, React Router DOM, Tailwind CSS v4, shadcn/ui primitives (`clsx`, `tailwind-merge`, `class-variance-authority`, `lucide-react`, `@radix-ui/react-slot`) |
| Backend | Node.js (ESM), Express 4 |
| Database | MongoDB Atlas, Mongoose 8 |
| Auth & Security | JWT in `httpOnly` cookies, `bcrypt` (12 rounds), double-submit CSRF (`csrfToken` + `X-CSRF-Token`), `express-rate-limit`, restricted CORS |
| Validation | Zod (API body, query, params) |
| Inbound Email | Gmail API (OAuth2 refresh token flow via native `fetch`) |
| Outbound Email | SendGrid v3 `/mail/send` + Event Webhook tracking |
| Testing | Vitest 3, Supertest 7 |

---

## 3. Project Structure

```text
SupportApp/
├── client/                         # React + Vite frontend
│   ├── index.html                  # App title ("We Support") + pre-paint dark-mode script
│   ├── vite.config.js              # Vite + Tailwind v4 + /api dev proxy to :5000
│   ├── .env.example                # Optional VITE_API_URL for split-origin deployments
│   └── src/
│       ├── api/
│       │   ├── client.js           # Fetch wrapper (credentials: include, cache: no-store, CSRF)
│       │   ├── auth.js             # Auth, availability, and heartbeat API calls
│       │   ├── tickets.js          # Tickets, notes, assign requests, email, Gmail sync, lookups
│       │   ├── notifications.js    # Notifications & Gmail inbox-status API calls
│       │   └── admin.js            # Admin config, agents, and insights API calls
│       ├── components/
│       │   ├── ui/                 # shadcn primitives (alert, badge, button, card, input, label, select, separator, textarea)
│       │   ├── AppLayout.jsx       # Authenticated shell (Sidebar + Navbar + AdminBreakMonitor + AgentAlertBanner)
│       │   ├── Sidebar.jsx         # Role-aware navigation sidebar + All Tickets notification dot
│       │   ├── Navbar.jsx          # Top bar + AgentStatusControl + NotificationBell + theme toggle
│       │   ├── navItems.js         # Agent (5 routes) & Admin (3 routes) navigation definitions
│       │   ├── AgentStatusControl.jsx  # Availability dropdown + live elapsed break timer
│       │   ├── AdminBreakMonitor.jsx   # Admin SSE + poll monitor + desktop Notification alerts
│       │   ├── AgentAlertBanner.jsx    # In-app alert banner on new ticket/assignment notifications
│       │   ├── NotificationBell.jsx    # Navbar bell + unread badge + popover notification list
│       │   ├── TicketBadges.jsx    # TicketIdBadge, StatusBadge, PriorityBadge
│       │   └── ProtectedRoute.jsx  # Auth & role route guard
│       ├── context/
│       │   ├── authContext.js / AuthContext.jsx         # Session state + 20s heartbeat
│       │   ├── themeContext.js / ThemeContext.jsx       # Light / Zinc Night mode persistence
│       │   └── notificationContext.js / NotificationContext.jsx # Notification & Gmail unread polling
│       ├── hooks/                  # useAuth, useTheme, useNotifications
│       ├── lib/
│       │   ├── utils.js            # cn() Tailwind class merge helper
│       │   ├── breakLimits.js      # Break limits (15m/45m/5m) + elapsed time formatter
│       │   └── emailTemplates.js   # 5 editable customer email templates
│       ├── pages/
│       │   ├── LoginPage.jsx
│       │   ├── RegisterPage.jsx
│       │   ├── DashboardPage.jsx       # Agent Home / Dashboard
│       │   ├── TicketsPage.jsx         # All Tickets + filters + Ticket ID search + Gmail sync
│       │   ├── NewTicketPage.jsx       # Agent ticket creation form
│       │   ├── TicketDetailPage.jsx    # Ticket detail, Send Email, Notes, Assign Requests, Properties
│       │   ├── ReviewsPage.jsx         # Agent Reviews & Performance
│       │   ├── ProfilePage.jsx         # Agent Profile & Assigned Tickets
│       │   ├── AdminConfigPage.jsx     # Admin Configuration (Categories, Sub-categories, Clients)
│       │   ├── AdminAgentsPage.jsx     # Admin Agent Availability & Break Monitoring
│       │   └── AdminInsightsPage.jsx   # Admin Insights, Reviews & Agent Performance
│       ├── App.jsx
│       └── main.jsx
├── server/                         # Node.js + Express + Mongoose backend (ESM)
│   ├── scripts/seed.js             # Idempotent seeder (admin user, categories, company clients)
│   ├── .env.example                # Backend environment template
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.js              # Environment loader + SLA/SendGrid/Gmail config
│   │   │   └── db.js               # Mongoose connect/disconnect helpers
│   │   ├── controllers/
│   │   │   ├── authController.js   # Register, login, logout, me, heartbeat, availability
│   │   │   ├── ticketController.js # Tickets, claim, assign requests, notes, email, Gmail sync
│   │   │   └── adminController.js  # Admin categories, clients, agents, insights
│   │   ├── middleware/
│   │   │   ├── auth.js             # JWT cookie verification + active user check
│   │   │   ├── roles.js            # requireRole(...) guard
│   │   │   ├── validate.js         # Zod schema validator middleware
│   │   │   ├── csrf.js             # Double-submit CSRF verification
│   │   │   ├── rateLimit.js        # Rate limiters for auth and ticket mutations
│   │   │   └── errors.js           # AppError + Mongoose/JWT error normalizer
│   │   ├── models/                 # User, Team, Client, Category, Counter, Ticket, Message, TicketEvent, Notification
│   │   ├── routes/                 # authRoutes, ticketRoutes, adminRoutes, notificationRoutes, lookupRoutes, webhookRoutes
│   │   ├── services/
│   │   │   ├── auth.js             # bcrypt + JWT + cookie helpers
│   │   │   ├── sla.js              # Calendar-hour SLA target calculator
│   │   │   ├── email.js            # SendGrid outbound + tracking + address parser
│   │   │   ├── gmail.js            # Gmail API OAuth2 + unread fetch + attachment retrieval
│   │   │   ├── realtime.js         # SSE broadcaster for admin live updates
│   │   │   └── ticket.js           # Core ticket, assignment request, email, and tracking logic
│   │   ├── validators/             # Zod schemas (auth.js, ticket.js, admin.js)
│   │   ├── app.js                  # Express app configuration
│   │   └── server.js               # Server startup + optional Gmail polling interval
│   └── tests/                      # Vitest + Supertest test suite
├── e2e/                            # Reserved for Playwright E2E tests
└── evals/                          # Reserved for AI eval datasets
```

---

## 4. Roles & Access Control

| Role | Self-Register? | Permissions & Workspace |
|---|---|---|
| `agent` | Yes (`/register`) | Accesses the 5 agent screens (`Home / Dashboard`, `All Tickets`, `Create Ticket`, `Reviews & Performance`, `My Profile`). Can create tickets, claim unassigned tickets, add notes with image attachments to any ticket, and update/assign/email/resolve tickets they currently hold. |
| `admin` | No (created via `npm run seed`) | Accesses **only** the 3 admin screens (`Configuration`, `Agent Availability`, `Insights & Performance`). Automatically redirected from `/` to `/admin/insights`. Cannot access agent ticket routes on the frontend, and has full `/api/admin/*` access on the backend. |

---

## 5. Authentication, Session & Security

- **httpOnly JWT Cookies:** `POST /api/auth/login` and `POST /api/auth/register` sign a JWT (`sub`, `role`) and store it in an `httpOnly` cookie (`token`) with configurable `SameSite` and `Secure` flags.
- **Role Safety on Registration:** `POST /api/auth/register` always creates `role: 'agent'` and ignores any `role` field sent in the request body.
- **CSRF Protection:** All mutating `/api/*` requests (except external `/api/webhooks/*`) require a matching `csrfToken` cookie and `X-CSRF-Token` header verified using `crypto.timingSafeEqual`. The frontend fetches `/api/auth/csrf` automatically.
- **Webhook Secret Verification:** `/api/webhooks/sendgrid/events` and `/api/webhooks/gmail/sync` check `SENDGRID_EVENT_WEBHOOK_SECRET` and `GMAIL_SYNC_SECRET` (via `?secret=` query param or `x-webhook-secret` header) when configured.
- **Rate Limiting:** Auth endpoints (`loginRateLimiter`) and ticket creation/reply/email endpoints (`ticketRateLimiter`) are protected with `express-rate-limit`.
- **Fetch Cache Disabled:** `client/src/api/client.js` sends `cache: 'no-store'` on all requests so live statuses and tickets are never served from browser cache.

---

## 6. Real-Time Agent Availability, Break Limits & Monitoring

### Agent Statuses & Break Limits

| Status | Value | Break Limit | Timer & Alert Behavior |
|---|---|---|---|
| Available | `available` | None | Default when logged in |
| Short Break | `short_break` | **15 minutes** | Live timer (`MM:SS / 15m`); turns red & triggers admin alert when exceeded |
| Lunch | `lunch` | **45 minutes** | Live timer (`MM:SS / 45m`); turns red & triggers admin alert when exceeded |
| Bio Break | `bio_break` | **5 minutes** | Live timer (`MM:SS / 5m`); turns red & triggers admin alert when exceeded |
| Training | `training` | Unlimited | Live timer (`MM:SS`); no limit alert |
| Team Meeting | `team_meeting` | Unlimited | Live timer (`MM:SS`); no limit alert |
| Offline | `offline` | N/A | Shown when agent logs out or heartbeat expires |

### Real-Time Presence & SSE
- **Heartbeat:** While signed in, `AuthContext` sends `POST /api/auth/heartbeat` every **20 seconds** (and on tab `visibilitychange` to `visible`), updating `user.lastSeenAt`.
- **Logout:** `POST /api/auth/logout` sets `availabilityStatus: 'offline'` and `lastSeenAt: null` before clearing the cookie.
- **Stale Cutoff (`AGENT_ONLINE_TIMEOUT_MS = 60s`):** Any agent whose `lastSeenAt` is missing or older than 60 seconds is treated as `offline` (`isOnline: false`) in both the Admin UI and round-robin assignment.
- **Instant Admin Updates (SSE):** `GET /api/admin/stream` pushes `agents_updated` events whenever an agent registers, logs in, logs out, changes status, or is activated/deactivated. `AdminAgentsPage`, `AdminInsightsPage`, and `AdminBreakMonitor` subscribe to this stream and re-fetch immediately without reloading.
- **Desktop Alerts:** `AdminBreakMonitor` checks active break timers every second. Once an agent exceeds their break limit (15m / 45m / 5m), it displays an in-app **Break Limit Exceeded** banner and fires a browser desktop `Notification` once per break session (when notification permission is granted).

---

## 7. Ticket Lifecycle & Business Rules

### Ticket Creation
- **Manual Creation (`POST /api/tickets`):**
  - Generates an immutable sequential Ticket ID (`TKT-0001`, `TKT-0002`, ...) using the `Counter` collection (`immutable: true` in Mongoose).
  - Auto-assigns the ticket to the creating agent (`assigneeId: user._id`, `assignedById: user._id`).
  - Sets `source: 'manual'` and `status: 'new'`.
  - **Customer Details (Mandatory to create):** `name`, `number`, `email`, and `client` (selected from active `clients` in MongoDB, or **Anonymous**).
  - **Attach Images (Optional):** Up to 5 images (`image/png`, `image/jpeg`, `image/webp`, `image/gif`, max 2 MB each).
  - **Issue Section (Optional on create, Mandatory to resolve/close):** `categoryId` dropdown, `subCategory` dropdown, and `rca` (Root Cause Analysis textarea notes).
  - **Review Links (Optional):** `G2`, `Capterra`, `Google`, and `Social` URL inputs (`http://` or `https://`).
- **Inbound Email Creation:** Creates a ticket with `source: 'email'` and `TKT-XXXX` ID, assigned round-robin to an online `available` agent (or unassigned if none are available).

### Ownership & Permissions on Existing Tickets
- **Ticket Holder Only:** Only the agent who currently holds the ticket (`ticket.assigneeId === user._id`) can:
  - Update ticket `status`, `priority`, `categoryId`, `subCategory`, `rca`, or `reviews` (`PATCH /api/tickets/:id`).
  - Send an assignment request (`POST /api/tickets/:id/assign-request`).
  - Send customer emails (`POST /api/tickets/:id/send-email`).
- **Unassigned Tickets:** Any agent can claim an unassigned ticket (`POST /api/tickets/:id/claim`), setting `assigneeId` and moving `new` → `open`.
- **Notes Open to Anyone:** Any authenticated agent can add a note (`POST /api/tickets/:id/messages`) with optional image attachments (up to 5 images, max 2 MB each). Note attachments render strictly as **Download** links (`<a download>`), not inline images.

### Statuses, SLA Targets & Resolution Guards
- **Statuses:** `new`, `open`, `pending`, `resolved`, `closed`.
- **SLA First-Response Targets (calendar hours, configurable via `SLA_HOURS_*`):**
  - `urgent`: `1h` | `high`: `4h` | `medium`: `8h` | `low`: `24h`
- **Automatic Transitions:**
  - Accepting an assignment request or claiming an unassigned ticket moves `new` → `open`.
  - Sending a customer email or a note by the ticket holder sets `firstRespondedAt` (if unset) and moves `new` → `open`.
  - A customer reply via Gmail moves `pending` or `resolved` back to `open`.
  - `closed` tickets reject new notes, assignment requests, and customer emails (`400 TICKET_CLOSED`).
- **Mandatory Resolution / Close Requirements:**
  - Moving a ticket to `resolved` or `closed` requires **both**:
    1. A complete **Issue** section (`categoryId`, `subCategory`, and `rca` notes) — otherwise `400 ISSUE_SECTION_REQUIRED`.
    2. At least one outbound customer email sent (`customerEmailSentAt`) — otherwise `400 CUSTOMER_EMAIL_REQUIRED`.
  - Review links remain **optional** to resolve.

---

## 8. Assignment Request Workflow

Direct `assigneeId` changes via `PATCH /api/tickets/:id` are blocked (`400`). Reassigning a ticket works strictly as an accept/reject handoff request:

1. **Request Assignment (`POST /api/tickets/:id/assign-request`):**
   - Only the current ticket holder (`assigneeId`) can send a request.
   - Requires a target agent (`toAgentId`) and a mandatory **Handoff Note** (`note`).
   - Sets `ticket.assignmentRequest` to `status: 'pending'`, appends an `assignment_request` card (heading + note) to the conversation, logs `assignment_requested` in `ticketEvents`, and notifies the target agent.
2. **Respond (`POST /api/tickets/:id/assign-request/respond`):**
   - Only the target agent (`toAgentId`) can accept or reject.
   - **Accept:** Transfers `assigneeId` to `toAgentId`, sets `assignedById` to `fromAgentId`, moves `new` → `open`, appends an `assignment_accepted` card, logs `assignment_accepted` + `assignee_changed`, and notifies the sender.
   - **Reject:** Requires a **mandatory rejection note** (`note`, min 2 chars; `400 REJECTION_NOTE_REQUIRED`). Keeps `assigneeId` unchanged, appends an `assignment_rejected` card with heading + rejection reason to the conversation, logs `assignment_rejected`, and notifies the sender.
3. **Cancel (`DELETE /api/tickets/:id/assign-request`):**
   - The ticket holder / requesting agent can cancel a pending request.

---

## 9. Hybrid Email Architecture (SendGrid + Gmail API)

### Outbound: SendGrid (`server/src/services/email.js`)
- `POST /api/tickets/:id/send-email` sends emails via SendGrid v3 `/mail/send` with:
  - `open_tracking: { enable: true }`
  - `click_tracking: { enable: true, enable_text: false }`
  - `custom_args: { ticketId, ticketNumber }`
- In non-production (`NODE_ENV !== 'production'`, or when `SENDGRID_API_KEY` is unset / `NODE_ENV=test`), outbound emails are logged/mocked so local dev and tests run without external calls.
- **Editable Email Templates (`client/src/lib/emailTemplates.js`):**
  - **Acknowledgement Email**
  - **Need More Information**
  - **Unresponsive / Follow-up Email**
  - **Resolution Email** (auto-includes the ticket's `rca` notes)
  - **Custom Email**
  - Agents can edit `To`, `Subject`, and `Message` before sending via **Send Email** or **Send Email & Resolve**.
- **Event Tracking Webhook (`POST /api/webhooks/sendgrid/events`):**
  - Processes SendGrid Event Webhook arrays (`delivered`, `bounce`, `dropped`, `open`, `click`), updates `ticket.emailTracking`, and logs `email_delivered`, `email_bounced`, `email_opened`, and `email_clicked` in `ticketEvents`.

### Inbound: Gmail API (`server/src/services/gmail.js`)
- Uses OAuth2 refresh-token credentials (`GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_USER_EMAIL`).
- Fetches unread inbox messages (`in:inbox is:unread`), decodes `text/plain` / `text/html` bodies, retrieves image attachments (PNG/JPEG/WEBP/GIF up to 2 MB), and marks processed messages read.
- **Reply Detection (`processInboundGmailMessage`):**
  - Deduplicates by `gmailMessageId`.
  - Matches existing tickets by `gmailThreadId` or `[TKT-XXXX]` in the email subject.
  - Matching replies append a `customer_reply` entry to the conversation, reopen `pending`/`resolved` tickets to `open`, and notify the assigned agent.
- **Round-Robin Assignment (`pickRoundRobinAvailableAgent`):**
  - New email tickets are assigned round-robin (via atomic `Counter` `emailRoundRobin`) across agents who are `role: 'agent'`, `isActive: true`, `availabilityStatus: 'available'`, and online (`lastSeenAt` within 60s).
  - If no agents are online & available, the ticket stays unassigned (`assigneeId: null`, `status: 'new'`).
- **Sync Triggers:**
  - **Manual UI Button:** **Sync Gmail Inbox** on `All Tickets` (`POST /api/tickets/sync-gmail`).
  - **External Cron / Webhook:** `POST /api/webhooks/gmail/sync`.
  - **Background Polling:** Automatic interval in `server.js` when `GMAIL_POLL_INTERVAL_SECONDS > 0` and Gmail credentials are set.

---

## 10. Notifications, Bell Popover & Alerts

- **Navbar Notification Bell (`NotificationBell.jsx`):** Shows an unread counter badge and opens a popover listing the agent's notifications (`ticket_assigned`, `assignment_request`, `customer_reply`), with click-to-open ticket + auto-mark-read and **Mark all read**.
- **In-App Assignment Alert (`AgentAlertBanner.jsx`):** Displays a live banner when a new ticket or assignment request arrives for the agent (plus a desktop `Notification` if permitted).
- **Notification Dots:**
  - **All Tickets** link in the sidebar displays a notification dot when `unreadCount > 0` or `hasUnreadGmail` is true.
  - **Sync Gmail Inbox** button displays a notification dot when `GET /api/tickets/inbox-status` detects unread emails in the Gmail inbox.

---

## 11. Frontend Screens & Navigation

### Agent Screens
1. **Home / Dashboard (`/`):** Logged-in agent's personal stats (`My Total Tickets`, `My New & Open`, `My Pending`, `My Resolved & Closed`), **Incoming Assignment Requests** (Accept / Reject with note), **Assigned Tickets** (strictly tickets assigned to you by others or tickets you are assigning, with `All Assigned` / `Assigned to Me` / `Assigned by Me` tabs), and **My Recent Tickets**.
2. **All Tickets (`/tickets`):** Defaults to the logged-in agent's tickets (switch **Agent** dropdown to **All Agents** to see all tickets). Includes **Ticket ID search bar**, dropdown filters for **Agent**, **Status**, **Client** (company clients + Anonymous), and **Date Range** (**All Time**, **Today**, **Yesterday**, **Last 7 Days**, **Custom Range** with **From Date** / **To Date** calendar pickers), plus **Sync Gmail Inbox**.
3. **Create Ticket (`/tickets/new`):** Sections for **Customer Details** (mandatory), **Ticket Details**, **Issue** (optional on create), **Attach Images** (optional), and **Review Links** (`G2`, `Capterra`, `Google`, `Social`, optional).
4. **Ticket Detail (`/tickets/:id`):** Header with `TicketIdBadge` + `Inbound Email` badge, **Pending Assignment Request** banner, **Customer Details**, **Issue**, **Ticket Attachments** (download links), **Review Links**, **Send Email to Customer** (templates + SendGrid tracking badges), **Conversation** (notes + structured assignment/rejection/email/customer-reply cards + downloadable note attachments), **Add Note** composer, **Properties** sidebar (with **Claim Unassigned Ticket** when unassigned), **Request Assignment** sidebar, **Update Issue & Reviews** sidebar, and **Activity Log**.
5. **Reviews & Performance (`/reviews`):** Agent ticket resolution stats and collected review links.
6. **My Profile (`/profile`):** Account info, `AgentStatusControl`, Light/Night theme toggle, sign out, and assigned tickets.

### Admin Screens (Admin-Only)
1. **Configuration (`/admin/config`):** Create/delete categories, add/remove sub-categories, and create/activate/deactivate company clients.
2. **Agent Availability (`/admin/agents`):** Live SSE-powered monitor showing each agent's status (`Available`, `Short Break`, `Lunch`, `Bio Break`, `Training`, `Team Meeting`, `Offline`), live duration timer, break limit, **Over Limit** badge, and Active/Inactive toggle.
3. **Insights & Performance (`/admin/insights`):** Live organization-wide ticket KPIs, status/priority breakdowns, review platform counts, **Agent Performance** table (assigned, open, resolved, resolution %, avg first response minutes, reviews collected), and recent review links.

### Theme
- **Light Mode** and **Zinc Night Mode** (`dark` class on `<html>` with pre-paint flash-prevention script in `client/index.html` and `localStorage` persistence).

---

## 12. Data Models & Schemas

All collections include `createdAt` and `updatedAt` timestamps.

| Collection | Key Fields |
|---|---|
| `users` | `name`, `email` (unique), `passwordHash` (`select: false`), `role` (`agent`, `admin`), `teamId`, `isActive`, `availabilityStatus` (`available`, `short_break`, `lunch`, `bio_break`, `training`, `team_meeting`, `offline`), `statusChangedAt`, `lastSeenAt` |
| `teams` | `name` (unique) |
| `clients` | `name` (unique), `isActive` |
| `categories` | `name` (unique), `subCategories` (`[String]`), `defaultTeamId` |
| `counters` | `_id` (`'ticketNumber'`, `'emailRoundRobin'`), `seq` |
| `tickets` | `ticketNumber` (`TKT-XXXX`, unique, `immutable: true`), `subject`, `description`, `status`, `priority`, `source` (`manual`, `email`), `customerDetails` (`name`, `number`, `email`, `clientId`, `clientName`, `isAnonymousClient`), `categoryId`, `subCategory`, `rca`, `images`, `reviews` (`g2`, `capterra`, `google`, `social`), `createdById`, `assigneeId`, `assignedById`, `assignmentRequest`, `teamId`, `firstResponseDueAt`, `firstRespondedAt`, `customerEmailSentAt`, `emailTracking`, `gmailThreadId`, `gmailMessageIds` |
| `messages` | `ticketId`, `authorId`, `senderName`, `senderEmail`, `kind` (`note`, `email_sent`, `customer_reply`, `assignment_request`, `assignment_accepted`, `assignment_rejected`), `heading`, `body`, `attachments` |
| `ticketEvents` | `ticketId`, `actorId`, `action`, `oldValue`, `newValue`, `note` |
| `notifications` | `userId`, `ticketId`, `ticketNumber`, `type`, `title`, `message`, `read` |

---

## 13. Complete API Reference

All endpoints are prefixed with `/api`.

### Health & Auth
- `GET /api/health` — Server health check
- `GET /api/auth/csrf` — Issue CSRF cookie & token
- `POST /api/auth/register` — Register a new `agent` (rate-limited)
- `POST /api/auth/login` — Login, set `httpOnly` JWT cookie, mark `available` (rate-limited)
- `POST /api/auth/logout` — Mark `offline`, clear `lastSeenAt` & cookie
- `GET /api/auth/me` — Get current user & refresh `lastSeenAt`
- `POST /api/auth/heartbeat` — Refresh `lastSeenAt`
- `PATCH /api/auth/availability` — Update `availabilityStatus` & `statusChangedAt`

### Lookups (`agent`, `admin`)
- `GET /api/clients` — Active company clients
- `GET /api/categories` — Categories & sub-categories
- `GET /api/agents` — Active agents with availability status

### Tickets, Notes, Assignment & Email (`agent`, `admin`)
- `GET /api/tickets` — List tickets (`?status=&priority=&assignee=&client=&dateRange=&startDate=&endDate=&q=&page=&limit=`)
- `POST /api/tickets` — Create manual ticket (auto-assigned to creator)
- `GET /api/tickets/inbox-status` — Check unread Gmail inbox status
- `POST /api/tickets/sync-gmail` — Sync unread Gmail messages into tickets/replies
- `GET /api/tickets/:id` — Get ticket details
- `PATCH /api/tickets/:id` — Update ticket properties (ticket holder only; direct `assigneeId` blocked)
- `POST /api/tickets/:id/claim` — Claim an unassigned ticket
- `POST /api/tickets/:id/assign-request` — Request assignment with mandatory note (ticket holder only)
- `POST /api/tickets/:id/assign-request/respond` — Accept or reject assignment request (target agent only; rejection requires note)
- `DELETE /api/tickets/:id/assign-request` — Cancel pending assignment request
- `GET /api/tickets/:id/messages` — List conversation notes/emails/events
- `POST /api/tickets/:id/messages` — Add note with optional image attachments (any agent)
- `POST /api/tickets/:id/send-email` — Send outbound customer email via SendGrid (ticket holder only; optional `markResolved`)
- `GET /api/tickets/:id/events` — List ticket audit events

### Notifications (`agent`, `admin`)
- `GET /api/notifications` — List latest 30 notifications + `unreadCount`
- `PATCH /api/notifications/:id/read` — Mark one notification read
- `POST /api/notifications/read-all` — Mark all notifications read

### Admin (`admin` only)
- `GET /api/admin/stream` — SSE stream for real-time agent updates
- `GET /api/admin/categories` | `POST /api/admin/categories` | `PATCH /api/admin/categories/:id` | `DELETE /api/admin/categories/:id`
- `GET /api/admin/clients` | `POST /api/admin/clients` | `PATCH /api/admin/clients/:id`
- `GET /api/admin/agents` | `PATCH /api/admin/agents/:id`
- `GET /api/admin/insights` — Organization ticket, review, and agent performance metrics

### Webhooks (No CSRF cookie; optional secret check)
- `POST /api/webhooks/sendgrid/events` — SendGrid Event Webhook (delivered, bounce, dropped, open, click)
- `POST /api/webhooks/gmail/sync` — External trigger for Gmail inbox sync

---

## 14. Environment Variables & Local Setup (No Docker)

### 1. Configure Environment Files
Copy `server/.env.example` to `server/.env` and fill in your values:

- **Core:** `PORT`, `NODE_ENV`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`
- **Seed Admin:** `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`
- **SLA Hours:** `SLA_HOURS_URGENT=1`, `SLA_HOURS_HIGH=4`, `SLA_HOURS_MEDIUM=8`, `SLA_HOURS_LOW=24`
- **SendGrid:** `SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL`, `SENDGRID_FROM_NAME`, `SENDGRID_EVENT_WEBHOOK_SECRET`
- **Gmail API:** `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_USER_EMAIL`, `GMAIL_POLL_INTERVAL_SECONDS`, `GMAIL_SYNC_SECRET`

*(For Google OAuth2 Playground token generation, add `https://developers.google.com/oauthplayground` as an Authorized Redirect URI with scope `https://www.googleapis.com/auth/gmail.modify`.)*

### 2. Install Dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 3. Seed Initial Admin, Categories & Clients

```bash
cd server
npm run seed
```

### 4. Run Dev Servers

```bash
# Terminal 1: API Server (http://localhost:5000)
cd server && npm run dev

# Terminal 2: Vite Client (http://localhost:5173, proxies /api -> :5000)
cd client && npm run dev
```

---

## 15. Testing & Verification

```bash
# Server unit & API test suite (Vitest + Supertest)
cd server && npm test

# Client ESLint & production Vite build
cd client && npm run lint && npm run build
```
