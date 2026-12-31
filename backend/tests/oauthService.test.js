import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  buildAuthorizationUrl,
  createOAuthState,
  getOAuthProvidersStatus,
  sanitizeRedirectPath,
  verifyOAuthState,
  verifyOidcIdToken,
} from '../services/oauthService.js';

const ORIGINAL_ENV = { ...process.env };

const signTestRs256Jwt = (payload, privateKey, kid = 'test-key-1') => {
  const header = { alg: 'RS256', typ: 'JWT', kid };
  const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = crypto.sign('RSA-SHA256', signingInput, privateKey).toString('base64url');
  return `${headerB64}.${payloadB64}.${signature}`;
};

describe('oauthService', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test_jwt_secret_that_is_at_least_32_characters_long';
    process.env.CLIENT_URL = 'http://localhost:5173';
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_REDIRECT_URI;
    delete process.env.APPLE_CLIENT_ID;
    delete process.env.APPLE_TEAM_ID;
    delete process.env.APPLE_KEY_ID;
    delete process.env.APPLE_PRIVATE_KEY;
    delete process.env.APPLE_REDIRECT_URI;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it('sanitizes redirect paths to prevent open redirects', () => {
    assert.equal(sanitizeRedirectPath('/groups/123'), '/groups/123');
    assert.equal(sanitizeRedirectPath('https://evil.example/phish'), '/dashboard');
    assert.equal(sanitizeRedirectPath('//evil.example/phish'), '/dashboard');
    assert.equal(sanitizeRedirectPath('/\\evil.example'), '/dashboard');
    assert.equal(sanitizeRedirectPath(''), '/dashboard');
    assert.equal(sanitizeRedirectPath(undefined), '/dashboard');
  });

  it('reports provider configuration status accurately', () => {
    assert.deepEqual(getOAuthProvidersStatus(), { google: false, apple: false });

    process.env.GOOGLE_CLIENT_ID = 'google-client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'google-client-secret';
    assert.deepEqual(getOAuthProvidersStatus(), { google: true, apple: false });

    process.env.APPLE_CLIENT_ID = 'com.splitly.web';
    process.env.APPLE_TEAM_ID = 'TEAM123456';
    process.env.APPLE_KEY_ID = 'KEY1234567';
    process.env.APPLE_PRIVATE_KEY = 'fake-key';
    assert.deepEqual(getOAuthProvidersStatus(), { google: true, apple: true });
  });

  it('throws 503 with missing env vars when building URL for unconfigured provider', () => {
    assert.throws(
      () => buildAuthorizationUrl('google'),
      (error) => error.statusCode === 503 && error.message.includes('GOOGLE_CLIENT_ID')
    );

    assert.throws(
      () => buildAuthorizationUrl('apple'),
      (error) => error.statusCode === 503 && error.message.includes('APPLE_CLIENT_ID')
    );
  });

  it('builds valid Google and Apple authorization URLs with signed state and nonce', () => {
    process.env.GOOGLE_CLIENT_ID = 'g-client.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'g-secret';

    const googleUrl = new URL(buildAuthorizationUrl('google', '/groups'));
    assert.equal(googleUrl.origin, 'https://accounts.google.com');
    assert.equal(googleUrl.searchParams.get('client_id'), 'g-client.apps.googleusercontent.com');
    assert.equal(googleUrl.searchParams.get('response_type'), 'code');
    assert.equal(
      googleUrl.searchParams.get('redirect_uri'),
      'http://localhost:5173/api/auth/oauth/google/callback'
    );
    const googleState = verifyOAuthState(googleUrl.searchParams.get('state'), 'google');
    assert.equal(googleState.redirectTo, '/groups');
    assert.equal(googleState.nonce, googleUrl.searchParams.get('nonce'));

    process.env.APPLE_CLIENT_ID = 'com.splitly.web';
    process.env.APPLE_TEAM_ID = 'TEAM123456';
    process.env.APPLE_KEY_ID = 'KEY1234567';
    process.env.APPLE_PRIVATE_KEY = 'fake-key';

    const appleUrl = new URL(buildAuthorizationUrl('apple', '/expenses'));
    assert.equal(appleUrl.origin, 'https://appleid.apple.com');
    assert.equal(appleUrl.searchParams.get('response_mode'), 'form_post');
    assert.equal(appleUrl.searchParams.get('scope'), 'name email');
    const appleState = verifyOAuthState(appleUrl.searchParams.get('state'), 'apple');
    assert.equal(appleState.redirectTo, '/expenses');
    assert.equal(appleState.nonce, appleUrl.searchParams.get('nonce'));
  });

  it('rejects OAuth state when provider mismatches', () => {
    const { state } = createOAuthState('google', '/dashboard');
    assert.throws(
      () => verifyOAuthState(state, 'apple'),
      (error) => error.statusCode === 400
    );
  });

  it('verifies valid RS256 OIDC ID tokens and rejects invalid claims', async () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const publicJwk = {
      ...publicKey.export({ format: 'jwk' }),
      kid: 'test-key-1',
      alg: 'RS256',
      use: 'sig',
    };

    const now = Math.floor(Date.now() / 1000);
    const validToken = signTestRs256Jwt(
      {
        iss: 'https://accounts.google.com',
        aud: 'g-client-id',
        sub: 'google-user-123',
        email: 'alex@example.com',
        email_verified: true,
        nonce: 'nonce-abc',
        exp: now + 300,
      },
      privateKey
    );

    const verified = await verifyOidcIdToken(validToken, {
      expectedIssuers: new Set(['https://accounts.google.com', 'accounts.google.com']),
      expectedAudience: 'g-client-id',
      expectedNonce: 'nonce-abc',
      keysOverride: [publicJwk],
    });
    assert.equal(verified.sub, 'google-user-123');
    assert.equal(verified.email, 'alex@example.com');

    await assert.rejects(
      () =>
        verifyOidcIdToken(validToken, {
          expectedIssuers: new Set(['https://accounts.google.com']),
          expectedAudience: 'wrong-audience',
          expectedNonce: 'nonce-abc',
          keysOverride: [publicJwk],
        }),
      /audience/i
    );

    await assert.rejects(
      () =>
        verifyOidcIdToken(validToken, {
          expectedIssuers: new Set(['https://accounts.google.com']),
          expectedAudience: 'g-client-id',
          expectedNonce: 'wrong-nonce',
          keysOverride: [publicJwk],
        }),
      /nonce/i
    );
  });
});
