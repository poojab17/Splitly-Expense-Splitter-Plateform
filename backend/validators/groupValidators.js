import mongoose from 'mongoose';
import { GROUP_COLORS, GROUP_ILLUSTRATIONS } from '../models/Group.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeString = (value) => (typeof value === 'string' ? value.trim() : '');

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

export const isValidObjectId = (id) =>
  typeof id === 'string' && OBJECT_ID_PATTERN.test(id) && mongoose.Types.ObjectId.isValid(id);

export const validateCreateGroupInput = (body = {}) => {
  const name = normalizeString(body.name);
  const description = body.description === undefined ? '' : normalizeString(body.description);
  const illustration =
    body.illustration && GROUP_ILLUSTRATIONS.includes(body.illustration)
      ? body.illustration
      : GROUP_ILLUSTRATIONS[0];
  const color =
    body.color && GROUP_COLORS.includes(body.color)
      ? body.color
      : GROUP_COLORS[GROUP_ILLUSTRATIONS.indexOf(illustration)] || GROUP_COLORS[0];

  const errors = [];

  if (!name) {
    errors.push('Group name is required.');
  } else if (name.length < 2) {
    errors.push('Group name must be at least 2 characters long.');
  } else if (name.length > 80) {
    errors.push('Group name must be at most 80 characters long.');
  }

  if (description.length > 300) {
    errors.push('Description must be at most 300 characters long.');
  }

  if (body.illustration !== undefined && !GROUP_ILLUSTRATIONS.includes(body.illustration)) {
    errors.push('Selected group illustration is invalid.');
  }

  if (body.color !== undefined && !GROUP_COLORS.includes(body.color)) {
    errors.push('Selected group color is invalid.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: { name, description, illustration, color },
  };
};

export const validateUpdateGroupInput = (body = {}) => {
  const updates = {};
  const errors = [];

  if (body.name !== undefined) {
    const name = normalizeString(body.name);
    if (!name) {
      errors.push('Group name cannot be empty.');
    } else if (name.length < 2) {
      errors.push('Group name must be at least 2 characters long.');
    } else if (name.length > 80) {
      errors.push('Group name must be at most 80 characters long.');
    } else {
      updates.name = name;
    }
  }

  if (body.description !== undefined) {
    const description = normalizeString(body.description);
    if (description.length > 300) {
      errors.push('Description must be at most 300 characters long.');
    } else {
      updates.description = description;
    }
  }

  if (body.illustration !== undefined) {
    if (!GROUP_ILLUSTRATIONS.includes(body.illustration)) {
      errors.push('Selected group illustration is invalid.');
    } else {
      updates.illustration = body.illustration;
    }
  }

  if (body.color !== undefined) {
    if (!GROUP_COLORS.includes(body.color)) {
      errors.push('Selected group color is invalid.');
    } else {
      updates.color = body.color;
    }
  }

  if (Object.keys(updates).length === 0 && errors.length === 0) {
    errors.push('Provide at least one field to update.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: updates,
  };
};

export const validateAddMemberInput = (body = {}) => {
  const email = normalizeString(body.email).toLowerCase();
  const errors = [];

  if (!email) {
    errors.push('Member email is required.');
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.push('Please provide a valid email address.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: { email },
  };
};
