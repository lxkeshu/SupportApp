import mongoose from 'mongoose';

export const TICKET_STATUSES = ['new', 'open', 'pending', 'resolved', 'closed'];
export const TICKET_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
export const TICKET_SOURCES = ['manual', 'email'];
export const ASSIGNMENT_REQUEST_STATUSES = ['pending', 'accepted', 'rejected', 'cancelled'];

const customerDetailsSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    number: { type: String, required: true, trim: true, maxlength: 30 },
    email: { type: String, required: true, lowercase: true, trim: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
    clientName: { type: String, trim: true, default: 'Anonymous' },
    isAnonymousClient: { type: Boolean, default: false },
  },
  { _id: false }
);

const ticketImageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    dataUrl: { type: String, required: true },
  },
  { _id: false }
);

const reviewsSchema = new mongoose.Schema(
  {
    g2: { type: String, trim: true, default: '' },
    capterra: { type: String, trim: true, default: '' },
    google: { type: String, trim: true, default: '' },
    social: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const assignmentRequestSchema = new mongoose.Schema(
  {
    toAgentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    fromAgentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, required: true, trim: true, maxlength: 2000 },
    status: {
      type: String,
      enum: ASSIGNMENT_REQUEST_STATUSES,
      default: 'pending',
      required: true,
    },
    requestedAt: { type: Date, default: Date.now },
    respondedAt: { type: Date, default: null },
    responseNote: { type: String, trim: true, maxlength: 2000, default: '' },
  },
  { _id: false }
);

const emailTrackingSchema = new mongoose.Schema(
  {
    deliveredCount: { type: Number, default: 0 },
    bounceCount: { type: Number, default: 0 },
    openCount: { type: Number, default: 0 },
    clickCount: { type: Number, default: 0 },
    lastEvent: { type: String, default: '' },
    lastEventAt: { type: Date, default: null },
    lastBounceReason: { type: String, default: '' },
  },
  { _id: false }
);

const ticketSchema = new mongoose.Schema(
  {
    ticketNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
      immutable: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 10000,
    },
    status: {
      type: String,
      enum: TICKET_STATUSES,
      default: 'new',
      required: true,
      index: true,
    },
    priority: {
      type: String,
      enum: TICKET_PRIORITIES,
      default: 'medium',
      required: true,
    },
    customerDetails: {
      type: customerDetailsSchema,
      required: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
    },
    subCategory: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    rca: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    images: {
      type: [ticketImageSchema],
      default: [],
    },
    reviews: {
      type: reviewsSchema,
      default: () => ({ g2: '', capterra: '', google: '', social: '' }),
    },
    createdById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    source: {
      type: String,
      enum: TICKET_SOURCES,
      default: 'manual',
      required: true,
    },
    customerEmailSentAt: {
      type: Date,
      default: null,
    },
    emailTracking: {
      type: emailTrackingSchema,
      default: () => ({}),
    },
    gmailThreadId: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    gmailMessageIds: {
      type: [String],
      default: [],
    },
    assigneeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignmentRequest: {
      type: assignmentRequestSchema,
      default: null,
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    firstResponseDueAt: {
      type: Date,
      default: null,
    },
    firstRespondedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

ticketSchema.index({ createdAt: -1 });
ticketSchema.index({ 'customerDetails.email': 1 });

export const Ticket = mongoose.model('Ticket', ticketSchema);
