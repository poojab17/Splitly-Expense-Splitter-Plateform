import { Link } from 'react-router-dom';
import MiniBlob from '../components/dashboard/MiniBlob.jsx';
import { useAuth } from '../hooks/useAuth.js';

function NotFoundPage() {
  const { isAuthenticated } = useAuth();
  const homePath = isAuthenticated ? '/dashboard' : '/';

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem',
        textAlign: 'center',
        background: '#faf8f3',
        gap: '1rem',
      }}
    >
      <MiniBlob variant="pink" size={88} />
      <p
        style={{
          fontSize: '0.85rem',
          fontWeight: 800,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: '#767682',
          margin: 0,
        }}
      >
        404 · Page not found
      </p>
      <h1 style={{ fontSize: '2rem', margin: 0, color: '#2b2b34' }}>
        Oops, this split doesn&apos;t exist
      </h1>
      <p style={{ maxWidth: '420px', color: '#6b6b76', margin: 0 }}>
        The link you followed may be broken or moved. Head back to keep your shared expenses tidy.
      </p>
      <Link to={homePath} className="btn btn--primary" style={{ marginTop: '0.5rem' }}>
        {isAuthenticated ? 'Back to dashboard' : 'Go to Splitly home'}
      </Link>
    </main>
  );
}

export default NotFoundPage;
