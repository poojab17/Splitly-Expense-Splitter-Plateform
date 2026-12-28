import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import MiniBlob from './dashboard/MiniBlob.jsx';
import Button from './Button.jsx';
import FormAlert from './FormAlert.jsx';

function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading, sessionError, refreshUser, logout, token } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <main className="session-gate">
        <div className="session-gate__card">
          <div className="session-gate__bob">
            <MiniBlob variant="mint" size={68} />
          </div>
          <p className="session-gate__text">Getting your Splitly space ready...</p>
        </div>
      </main>
    );
  }

  if (token && !isAuthenticated && sessionError) {
    return (
      <main className="session-gate">
        <div className="session-gate__card session-gate__card--wide">
          <MiniBlob variant="pink" size={64} />
          <h1 className="session-gate__title">Couldn&apos;t verify your session</h1>
          <FormAlert type="error" message={sessionError} />
          <div className="session-gate__actions">
            <Button variant="primary" onClick={refreshUser}>
              Try again
            </Button>
            <Button variant="outline" onClick={logout}>
              Back to login
            </Button>
          </div>
        </div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

export default ProtectedRoute;
