import { apiRequest } from './api.js';

const getReadableAuthError = (error, fallbackMessage) => {
  if (error instanceof TypeError) {
    return 'Could not reach the Splitly server. Please check that the backend is running.';
  }
  return error?.message || fallbackMessage;
};

export const loginWithEmail = async ({ email, password }) => {
  try {
    return await apiRequest('/auth/login', {
      method: 'POST',
      auth: false,
      body: {
        email: email.trim().toLowerCase(),
        password,
      },
    });
  } catch (error) {
    throw new Error(getReadableAuthError(error, 'Unable to sign in right now. Please try again.'));
  }
};

export const registerWithEmail = async ({ fullName, email, password, confirmPassword }) => {
  try {
    return await apiRequest('/auth/register', {
      method: 'POST',
      auth: false,
      body: {
        name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        confirmPassword,
      },
    });
  } catch (error) {
    throw new Error(
      getReadableAuthError(error, 'Unable to create your account right now. Please try again.')
    );
  }
};

export const getCurrentUser = async (token) => {
  try {
    return await apiRequest('/auth/me', {
      method: 'GET',
      token,
    });
  } catch (error) {
    const wrapped = new Error(
      getReadableAuthError(error, 'Unable to verify your session right now.')
    );
    wrapped.status = error?.status;
    throw wrapped;
  }
};

export const requestPasswordReset = async ({ email }) => {
  try {
    return await apiRequest('/auth/forgot-password', {
      method: 'POST',
      auth: false,
      body: {
        email: email.trim().toLowerCase(),
      },
    });
  } catch (error) {
    throw new Error(
      getReadableAuthError(error, 'Unable to send a reset link right now. Please try again.')
    );
  }
};

export const startOAuthFlow = async (provider) => {
  const label = provider === 'apple' ? 'Apple' : 'Google';
  // Real OAuth requires backend provider credentials and callback routes.
  return {
    available: false,
    message: `${label} sign-in isn't connected yet. Use email sign-in while OAuth is being configured.`,
  };
};
