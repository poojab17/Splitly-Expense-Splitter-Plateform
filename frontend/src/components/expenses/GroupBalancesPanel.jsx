import { useState } from 'react';
import { ArrowRight, CheckCircle2, History } from 'lucide-react';
import Button from '../Button.jsx';
import FormAlert from '../FormAlert.jsx';
import LoadingSkeleton from '../dashboard/LoadingSkeleton.jsx';
import { formatDate, formatPaise, getFirstName } from '../../utils/formatters.js';

function GroupBalancesPanel({
  balanceData,
  isLoading,
  currentUserId,
  isGroupOwner,
  onSettle,
}) {
  const [settlingKey, setSettlingKey] = useState(null);
  const [status, setStatus] = useState({ type: '', message: '' });

  const balances = balanceData?.balances || [];
  const suggested = balanceData?.suggestedSettlements || [];
  const history = balanceData?.settlementHistory || [];

  const handleSettleClick = async (tx) => {
    const key = `${tx.fromUserId}-${tx.toUserId}-${tx.amount}`;
    const fromName = tx.fromUserId === currentUserId ? 'You' : getFirstName(tx.from?.name || 'Member');
    const toName = tx.toUserId === currentUserId ? 'You' : getFirstName(tx.to?.name || 'Member');

    const confirmed = window.confirm(
      `Record settlement: ${fromName} paid ${toName} ${formatPaise(tx.amount)}?`
    );
    if (!confirmed) return;

    setSettlingKey(key);
    setStatus({ type: '', message: '' });
    try {
      await onSettle({
        fromUser: tx.fromUserId,
        toUser: tx.toUserId,
        amount: tx.amount,
        idempotencyKey: `${key}-${Date.now()}`,
      });
      setStatus({
        type: 'success',
        message: `Recorded: ${fromName} paid ${toName} ${formatPaise(tx.amount)}.`,
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.message || 'Could not record settlement.',
      });
    } finally {
      setSettlingKey(null);
    }
  };

  return (
    <section className="dash-panel" aria-labelledby="balances-heading">
      <div className="dash-section__head">
        <h2 id="balances-heading" className="dash-section__title">
          Balances &amp; Settlements
        </h2>
        {balanceData && (
          <span
            className={`balance-summary-pill ${
              balanceData.isAllSettled ? 'balance-summary-pill--settled' : ''
            }`}
          >
            {balanceData.isAllSettled
              ? 'All settled up'
              : `${formatPaise(balanceData.totalOutstandingPaise)} unsettled`}
          </span>
        )}
      </div>

      {status.message && <FormAlert type={status.type || 'info'} message={status.message} />}

      {isLoading ? (
        <LoadingSkeleton rows={2} />
      ) : balances.length === 0 ? (
        <p className="dash-muted">Add expenses to see group balances.</p>
      ) : (
        <div className="balances-grid">
          {/* Member Net Balances */}
          <div className="balance-subsection">
            <h3 className="balance-subsection__title">Net balances</h3>
            <div className="balance-list">
              {balances.map((entry) => {
                const isSelf = entry.userId === currentUserId;
                const displayName = `${entry.user?.name || 'Member'}${isSelf ? ' (You)' : ''}`;
                const roleClass =
                  entry.netBalance > 0
                    ? 'balance-amount--pos'
                    : entry.netBalance < 0
                      ? 'balance-amount--neg'
                      : 'balance-amount--zero';

                return (
                  <div key={entry.userId} className="balance-row">
                    <div>
                      <p className="balance-row__name">{displayName}</p>
                      <p className="balance-row__meta">
                        Paid {formatPaise(entry.totalPaid)} · Share {formatPaise(entry.totalShare)}
                      </p>
                    </div>
                    <p className={`balance-amount ${roleClass}`}>
                      {entry.netBalance > 0 ? '+' : ''}
                      {formatPaise(entry.netBalance)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Suggested Minimal Settlements */}
          <div className="balance-subsection">
            <h3 className="balance-subsection__title">
              Suggested settlements ({suggested.length})
            </h3>

            {suggested.length === 0 ? (
              <div className="settled-banner">
                <CheckCircle2 size={18} aria-hidden="true" />
                <span>Everyone is settled up!</span>
              </div>
            ) : (
              <div className="balance-list">
                {suggested.map((tx) => {
                  const key = `${tx.fromUserId}-${tx.toUserId}-${tx.amount}`;
                  const fromName =
                    tx.fromUserId === currentUserId
                      ? 'You'
                      : getFirstName(tx.from?.name || 'Member');
                  const toName =
                    tx.toUserId === currentUserId
                      ? 'You'
                      : getFirstName(tx.to?.name || 'Member');
                  const canSettle =
                    currentUserId === tx.fromUserId ||
                    currentUserId === tx.toUserId ||
                    isGroupOwner;

                  return (
                    <div key={key} className="settlement-row">
                      <div className="settlement-row__flow">
                        <strong>{fromName}</strong>
                        <ArrowRight size={14} aria-hidden="true" />
                        <strong>{toName}</strong>
                        <span className="settlement-row__amount">
                          {formatPaise(tx.amount)}
                        </span>
                      </div>
                      {canSettle && (
                        <Button
                          variant="primary"
                          className="settle-btn"
                          loading={settlingKey === key}
                          onClick={() => handleSettleClick(tx)}
                        >
                          Settle up
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {history.length > 0 && (
              <div className="settlement-history">
                <h4 className="balance-subsection__sub">
                  <History size={14} aria-hidden="true" />
                  <span>Settlement history ({history.length})</span>
                </h4>
                <div className="balance-list">
                  {history.slice(0, 8).map((item) => {
                    const fromName =
                      item.fromUser?.id === currentUserId
                        ? 'You'
                        : getFirstName(item.fromUser?.name || 'Member');
                    const toName =
                      item.toUser?.id === currentUserId
                        ? 'You'
                        : getFirstName(item.toUser?.name || 'Member');
                    return (
                      <div key={item.id} className="history-row">
                        <span>
                          <strong>{fromName}</strong> paid <strong>{toName}</strong>{' '}
                          <span className="history-row__date">
                            · {formatDate(item.settledAt || item.createdAt)}
                          </span>
                        </span>
                        <strong>{formatPaise(item.amount)}</strong>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default GroupBalancesPanel;
