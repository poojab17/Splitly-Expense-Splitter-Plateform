import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { generateAuthToken, getJwtSecret } from '../utils/token.js';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);

const APPLE_AUTH_URL = 'https://appleid.apple.com/auth/authorize';
const APPLE_TOKEN_URL = 'https://appleid.apple.com/auth/token';
const APPLE_JWKS_URL = 'https://appleid.apple.com/auth/keys';
const APPLE_ISSUER = 'https://appleid.apple.com';

const OAUTH_STATE_TTL = '10m';
const JWKS_DEFAULT_TTL_MS = 60 * 60 * 1000;
const CLOCK_SKEW_SECONDS = 60;

const jwksCache = new Map();

export const SUPPORTED_PROVIDERS = ['google', 'apple'];

const normalizeEnv = (value) => (typeof value === 'string' ? value.trim() : '');

const normalizePrivateKey = (raw) => normalizeEnv(raw).replace(/\\n/g, '\n');

export const getPrimaryClientUrl = () => {
  const raw = process.env.CLIENT_URL || 'http://localhost:5173';
  const first = raw
    .split(',')
    .map((origin) => origin.trim())
    .find(Boolean);
  return (first || 'http://localhost:5173').replace(/\/+$/, '');
};

export const sanitizeRedirectPath = (value) => {
  if (typeof value !== 'string') {
    return '/dashboard';
  }
  const trimmed = value.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/dashboard';
  }
  return trimmed;
};

const getDefaultRedirectUri = (provider) => {
  const explicitBase = normalizeEnv(process.env.OAUTH_REDIRECT_BASE_URL || process.env.BACKEND_URL);
  const base = (explicitBase || getPrimaryClientUrl()).replace(/\/+$/, '');
  return `${base}/api/auth/oauth/${provider}/callback`;
};

const getGoogleConfig = () => {
  const clientId = normalizeEnv(process.env.GOOGLE_CLIENT_ID);
  const clientSecret = normalizeEnv(process.env.GOOGLE_CLIENT_SECRET);
  const redirectUri =
    normalizeEnv(process.env.GOOGLE_REDIRECT_URI) || getDefaultRedirectUri('google');

  const missing = [];
  if (!clientId) missing.push('GOOGLE_CLIENT_ID');
  if (!clientSecret) missing.push('GOOGLE_CLIENT_SECRET');

  return {
    configured: missing.length === 0,
    missing,
    clientId,
    clientSecret,
    redirectUri,
  };
};

const getAppleConfig = () => {
  const clientId = normalizeEnv(process.env.APPLE_CLIENT_ID);
  const teamId = normalizeEnv(process.env.APPLE_TEAM_ID);
  const keyId = normalizeEnv(process.env.APPLE_KEY_ID);
  const privateKey = normalizePrivateKey(process.env.APPLE_PRIVATE_KEY);
  const redirectUri =
    normalizeEnv(process.env.APPLE_REDIRECT_URI) || getDefaultRedirectUri('apple');

  const missing = [];
  if (!clientId) missing.push('APPLE_CLIENT_ID');
  if (!teamId) missing.push('APPLE_TEAM_ID');
  if (!keyId) missing.push('APPLE_KEY_ID');
  if (!privateKey) missing.push('APPLE_PRIVATE_KEY');

  return {
    configured: missing.length === 0,
    missing,
    clientId,
    teamId,
    keyId,
    privateKey,
    redirectUri,
  };
};

export const getProviderConfig = (provider) => {
  if (provider === 'google') return getGoogleConfig();
  if (provider === 'apple') return getAppleConfig();
  throw new AppError('Unsupported OAuth provider.', 400);
};

export const getOAuthProvidersStatus = () => ({
  google: getGoogleConfig().configured,
  apple: getAppleConfig().configured,
});

const assertProviderConfigured = (provider) => {
  const config = getProviderConfig(provider);
  if (!config.configured) {
    const label = provider === 'apple' ? 'Apple' : 'Google';
    throw new AppError(
      `${label} sign-in is not configured on the server yet. Missing: ${config.missing.join(', ')}.`,
      503
    );
  }
  return config;
};

export const createOAuthState = (provider, redirectTo) => {
  const nonce = crypto.randomBytes(16).toString('base64url');
  const safeRedirect = sanitizeRedirectPath(redirectTo);
  const state = jwt.sign(
    {
      purpose: 'oauth_state',
      provider,
      nonce,
      redirectTo: safeRedirect,
    },
    getJwtSecret(),
    { expiresIn: OAUTH_STATE_TTL }
  );
  return { state, nonce, redirectTo: safeRedirect };
};

