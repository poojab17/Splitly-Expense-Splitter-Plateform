import { ReceiptText } from 'lucide-react';
import { formatCurrency, formatDate } from '../../utils/formatters.js';

function ActivityItem({ activity }) {
  return (
    <article className="activity-item">
      <div className="activity-item__left">
        <span className="activity-item__icon" aria-hidden="true">
          <ReceiptText size={18} />
        </span>
        <div style={{ minWidth: 0 }}>
          <p className="activity-item__desc">{activity.description}</p>
          <p className="activity-item__meta">
            Paid by {activity.payer} · {formatDate(activity.date)}
          </p>
        </div>
      </div>

      <span className="activity-item__amount">{formatCurrency(activity.amount)}</span>
    </article>
  );
}

export default ActivityItem;
