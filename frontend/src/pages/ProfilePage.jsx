import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, RefreshCw } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import Button from '../components/Button.jsx';
import FormAlert from '../components/FormAlert.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { formatDate, getInitials } from '../utils/formatters.js';

function ProfilePage() {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const handleRefresh = async () => {
    setRefreshing(true);
    setFeedback({ type: '', message: '' });
    try {
      await refreshUser();
      setFeedback({ type: 'success', message: 'Profile details refreshed from the server.' });
    } catch (error) {
      setFeedback({ type: 'error', message: error.message || 'Could not refresh profile.' });
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <DashboardLayout>
      <header className="dash-page-header">
        <h1 className="dash-page-header__title">Profile</h1>
        <p className="dash-page-header__sub">Your authenticated Splitly account information.</p>
      </header>

      <section className="profile-card" aria-label="Account profile">
        <div className="profile-card__head">
          <span className="dash-avatar dash-avatar--lg" aria-hidden="true">
            {user?.avatar ? <img src={user.avatar} alt="" /> : getInitials(user?.name)}
          </span>
          <div style={{ minWidth: 0 }}>
            <h2 className="profile-card__name">{user?.name || '—'}</h2>
            <p className="profile-card__email">{user?.email || '—'}</p>
          </div>
        </div>

        <FormAlert type={feedback.type || 'info'} message={feedback.message} />

        <div className="profile-details">
          <div className="profile-detail">
            <span className="profile-detail__label">Full name</span>
            <span className="profile-detail__value">{user?.name || '—'}</span>
          </div>
          <div className="profile-detail">
            <span className="profile-detail__label">Email address</span>
            <span className="profile-detail__value">{user?.email || '—'}</span>
          </div>
          <div className="profile-detail">
            <span className="profile-detail__label">Member since</span>
            <span className="profile-detail__value">{formatDate(user?.createdAt)}</span>
          </div>
          <div className="profile-detail">
            <span className="profile-detail__label">Account ID</span>
            <span className="profile-detail__value">{user?.id || '—'}</span>
          </div>
        </div>

        <div className="profile-actions">
          <Button
            variant="outline"
            leftIcon={<RefreshCw size={17} aria-hidden="true" />}
            loading={refreshing}
            onClick={handleRefresh}
          >
            Refresh profile
          </Button>
          <Button
            variant="primary"
            leftIcon={<LogOut size={17} aria-hidden="true" />}
            onClick={handleLogout}
          >
            Log out
          </Button>
        </div>
      </section>
    </DashboardLayout>
  );
}

export default ProfilePage;
