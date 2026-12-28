import { isValidObjectId } from './groupValidators.js';

const normalizeString = (value) => (typeof value === 'string' ? value.trim() : '');

export const validateCreateSettlementInput = (body = {}) => {
  const errors = [];

  const groupId = normalizeString(body.groupId);
  if (!groupId || !isValidObjectId(groupId)) {
    errors.push('A valid group ID is required.');
  }

  const fromUser = normalizeString(body.fromUser);
  if (!fromUser || !isValidObjectId(fromUser)) {
    errors.push('A valid payer (fromUser) ID is required.');
  }

  const toUser = normalizeString(body.toUser);
  if (!toUser || !isValidObjectId(toUser)) {
    errors.push('A valid receiver (toUser) ID is required.');
  }

  if (fromUser && toUser && fromUser === toUser) {
    errors.push('Payer and receiver cannot be the same user.');
  }

  const amountNum = Number(body.amount);
  if (
    body.amount === undefined ||
    body.amount === null ||
    body.amount === '' ||
    !Number.isFinite(amountNum) ||
    !Number.isInteger(amountNum) ||
    amountNum <= 0
  ) {
    errors.push('Settlement amount must be a positive integer in paise.');
  }

  const notes = body.notes === undefined ? '' : normalizeString(body.notes);
  if (notes.length > 300) {
    errors.push('Notes must be at most 300 characters long.');
  }

  let settledAt = new Date();
  if (body.settledAt !== undefined && body.settledAt !== null && body.settledAt !== '') {
    const parsed = new Date(body.settledAt);
    if (Number.isNaN(parsed.getTime())) {
      errors.push('Please provide a valid settlement date.');
    } else {
      settledAt = parsed;
    }
  }

  const idempotencyKey =
    body.idempotencyKey !== undefined && body.idempotencyKey !== null
      ? normalizeString(body.idempotencyKey)
      : undefined;
  if (idempotencyKey && idempotencyKey.length > 120) {
    errors.push('Idempotency key must be at most 120 characters.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: {
      groupId,
      fromUser,
      toUser,
      amount: amountNum,
      notes,
      settledAt,
      idempotencyKey: idempotencyKey || undefined,
    },
  };
};
