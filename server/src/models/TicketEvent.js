import mongoose from 'mongoose';

export const TICKET_EVENT_ACTIONS = [
  'status_changed',
  'priority_changed',
  'category_changed',
  'assignee_changed',
  'assignment_requested',
  'assignment_accepted',
  'assignment_rejected',
  'assignment_cancelled',
  'email_sent',
  'email_delivered',
  'email_bounced',
  'email_opened',
  'email_clicked',
  'customer_replied',
];

const ticketEventSchema = new mongoose.Schema(
  {
    ticketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ticket',
      required: true,
      index: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    action: {
      type: String,
      enum: TICKET_EVENT_ACTIONS,
      required: true,
    },
    oldValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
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

ticketEventSchema.index({ ticketId: 1, createdAt: 1 });

export const TicketEvent = mongoose.model('TicketEvent', ticketEventSchema);
