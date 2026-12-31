import mongoose from 'mongoose';
import { EXPENSE_CATEGORIES } from './Expense.js';

export const BUDGET_CATEGORIES = ['overall', ...EXPENSE_CATEGORIES];

const budgetSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required.'],
      index: true,
    },
    category: {
      type: String,
      enum: BUDGET_CATEGORIES,
      default: 'overall',
    },
    // Monthly limit stored in integer paise (e.g., ₹20,000 -> 2000000)
    monthlyLimit: {
      type: Number,
      required: [true, 'Monthly budget limit is required.'],
      min: [1, 'Monthly budget limit must be positive.'],
      validate: {
        validator: (value) => Number.isInteger(value) && value > 0,
        message: 'Monthly budget limit must be a positive integer in paise.',
      },
    },
    currency: {
      type: String,
      enum: ['INR'],
      default: 'INR',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        ret.userId = ret.userId.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

budgetSchema.index({ userId: 1, category: 1 }, { unique: true });

budgetSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    userId: this.userId.toString(),
    category: this.category,
    monthlyLimit: this.monthlyLimit,
    currency: this.currency,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Budget = mongoose.model('Budget', budgetSchema);

export default Budget;
