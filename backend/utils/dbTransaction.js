import mongoose from 'mongoose';

const isStandaloneTransactionError = (error) => {
  if (!error) return false;
  const msg = String(error.message || '');
  return (
    error.code === 20 ||
    msg.includes('Transaction numbers are only allowed on a replica set member') ||
    msg.includes('does not support retryable writes') ||
    msg.includes('standalone')
  );
};

/**
 * Runs an operation inside a MongoDB transaction when supported (replica set / Atlas).
 * Falls back cleanly to a non-transactional call on standalone local MongoDB instances.
 */
export const runWithOptionalTransaction = async (operation) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return { result, usedTransaction: true };
  } catch (error) {
    if (isStandaloneTransactionError(error)) {
      const result = await operation(null);
      return { result, usedTransaction: false };
    }
    throw error;
  } finally {
    await session.endSession();
  }
};
