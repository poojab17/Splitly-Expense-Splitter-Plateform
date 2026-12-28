import { Link, NavLink, useNavigate } from 'react-router-dom';
import { BarChart3, Home, LogOut, ReceiptText, User, Users } from 'lucide-react';
import SplitlyLogo from '../components/SplitlyLogo.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { getInitials } from '../utils/formatters.js';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Home', icon: Home, end: true },
  { to: '/groups', label: 'Groups', icon: Users },
  { to: '/expenses', label: 'Expenses', icon: ReceiptText },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/profile', label: 'Profile', icon: User },
];

function UserAvatar({ user, size = 'sm' }) {
  const className = size === 'lg' ? 'dash-avatar dash-avatar--lg' : 'dash-avatar';
  return (
    <span className={className} aria-hidden="true">
      {user?.avatar ? <img src={user.avatar} alt="" /> : getInitials(user?.name)}
    </span>
  );
}

function DashboardLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="dash-shell">
      {/* Mobile Header */}
      <header className="dash-mobile-header">
        <SplitlyLogo size="compact" asLink />
        <div className="dash-mobile-header__actions">
          <Link to="/profile" aria-label="Go to profile">
            <UserAvatar user={user} />
          </Link>
          <button
            type="button"
            className="dash-icon-btn"
            onClick={handleLogout}
            aria-label="Log out"
            title="Log out"
          >
            <LogOut size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Desktop Sidebar */}
      <aside className="dash-sidebar" aria-label="Primary navigation">
        <div className="dash-sidebar__top">
          <div className="dash-sidebar__brand">
            <SplitlyLogo size="compact" asLink />
          </div>

          <nav className="dash-nav">
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `dash-nav-link ${isActive ? 'dash-nav-link--active' : ''}`
                }
              >
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="dash-sidebar__user">
          <UserAvatar user={user} />
          <div className="dash-sidebar__user-meta">
            <p className="dash-sidebar__user-name">{user?.name || 'Splitly User'}</p>
            <button type="button" className="dash-logout-link" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="dash-main">{children}</main>

      {/* Mobile Bottom Tab Navigation */}
      <nav className="dash-bottom-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `dash-bottom-link ${isActive ? 'dash-bottom-link--active' : ''}`
            }
          >
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export default DashboardLayout;
