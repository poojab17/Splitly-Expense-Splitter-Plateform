import { formatCurrency } from '../../utils/formatters.js';

function BalanceCard({ label, amount, note, tone = 'net', icon: Icon, isLoading = false }) {
  return (
    <article className={`balance-card balance-card--${tone}`}>
      <div className="balance-card__top">
        <span className="balance-card__label">{label}</span>
        {Icon && (
          <span className="balance-card__icon" aria-hidden="true">
            <Icon size={18} />
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="skeleton" style={{ height: '38px', width: '58%' }} />
      ) : (
        <p className="balance-card__amount">{formatCurrency(amount)}</p>
      )}

      <p className="balance-card__note">{note}</p>
    </article>
  );
}

export default BalanceCard;
