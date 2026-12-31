import mongoose from 'mongoose';
import { SPLIT_TYPES, TOTAL_PERCENTAGE_BPS } from '../utils/splitCalculator.js';

export { SPLIT_TYPES };

export const EXPENSE_CATEGORIES = [
  'food',
  'travel',
  'rent',
  'utilities',
  'groceries',
  'entertainment',
  'shopping',
  'health',
  'other',
];

const formatUserRef = (value) => {
  if (!value) return null;
  if (typeof value === 'object' && value._id) {
    return {
      id: value._id.toString(),
      name: value.name,
      email: value.email,
      avatar: value.avatar ?? null,
    };
  }
  return value.toString();
};

const formatGroupRef = (value) => {
  if (!value) return null;
  if (typeof value === 'object' && value._id) {
    return {
      id: value._id.toString(),
      name: value.name,
      color: value.color ?? '#e3f0ff',
      illustration: value.illustration ?? 'blue',
    };
  }
  return value.toString();
};

const formatParticipant = (participant) => {
  if (!participant) return null;
  const user = formatUserRef(participant.user ?? participant);
  const formatted = {
    user,
    share: typeof participant.share === 'number' ? participant.share : 0,
  };
  if (typeof participant.percentageBps === 'number') {
    formatted.percentageBps = participant.percentageBps;
    formatted.percentage = participant.percentageBps / 100;
  }
  if (typeof participant.sharesCount === 'number') {
    formatted.sharesCount = participant.sharesCount;
  }
  return formatted;
};

const participantSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Share amount stored in integer paise (e.g., ₹200.00 -> 20000)
    share: {
      type: Number,
      required: true,
      min: [0, 'Participant share cannot be negative.'],
      validate: {
        validator: Number.isInteger,
        message: 'Participant share must be an integer (paise).',
      },
    },
    // Optional integer basis points (100% = 10000 bps) stored for percentage splits
    percentageBps: {
      type: Number,
      min: [0, 'Percentage basis points cannot be negative.'],
      max: [TOTAL_PERCENTAGE_BPS, 'Percentage basis points cannot exceed 10000.'],
      validate: {
        validator: (value) => value === undefined || value === null || Number.isInteger(value),
        message: 'Percentage basis points must be an integer.',
      },
    },
    // Optional positive integer ratio weight stored for shares splits
    sharesCount: {
      type: Number,
      min: [1, 'Share count must be at least 1.'],
      validate: {
        validator: (value) => value === undefined || value === null || Number.isInteger(value),
        message: 'Share count must be an integer.',
      },
    },
  },
  { _id: false }
);

const expenseSchema = new mongoose.Schema(
  {
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: [true, 'Group ID is required.'],
      index: true,
    },
    description: {
      type: String,
      required: [true, 'Expense description is required.'],
      trim: true,
      minlength: [2, 'Description must be at least 2 characters long.'],
      maxlength: [120, 'Description must be at most 120 characters long.'],
    },
    // Always stored in integer paise (e.g., ₹100.50 -> 10050)
    amount: {
      type: Number,
      required: [true, 'Expense amount is required.'],
      min: [1, 'Expense amount must be positive.'],
      validate: {
        validator: (value) => Number.isInteger(value) && value > 0,
        message: 'Expense amount must be a positive integer in paise.',
      },
    },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Payer is required.'],
    },
    participants: {
      type: [participantSchema],
      required: [true, 'At least one participant is required.'],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one participant is required.',
      },
    },
    splitType: {
      type: String,
      enum: SPLIT_TYPES,
      default: 'equal',
    },
    category: {
      type: String,
      enum: EXPENSE_CATEGORIES,
      default: 'other',
    },
    date: {
      type: Date,
      default: Date.now,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Notes must be at most 500 characters long.'],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        ret.groupId = formatGroupRef(ret.groupId);
        ret.paidBy = formatUserRef(ret.paidBy);
        ret.createdBy = formatUserRef(ret.createdBy);
        ret.participants = Array.isArray(ret.participants)
          ? ret.participants.map(formatParticipant)
          : [];
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

expenseSchema.index({ groupId: 1, date: -1, createdAt: -1 });
expenseSchema.index({ groupId: 1, category: 1 });
expenseSchema.index({ groupId: 1, paidBy: 1 });
expenseSchema.index({ 'participants.user': 1, date: -1 });

expenseSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    groupId: formatGroupRef(this.groupId),
    description: this.description,
    amount: this.amount,
    paidBy: formatUserRef(this.paidBy),
    participants: Array.isArray(this.participants)
      ? this.participants.map(formatParticipant)
      : [],
    splitType: this.splitType,
    category: this.category,
    date: this.date,
    notes: this.notes ?? '',
    createdBy: formatUserRef(this.createdBy),
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Expense = mongoose.model('Expense', expenseSchema);

export default Expense;
