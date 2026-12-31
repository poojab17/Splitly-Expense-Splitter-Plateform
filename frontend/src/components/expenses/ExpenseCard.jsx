import { Link } from 'react-router-dom';
import { Pencil, Trash2 } from 'lucide-react';
import { formatDate, formatPaise, getFirstName } from '../../utils/formatters.js';
import { getCategoryMeta, getSplitLabel } from './expenseConstants.js';

function ExpenseCard({
  expense,
  currentUserId,
  showGroupBadge = true,
  onEdit,
  onDelete,
  isDeleting = false,
}) {
  const category = getCategoryMeta(expense.category);
  const groupObj = typeof expense.groupId === 'object' ? expense.groupId : null;
  const payerObj = typeof expense.paidBy === 'object' ? expense.paidBy : null;
  const payerName =
    payerObj?.id === currentUserId ? 'You' : getFirstName(payerObj?.name || 'Someone');

  const participants = Array.isArray(expense.participants) ? expense.participants : [];
  const equalShareApprox =
    participants.length > 0 ? Math.floor(expense.amount / participants.length) : expense.amount;

  return (
    <article className="expense-card">
      <div className="expense-card__left">
        <div
          className="expense-card__icon"
          style={{ backgroundColor: category.color }}
          aria-hidden="true"
        >
          {category.emoji}
        </div>

        <div className="expense-card__body">
          <div className="expense-card__title-row">
            <h3 className="expense-card__title">{expense.description}</h3>
            <span className="expense-pill">{category.label}</span>
            {showGroupBadge && groupObj?.id && (
              <Link to={`/groups/${groupObj.id}`} className="expense-pill">
                {groupObj.name}
              </Link>
            )}
          </div>

          <p className="expense-card__meta">
            Paid by <strong>{payerName}</strong> · {formatDate(expense.date)} ·{' '}
            {getSplitLabel(expense.splitType)}
          </p>

          {expense.notes && <p className="expense-card__notes">“{expense.notes}”</p>}

          {participants.length > 0 && (
            <div className="expense-card__shares" aria-label="Participant shares">
              {participants.map((p, index) => {
                const userObj = typeof p.user === 'object' ? p.user : null;
                const label =
                  userObj?.id === currentUserId
                    ? 'You'
                    : getFirstName(userObj?.name || `Member ${index + 1}`);
                const pctSuffix =
                  expense.splitType === 'percentage' && typeof p.percentage === 'number'
                    ? ` (${p.percentage}%)`
                    : expense.splitType === 'shares' && typeof p.sharesCount === 'number'
                      ? ` (${p.sharesCount}×)`
                      : '';
                return (
                  <span key={userObj?.id || index} className="share-chip">
                    {label}: {formatPaise(p.share)}
                    {pctSuffix}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="expense-card__right">
        <div>
          <p className="expense-card__amount">{formatPaise(expense.amount)}</p>
          <p className="expense-card__per-person">
            {formatPaise(equalShareApprox)} / person
          </p>
        </div>

        <div className="expense-card__actions">
          {onEdit && (
            <button
              type="button"
              className="icon-action-btn"
              onClick={() => onEdit(expense)}
              aria-label={`Edit ${expense.description}`}
              title="Edit expense"
            >
              <Pencil size={15} aria-hidden="true" />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              className="icon-action-btn icon-action-btn--danger"
              disabled={isDeleting}
              onClick={() => onDelete(expense)}
              aria-label={`Delete ${expense.description}`}
              title="Delete expense"
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default ExpenseCard;
