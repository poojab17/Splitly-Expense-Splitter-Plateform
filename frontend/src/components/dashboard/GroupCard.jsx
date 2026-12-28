import { Link } from 'react-router-dom';
import MiniBlob from './MiniBlob.jsx';
import { formatCurrency } from '../../utils/formatters.js';

function GroupCard({ group }) {
  const hasBalance = typeof group.balance === 'number';
  const balance = hasBalance ? group.balance : 0;
  const tone = !hasBalance
    ? 'settled'
    : balance > 0
      ? 'positive'
      : balance < 0
        ? 'negative'
        : 'settled';
  const balanceLabel = !hasBalance
    ? 'View'
    : balance === 0
      ? 'Settled'
      : `${balance > 0 ? '+' : ''}${formatCurrency(balance)}`;
  const memberCount = Number(group.memberCount ?? group.members?.length ?? 0);

  return (
    <Link
      to={`/groups/${group.id || group._id}`}
      className="group-card"
      style={{ textDecoration: 'none', color: 'inherit' }}
    >
      <div className="group-card__left">
        <div
          className="group-card__badge"
          style={{ backgroundColor: group.color || '#e3f0ff' }}
          aria-hidden="true"
        >
          <MiniBlob variant={group.illustration || 'blue'} size={34} />
        </div>
        <div style={{ minWidth: 0 }}>
          <h3 className="group-card__name">{group.name}</h3>
          <p className="group-card__meta">
            {memberCount} {memberCount === 1 ? 'member' : 'members'}
          </p>
        </div>
      </div>

      <span className={`group-card__balance group-card__balance--${tone}`}>
        {balanceLabel}
      </span>
    </Link>
  );
}

export default GroupCard;