export const verifyOAuthState = (stateToken, expectedProvider) => {
  if (!stateToken || typeof stateToken !== 'string') {
    throw new AppError('Missing OAuth state parameter. Please try signing in again.', 400);
  }

  let decoded;
  try {
    decoded = jwt.verify(stateToken, getJwtSecret());
  } catch {
    throw new AppError('OAuth sign-in session expired or is invalid. Please try again.', 400);
  }

  if (decoded?.purpose !== 'oauth_state' || decoded?.provider !== expectedProvider || !decoded?.nonce) {
    throw new AppError('OAuth state mismatch. Please try signing in again.', 400);
  }

  return {
    nonce: decoded.nonce,
    redirectTo: sanitizeRedirectPath(decoded.redirectTo),
  };
};

export const buildAuthorizationUrl = (provider, redirectTo = '/dashboard') => {
  const config = assertProviderConfigured(provider);
  const { state, nonce } = createOAuthState(provider, redirectTo);

  if (provider === 'google') {
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      prompt: 'select_account',
    });
    return `${GOOGLE_AUTH_URL}?${params.toString()}`;
  }

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    response_mode: 'form_post',
    scope: 'name email',
    state,
    nonce,
  });
  return `${APPLE_AUTH_URL}?${params.toString()}`;
};

const createAppleClientSecret = (config) => {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    {
      iss: config.teamId,
      iat: now,
      exp: now + 300,
      aud: APPLE_ISSUER,
      sub: config.clientId,
    },
    config.privateKey,
    {
      algorithm: 'ES256',
      keyid: config.keyId,
    }
  );
};

const parseMaxAgeMs = (cacheControlHeader) => {
  if (!cacheControlHeader) return JWKS_DEFAULT_TTL_MS;
  const match = /max-age=(\d+)/i.exec(cacheControlHeader);
  if (!match) return JWKS_DEFAULT_TTL_MS;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : JWKS_DEFAULT_TTL_MS;
};

const fetchJwksKeys = async (jwksUrl, { forceRefresh = false } = {}) => {
  const cached = jwksCache.get(jwksUrl);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.keys;
  }

  const response = await fetch(jwksUrl, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new AppError('Unable to retrieve identity provider signing keys.', 502);
  }

  const payload = await response.json();
  const keys = Array.isArray(payload?.keys) ? payload.keys : [];
  if (keys.length === 0) {
    throw new AppError('Identity provider returned no signing keys.', 502);
  }

  const expiresAt = Date.now() + parseMaxAgeMs(response.headers.get('cache-control'));
  jwksCache.set(jwksUrl, { keys, expiresAt });
  return keys;
};

const base64UrlToBuffer = (value) => Buffer.from(value, 'base64url');

export const verifyOidcIdToken = async (
  idToken,
  { jwksUrl, expectedIssuers, expectedAudience, expectedNonce, keysOverride }
) => {
  if (!idToken || typeof idToken !== 'string') {
    throw new AppError('Identity provider did not return an ID token.', 502);
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new AppError('Invalid ID token format.', 401);
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8'));
    payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8'));
  } catch {
    throw new AppError('Could not decode ID token.', 401);
  }

  if (header?.alg !== 'RS256' || !header?.kid) {
    throw new AppError('Unsupported ID token signing algorithm.', 401);
  }

  let keys = keysOverride || (await fetchJwksKeys(jwksUrl));
  let jwk = keys.find((candidate) => candidate.kid === header.kid);

  if (!jwk && !keysOverride) {
    keys = await fetchJwksKeys(jwksUrl, { forceRefresh: true });
    jwk = keys.find((candidate) => candidate.kid === header.kid);
  }

  if (!jwk) {
    throw new AppError('Could not match ID token signing key.', 401);
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = base64UrlToBuffer(signatureB64);

  const isValidSignature = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
  if (!isValidSignature) {
    throw new AppError('Invalid ID token signature.', 401);
  }

  const now = Math.floor(Date.now() / 1000);
  if (!expectedIssuers.has(payload.iss)) {
    throw new AppError('ID token issuer mismatch.', 401);
  }

  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(expectedAudience)) {
    throw new AppError('ID token audience mismatch.', 401);
  }

  if (typeof payload.exp !== 'number' || payload.exp + CLOCK_SKEW_SECONDS < now) {
    throw new AppError('ID token has expired.', 401);
  }

  if (expectedNonce && payload.nonce !== expectedNonce) {
    throw new AppError('ID token nonce mismatch.', 401);
  }

  return payload;
};

