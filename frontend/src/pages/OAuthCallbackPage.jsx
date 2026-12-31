import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import FramedAuthLayout from '../layouts/FramedAuthLayout.jsx';
import FormAlert from '../components/FormAlert.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { getCurrentUser } from '../services/authService.js';

const sanitizeRedirectPath = (value) => {
  if (typeof value !== 'string') return '/dashboard';
  const trimmed = value.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/dashboard';
  }
  return trimmed;
};

function OAuthCallbackPage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;

    const completeOAuth = async () => {
      const rawHash = window.location.hash.startsWith('#')
        ? window.location.hash.slice(1)
        : window.location.hash;
      const params = new URLSearchParams(rawHash);

      const error = params.get('error');
      const token = params.get('token');
      const redirectTo = sanitizeRedirectPath(params.get('redirect'));

      // Remove sensitive tokens or error parameters from the URL bar immediately.
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname);
      }

      if (error) {
        if (active) {
          setErrorMessage(error);
        }
        return;
      }

      if (!token) {
        if (active) {
          setErrorMessage('Sign-in did not return a valid session. Please try again.');
        }
        return;
      }

      try {
        const response = await getCurrentUser(token);
        const user = response?.data?.user;
        if (!user) {
          throw new Error('Could not load your account details.');
        }
        if (active) {
          setSession({ user, token });
          navigate(redirectTo, { replace: true });
        }
      } catch (err) {
        if (active) {
          setErrorMessage(err?.message || 'Unable to complete sign-in. Please try again.');
        }
      }
    };

    completeOAuth();

    return () => {
      active = false;
    };
  }, [navigate, setSession]);

  return (
    <FramedAuthLayout logoSize="framed-sm" logoAsLink bubbleText="Split it~">
      <header className="framed-header">
        <h1 className="framed-title">{errorMessage ? 'Sign-in failed' : 'Signing you in...'}</h1>
        <p className="framed-subtitle">
          {errorMessage
            ? 'We could not complete your sign-in.'
            : 'Please wait while we finish connecting your account.'}
        </p>
      </header>

      <div className="framed-stack">
        {errorMessage && <FormAlert type="error" message={errorMessage} />}

        <div className="framed-foot-group">
          <Link to="/" className="btn btn--outline-pill btn--full">
            Back to sign-in options
          </Link>
        </div>
      </div>
    </FramedAuthLayout>
  );
}

export default OAuthCallbackPage;
