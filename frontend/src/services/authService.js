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

export const updateProfile = async ({ name, upiId }) => {
  try {
    return await apiRequest('/auth/me', {
      method: 'PUT',
      body: {
        name: typeof name === 'string' ? name.trim() : name,
        upiId: typeof upiId === 'string' ? upiId.trim() : upiId,
      },
    });
  } catch (error) {
    throw new Error(
      getReadableAuthError(error, 'Unable to update your profile right now. Please try again.')
    );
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

export const getOAuthProviders = async () => {
  try {
    return await apiRequest('/auth/oauth/providers', {
      method: 'GET',
      auth: false,
    });
  } catch (error) {
    throw new Error(
      getReadableAuthError(error, 'Unable to check sign-in providers right now.')
    );
  }
};

export const startOAuthFlow = async (provider, { redirectTo = '/dashboard' } = {}) => {
  const label = provider === 'apple' ? 'Apple' : 'Google';
  try {
    const query = new URLSearchParams({
      format: 'json',
      redirect: redirectTo,
    });
    const response = await apiRequest(`/auth/oauth/${provider}?${query.toString()}`, {
      method: 'GET',
      auth: false,
    });

    const authUrl = response?.data?.url;
    if (!authUrl) {
      throw new Error(`Unable to start ${label} sign-in. Please try again.`);
    }

    window.location.assign(authUrl);
    return { redirected: true, url: authUrl };
  } catch (error) {
    throw new Error(
      getReadableAuthError(error, `Unable to start ${label} sign-in right now. Please try again.`)
    );
  }
};
