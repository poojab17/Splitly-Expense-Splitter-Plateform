import { EXPENSE_CATEGORIES } from '../models/Expense.js';
import { SPLIT_TYPES, normalizeSplitType } from '../utils/splitCalculator.js';
import { isValidObjectId } from './groupValidators.js';

const normalizeString = (value) => (typeof value === 'string' ? value.trim() : '');

const parsePositiveIntegerPaise = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num <= 0) {
    return null;
  }
  return num;
};

const normalizeParticipants = (rawParticipants) => {
  if (!Array.isArray(rawParticipants)) {
    return { participants: [], error: 'Participants must be an array.' };
  }

  if (rawParticipants.length === 0) {
    return { participants: [], error: 'Select at least one participant.' };
  }

  const seen = new Set();
  const participants = [];

  for (const item of rawParticipants) {
    const userId =
      typeof item === 'string'
        ? item.trim()
        : item && typeof item === 'object' && typeof item.user === 'string'
          ? item.user.trim()
          : '';

    if (!userId || !isValidObjectId(userId)) {
      return { participants: [], error: 'One or more participant IDs are invalid.' };
    }

    if (seen.has(userId)) {
      return { participants: [], error: 'Duplicate participants are not allowed.' };
    }

    seen.add(userId);
    const entry = { user: userId };

    if (item && typeof item === 'object') {
      if (item.share !== undefined) entry.share = item.share;
      if (item.percentage !== undefined) entry.percentage = item.percentage;
      if (item.percentageBps !== undefined) entry.percentageBps = item.percentageBps;
      if (item.sharesCount !== undefined) entry.sharesCount = item.sharesCount;
    }

    participants.push(entry);
  }

  return { participants, error: null };
};

const parseDateValue = (value) => {
  if (value === undefined || value === null || value === '') {
    return { date: new Date(), error: null };
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { date: null, error: 'Please provide a valid date.' };
  }
  return { date: parsed, error: null };
};

export const validateCreateExpenseInput = (body = {}) => {
  const errors = [];

  const groupId = normalizeString(body.groupId);
  if (!groupId || !isValidObjectId(groupId)) {
    errors.push('A valid group ID is required.');
  }

  const description = normalizeString(body.description);
  if (!description) {
    errors.push('Expense description is required.');
  } else if (description.length < 2) {
    errors.push('Description must be at least 2 characters long.');
  } else if (description.length > 120) {
    errors.push('Description must be at most 120 characters long.');
  }

  const amount = parsePositiveIntegerPaise(body.amount);
  if (amount === null) {
    errors.push('Amount must be a positive integer in paise.');
  }

  const paidBy = normalizeString(body.paidBy);
  if (!paidBy || !isValidObjectId(paidBy)) {
    errors.push('A valid payer is required.');
  }

  const { participants, error: participantError } = normalizeParticipants(body.participants);
  if (participantError) {
    errors.push(participantError);
  }

  const splitType = normalizeSplitType(body.splitType);
  if (!SPLIT_TYPES.includes(splitType)) {
    errors.push(`Invalid split type. Allowed values: ${SPLIT_TYPES.join(', ')}.`);
  }

  const category = body.category ? normalizeString(body.category).toLowerCase() : 'other';
  if (!EXPENSE_CATEGORIES.includes(category)) {
    errors.push(`Invalid category. Allowed values: ${EXPENSE_CATEGORIES.join(', ')}.`);
  }

  const { date, error: dateError } = parseDateValue(body.date);
  if (dateError) {
    errors.push(dateError);
  }

  const notes = body.notes === undefined ? '' : normalizeString(body.notes);
  if (notes.length > 500) {
    errors.push('Notes must be at most 500 characters long.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: {
      groupId,
      description,
      amount,
      paidBy,
      participants,
      splitType,
      category,
      date,
      notes,
    },
  };
};

export const validateUpdateExpenseInput = (body = {}) => {
  const errors = [];
  const sanitized = {};

  if (body.description !== undefined) {
    const description = normalizeString(body.description);
    if (!description) {
      errors.push('Expense description cannot be empty.');
    } else if (description.length < 2) {
      errors.push('Description must be at least 2 characters long.');
    } else if (description.length > 120) {
      errors.push('Description must be at most 120 characters long.');
    } else {
      sanitized.description = description;
    }
  }

  if (body.amount !== undefined) {
    const amount = parsePositiveIntegerPaise(body.amount);
    if (amount === null) {
      errors.push('Amount must be a positive integer in paise.');
    } else {
      sanitized.amount = amount;
    }
  }

  if (body.paidBy !== undefined) {
    const paidBy = normalizeString(body.paidBy);
    if (!paidBy || !isValidObjectId(paidBy)) {
      errors.push('A valid payer is required.');
    } else {
      sanitized.paidBy = paidBy;
    }
  }

  if (body.participants !== undefined) {
    const { participants, error: participantError } = normalizeParticipants(body.participants);
    if (participantError) {
      errors.push(participantError);
    } else {
      sanitized.participants = participants;
    }
  }

  if (body.splitType !== undefined) {
    const splitType = normalizeSplitType(body.splitType);
    if (!SPLIT_TYPES.includes(splitType)) {
      errors.push(`Invalid split type. Allowed values: ${SPLIT_TYPES.join(', ')}.`);
    } else {
      sanitized.splitType = splitType;
    }
  }

  if (body.category !== undefined) {
    const category = normalizeString(body.category).toLowerCase();
    if (!EXPENSE_CATEGORIES.includes(category)) {
      errors.push(`Invalid category. Allowed values: ${EXPENSE_CATEGORIES.join(', ')}.`);
    } else {
      sanitized.category = category;
    }
  }

  if (body.date !== undefined) {
    const { date, error: dateError } = parseDateValue(body.date);
    if (dateError) {
      errors.push(dateError);
    } else {
      sanitized.date = date;
    }
  }

  if (body.notes !== undefined) {
    const notes = normalizeString(body.notes);
    if (notes.length > 500) {
      errors.push('Notes must be at most 500 characters long.');
    } else {
      sanitized.notes = notes;
    }
  }

  if (Object.keys(sanitized).length === 0 && errors.length === 0) {
    errors.push('Provide at least one field to update.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized,
  };
};
