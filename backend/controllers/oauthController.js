import { sendResponse } from '../utils/response.js';
import {
  SUPPORTED_PROVIDERS,
  authenticateWithAppleCode,
  authenticateWithGoogleCode,
  buildAuthorizationUrl,
  findOrCreateOAuthUser,
  getOAuthProvidersStatus,
  getPrimaryClientUrl,
  verifyOAuthState,
} from '../services/oauthService.js';

const buildFrontendCallbackUrl = (params) => {
  const base = getPrimaryClientUrl();
  const fragment = new URLSearchParams(params).toString();
  return `${base}/oauth/callback#${fragment}`;
};

export const listOAuthProviders = async (_req, res) =>
  sendResponse(res, 200, {
    success: true,
    message: 'OAuth provider configuration fetched.',
    data: {
      providers: getOAuthProvidersStatus(),
    },
  });

export const initiateOAuth = async (req, res) => {
  const provider = String(req.params.provider || '').toLowerCase();
  const wantsJson = req.query.format === 'json';

  if (!SUPPORTED_PROVIDERS.includes(provider)) {
    return sendResponse(res, 400, {
      success: false,
      message: 'Unsupported OAuth provider.',
      data: null,
    });
  }

  const redirectTo = typeof req.query.redirect === 'string' ? req.query.redirect : '/dashboard';

  try {
    const url = buildAuthorizationUrl(provider, redirectTo);
    if (wantsJson) {
      return sendResponse(res, 200, {
        success: true,
        message: 'Authorization URL generated.',
        data: { url },
      });
    }
    return res.redirect(url);
  } catch (error) {
    if (wantsJson) {
      return sendResponse(res, error.statusCode || 500, {
        success: false,
        message: error.message || 'Unable to start OAuth sign-in.',
        data: null,
      });
    }
    return res.redirect(
      buildFrontendCallbackUrl({
        error: error.message || 'Unable to start OAuth sign-in.',
      })
    );
  }
};

export const handleOAuthCallback = async (req, res) => {
  const provider = String(req.params.provider || '').toLowerCase();
  const payload = req.method === 'POST' ? req.body || {} : req.query || {};

  if (!SUPPORTED_PROVIDERS.includes(provider)) {
    return res.redirect(buildFrontendCallbackUrl({ error: 'Unsupported OAuth provider.' }));
  }

  if (payload.error) {
    const label = provider === 'apple' ? 'Apple' : 'Google';
    const message =
      payload.error === 'access_denied' || payload.error === 'user_cancelled_authorize'
        ? `${label} sign-in was cancelled.`
        : `${label} sign-in failed: ${payload.error_description || payload.error}`;
    return res.redirect(buildFrontendCallbackUrl({ error: message }));
  }

  try {
    const { nonce, redirectTo } = verifyOAuthState(payload.state, provider);
    const code = typeof payload.code === 'string' ? payload.code.trim() : '';
    if (!code) {
      throw new Error('Authorization code is missing. Please try signing in again.');
    }

    const profile =
      provider === 'apple'
        ? await authenticateWithAppleCode(code, nonce, payload.user)
        : await authenticateWithGoogleCode(code, nonce);

    const { token } = await findOrCreateOAuthUser(profile);

    return res.redirect(
      buildFrontendCallbackUrl({
        token,
        redirect: redirectTo,
      })
    );
  } catch (error) {
    return res.redirect(
      buildFrontendCallbackUrl({
        error: error.message || 'Unable to complete sign-in. Please try again.',
      })
    );
  }
};
