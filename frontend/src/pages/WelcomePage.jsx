import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import FramedAuthLayout from '../layouts/FramedAuthLayout.jsx';
import OAuthButtons from '../components/OAuthButtons.jsx';
import FormAlert from '../components/FormAlert.jsx';
import { startOAuthFlow } from '../services/authService.js';

function WelcomePage() {
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/dashboard';
  const [loadingProvider, setLoadingProvider] = useState(null);
  const [notice, setNotice] = useState(null);

  const handleOAuthClick = async (provider) => {
    setLoadingProvider(provider);
    setNotice(null);

    try {
      const result = await startOAuthFlow(provider, { redirectTo });
      if (!result?.redirected) {
        setLoadingProvider(null);
      }
    } catch (error) {
      setNotice({
        type: 'error',
        message: error.message || 'Unable to start sign-in. Please try again.',
      });
      setLoadingProvider(null);
    }
  };

  return (
    <FramedAuthLayout logoSize="framed-hero" bubbleText="Split it~">
      <p className="framed-tagline">Good friends. Clear expenses.</p>

      <div className="framed-stack">
        <OAuthButtons onSelect={handleOAuthClick} loadingProvider={loadingProvider} />

        {notice && <FormAlert type={notice.type} message={notice.message} />}

        <div className="framed-or" aria-hidden="true">
          <span>or</span>
        </div>

        <Link to="/login" className="btn btn--outline-pill btn--full">
          Continue with email
        </Link>

        <p className="framed-foot">
          New to Splitly? <Link to="/register">Create an account</Link>
        </p>
      </div>
    </FramedAuthLayout>
  );
}

export default WelcomePage;