const exchangeCodeForTokens = async (tokenUrl, params) => {
  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: new URLSearchParams(params).toString(),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.id_token) {
    const detail = data?.error_description || data?.error || 'Token exchange failed.';
    throw new AppError(`OAuth sign-in failed: ${detail}`, 401);
  }

  return data;
};

const sanitizeDisplayName = (rawName, email) => {
  const candidate = typeof rawName === 'string' ? rawName.trim() : '';
  if (candidate.length >= 2) {
    return candidate.slice(0, 80);
  }
  const emailPrefix = (email || '').split('@')[0]?.replace(/[._-]+/g, ' ').trim() || '';
  if (emailPrefix.length >= 2) {
    return emailPrefix.slice(0, 80);
  }
  return 'Splitly User';
};

const parseAppleUserPayload = (rawUser) => {
  if (!rawUser) return {};
  if (typeof rawUser === 'object') return rawUser;
  try {
    return JSON.parse(rawUser);
  } catch {
    return {};
  }
};

export const authenticateWithGoogleCode = async (code, expectedNonce) => {
  const config = assertProviderConfigured('google');
  const tokens = await exchangeCodeForTokens(GOOGLE_TOKEN_URL, {
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: 'authorization_code',
  });

  const claims = await verifyOidcIdToken(tokens.id_token, {
    jwksUrl: GOOGLE_JWKS_URL,
    expectedIssuers: GOOGLE_ISSUERS,
    expectedAudience: config.clientId,
    expectedNonce,
  });

  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  const emailVerified = claims.email_verified === true || claims.email_verified === 'true';

  if (!email || !emailVerified) {
    throw new AppError('Your Google account must have a verified email address.', 401);
  }

  return {
    provider: 'google',
    providerId: String(claims.sub),
    email,
    name: sanitizeDisplayName(claims.name, email),
    avatar: typeof claims.picture === 'string' ? claims.picture.trim() || null : null,
  };
};

export const authenticateWithAppleCode = async (code, expectedNonce, rawAppleUser) => {
  const config = assertProviderConfigured('apple');
  const clientSecret = createAppleClientSecret(config);

  const tokens = await exchangeCodeForTokens(APPLE_TOKEN_URL, {
    code,
    client_id: config.clientId,
    client_secret: clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: 'authorization_code',
  });

  const claims = await verifyOidcIdToken(tokens.id_token, {
    jwksUrl: APPLE_JWKS_URL,
    expectedIssuers: new Set([APPLE_ISSUER]),
    expectedAudience: config.clientId,
    expectedNonce,
  });

  const appleUser = parseAppleUserPayload(rawAppleUser);
  const firstName = typeof appleUser?.name?.firstName === 'string' ? appleUser.name.firstName.trim() : '';
  const lastName = typeof appleUser?.name?.lastName === 'string' ? appleUser.name.lastName.trim() : '';
  const fullName = [firstName, lastName].filter(Boolean).join(' ');

  const rawEmail = claims.email || appleUser?.email || '';
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  if (!email) {
    throw new AppError('Apple did not share an email address for your account.', 401);
  }

  return {
    provider: 'apple',
    providerId: String(claims.sub),
    email,
    name: sanitizeDisplayName(fullName, email),
    avatar: null,
  };
};

export const findOrCreateOAuthUser = async ({ provider, providerId, email, name, avatar }) => {
  const idField = provider === 'apple' ? 'appleId' : 'googleId';

  let user = await User.findOne({ [idField]: providerId }).select('+googleId +appleId');
  if (user) {
    let changed = false;
    if (!user.avatar && avatar) {
      user.avatar = avatar;
      changed = true;
    }
    if (changed) {
      await user.save();
    }
    return { user, token: generateAuthToken(user._id) };
  }

  user = await User.findOne({ email }).select('+googleId +appleId');
  if (user) {
    user[idField] = providerId;
    if (!user.avatar && avatar) {
      user.avatar = avatar;
    }
    await user.save();
    return { user, token: generateAuthToken(user._id) };
  }

  user = await User.create({
    name: sanitizeDisplayName(name, email),
    email,
    avatar: avatar || null,
    authProvider: provider,
    [idField]: providerId,
  });

  return { user, token: generateAuthToken(user._id) };
};
