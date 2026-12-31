import mongoose from 'mongoose';

const paymentOrderSchema = new mongoose.Schema(
  {
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
      index: true,
    },
    fromUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    toUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Authoritative server-calculated amount in integer paise
    amountPaise: {
      type: Number,
      required: true,
      min: [1, 'Amount must be positive.'],
      validate: {
        validator: (value) => Number.isInteger(value) && value > 0,
        message: 'Amount must be a positive integer in paise.',
      },
    },
    maxPayablePaise: {
      type: Number,
      required: true,
      min: [1, 'Max payable must be positive.'],
      validate: {
        validator: (value) => Number.isInteger(value) && value > 0,
        message: 'Max payable must be a positive integer in paise.',
      },
    },
    currency: {
      type: String,
      enum: ['INR'],
      default: 'INR',
    },
    razorpayOrderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    razorpayPaymentId: {
      type: String,
      default: null,
      trim: true,
    },
    status: {
      type: String,
      enum: ['created', 'pending', 'captured', 'failed', 'cancelled'],
      default: 'created',
    },
    failureReason: {
      type: String,
      default: null,
      trim: true,
    },
    settlementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Settlement',
      default: null,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
  },
  { timestamps: true }
);

const PaymentOrder = mongoose.model('PaymentOrder', paymentOrderSchema);

export default PaymentOrder;
