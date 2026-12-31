import mongoose from 'mongoose';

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

const settlementSchema = new mongoose.Schema(
  {
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: [true, 'Group ID is required.'],
      index: true,
    },
    fromUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Payer (fromUser) is required.'],
    },
    toUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Receiver (toUser) is required.'],
    },
    // Always stored in integer paise
    amount: {
      type: Number,
      required: [true, 'Settlement amount is required.'],
      min: [1, 'Settlement amount must be positive.'],
      validate: {
        validator: (value) => Number.isInteger(value) && value > 0,
        message: 'Settlement amount must be a positive integer in paise.',
      },
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Notes must be at most 300 characters long.'],
    },
    settledAt: {
      type: Date,
      default: Date.now,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Optional client-supplied idempotency key to prevent duplicate submissions
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: [120, 'Idempotency key is too long.'],
      default: undefined,
    },
    paymentMethod: {
      type: String,
      enum: ['manual', 'upi', 'razorpay_test'],
      default: 'manual',
    },
    isTestPayment: {
      type: Boolean,
      default: false,
    },
    razorpayOrderId: {
      type: String,
      trim: true,
      default: undefined,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
      default: undefined,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        ret.groupId = ret.groupId?._id ? ret.groupId._id.toString() : ret.groupId?.toString();
        ret.fromUser = formatUserRef(ret.fromUser);
        ret.toUser = formatUserRef(ret.toUser);
        ret.recordedBy = formatUserRef(ret.recordedBy);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

settlementSchema.index({ groupId: 1, settledAt: -1, createdAt: -1 });
settlementSchema.index(
  { groupId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);
settlementSchema.index(
  { razorpayPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: { razorpayPaymentId: { $type: 'string' } },
  }
);

settlementSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    groupId: this.groupId?._id ? this.groupId._id.toString() : this.groupId?.toString(),
    fromUser: formatUserRef(this.fromUser),
    toUser: formatUserRef(this.toUser),
    amount: this.amount,
    notes: this.notes ?? '',
    settledAt: this.settledAt,
    recordedBy: formatUserRef(this.recordedBy),
    paymentMethod: this.paymentMethod || 'manual',
    isTestPayment: Boolean(this.isTestPayment),
    razorpayOrderId: this.razorpayOrderId || null,
    razorpayPaymentId: this.razorpayPaymentId || null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Settlement = mongoose.model('Settlement', settlementSchema);

export default Settlement;
