const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeString = (value) => (typeof value === 'string' ? value.trim() : '');

export const validateRegisterInput = (body = {}) => {
  const rawName = body.name ?? body.fullName;
  const name = normalizeString(rawName);
  const email = normalizeString(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const hasConfirmPassword = body.confirmPassword !== undefined;
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';
  const avatar = body.avatar === undefined || body.avatar === null ? null : normalizeString(body.avatar);

  const errors = [];

  if (!name) {
    errors.push('Name is required.');
  } else if (name.length < 2) {
    errors.push('Name must be at least 2 characters long.');
  } else if (name.length > 80) {
    errors.push('Name must be at most 80 characters long.');
  }

  if (!email) {
    errors.push('Email is required.');
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.push('Please provide a valid email address.');
  }

  if (!password) {
    errors.push('Password is required.');
  } else if (password.length < 8) {
    errors.push('Password must be at least 8 characters long.');
  }

  if (hasConfirmPassword && confirmPassword !== password) {
    errors.push('Passwords do not match.');
  }

  if (avatar && avatar.length > 500) {
    errors.push('Avatar URL is too long.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: {
      name,
      email,
      password,
      avatar: avatar || null,
    },
  };
};

export const validateLoginInput = (body = {}) => {
  const email = normalizeString(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  const errors = [];

  if (!email) {
    errors.push('Email is required.');
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.push('Please provide a valid email address.');
  }

  if (!password) {
    errors.push('Password is required.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: { email, password },
  };
};

export const validateForgotPasswordInput = (body = {}) => {
  const email = normalizeString(body.email).toLowerCase();
  const errors = [];

  if (!email) {
    errors.push('Email is required.');
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.push('Please provide a valid email address.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: { email },
  };
};

export const validateResetPasswordInput = (body = {}) => {
  const token = normalizeString(body.token);
  const password = typeof body.password === 'string' ? body.password : '';
  const hasConfirmPassword = body.confirmPassword !== undefined;
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';
  const errors = [];

  if (!token) {
    errors.push('Reset token is required.');
  }

  if (!password) {
    errors.push('New password is required.');
  } else if (password.length < 8) {
    errors.push('New password must be at least 8 characters long.');
  }

  if (hasConfirmPassword && confirmPassword !== password) {
    errors.push('Passwords do not match.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: { token, password },
  };
};

export const validateUpdateProfileInput = (body = {}) => {
  const errors = [];
  const sanitized = {};

  if (body.name !== undefined) {
    const name = normalizeString(body.name);
    if (!name) {
      errors.push('Name cannot be empty.');
    } else if (name.length < 2) {
      errors.push('Name must be at least 2 characters long.');
    } else if (name.length > 80) {
      errors.push('Name must be at most 80 characters long.');
    } else {
      sanitized.name = name;
    }
  }

  if (body.upiId !== undefined) {
    if (body.upiId === null) {
      sanitized.upiId = null;
    } else if (typeof body.upiId !== 'string') {
      errors.push('UPI ID must be a string.');
    } else {
      const upiId = body.upiId.trim();
      if (upiId.length > 100) {
        errors.push('UPI ID must be at most 100 characters long.');
      } else {
        sanitized.upiId = upiId || null;
      }
    }
  }

  if (Object.keys(sanitized).length === 0 && errors.length === 0) {
    errors.push('Provide at least one profile field to update.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized,
  };
};
