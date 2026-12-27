import mongoose from 'mongoose';

export const USER_ROLES = ['agent', 'admin'];
export const AGENT_STATUSES = [
  'available',
  'short_break',
  'lunch',
  'bio_break',
  'training',
  'team_meeting',
  'offline',
];

export const BREAK_LIMIT_MINUTES = {
  available: null,
  short_break: 15,
  lunch: 45,
  bio_break: 5,
  training: null,
  team_meeting: null,
  offline: null,
};

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'agent',
      required: true,
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    availabilityStatus: {
      type: String,
      enum: AGENT_STATUSES,
      default: 'available',
      required: true,
    },
    statusChangedAt: {
      type: Date,
      default: Date.now,
    },
    lastSeenAt: {
      type: Date,
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      },
    },
  }
);

export const User = mongoose.model('User', userSchema);
