import mongoose from 'mongoose';

export const MESSAGE_KINDS = [
  'note',
  'email_sent',
  'customer_reply',
  'assignment_request',
  'assignment_accepted',
  'assignment_rejected',
];

const attachmentSchema = new mongoose.Schema(
  {
    key: { type: String, default: '' },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    size: { type: Number, required: true },
    mimeType: { type: String, required: true },
    dataUrl: { type: String, default: '' },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    ticketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ticket',
      required: true,
      index: true,
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    senderName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    senderEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    kind: {
      type: String,
      enum: MESSAGE_KINDS,
      default: 'note',
      required: true,
    },
    heading: {
      type: String,
      trim: true,
      maxlength: 200,
      default: '',
    },
    body: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 10000,
    },
    attachments: {
      type: [attachmentSchema],
      default: [],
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

messageSchema.index({ ticketId: 1, createdAt: 1 });

export const Message = mongoose.model('Message', messageSchema);
