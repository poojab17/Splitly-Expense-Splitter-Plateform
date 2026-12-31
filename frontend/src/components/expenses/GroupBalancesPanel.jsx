import { useState } from 'react';
import { ArrowRight, CheckCircle2, History } from 'lucide-react';
import Button from '../Button.jsx';
import FormAlert from '../FormAlert.jsx';
import LoadingSkeleton from '../dashboard/LoadingSkeleton.jsx';
import {
  cancelRazorpayTestOrder,
  createRazorpayTestOrder,
  loadRazorpayScript,
  verifyRazorpayTestPayment,
} from '../../services/paymentService.js';
import { formatDate, formatPaise, getFirstName } from '../../utils/formatters.js';

function GroupBalancesPanel({
  balanceData,
  isLoading,
  currentUserId,
  isGroupOwner,
  groupId,
  onSettle,
  onBalancesUpdate,
}) {
  const [settlingKey, setSettlingKey] = useState(null);
  const [rzpKey, setRzpKey] = useState(null);
  const [status, setStatus] = useState({ type: '', message: '' });

  const balances = balanceData?.balances || [];
  const suggested = balanceData?.suggestedSettlements || [];
  const history = balanceData?.settlementHistory || [];

  const handleSettleClick = async (tx) => {
    const key = `${tx.fromUserId}-${tx.toUserId}-${tx.amount}`;
    const fromName =
      tx.fromUserId === currentUserId ? 'You' : getFirstName(tx.from?.name || 'Member');
    const toName =
      tx.toUserId === currentUserId ? 'You' : getFirstName(tx.to?.name || 'Member');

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

  const handleRazorpayPayClick = async (tx) => {
    const effectiveGroupId = groupId || balanceData?.groupId;
    if (!effectiveGroupId) {
      setStatus({ type: 'error', message: 'Missing group ID for payment.' });
      return;
    }

    const key = `${tx.fromUserId}-${tx.toUserId}-${tx.amount}`;
    const toName = getFirstName(tx.to?.name || 'Member');

    setRzpKey(key);
    setStatus({ type: '', message: '' });

    try {
      await loadRazorpayScript();

      // Server calculates authoritative amount in paise from real balance ledger
      const orderRes = await createRazorpayTestOrder({
        groupId: effectiveGroupId,
        toUser: tx.toUserId,
      });

      const order = orderRes?.data;
      if (!order?.keyId || !order?.orderId || !order?.keyId.startsWith('rzp_test_')) {
        throw new Error('Razorpay test mode is not properly configured on the server.');
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: 'Splitly (Test Mode)',
        description: `Test settlement to ${order.receiverName || toName} in ${order.groupName || 'group'}`,
        order_id: order.orderId,
        theme: { color: '#2b2b34' },
        handler: async (response) => {
          try {
            const verifyRes = await verifyRazorpayTestPayment(response);
            if (verifyRes?.data?.settled && verifyRes?.data?.summary) {
              if (onBalancesUpdate) {
                onBalancesUpdate({
                  groupId: effectiveGroupId,
                  ...verifyRes.data.summary,
                  settlementHistory: verifyRes.data.settlementHistory || [],
                });
              }
              setStatus({
                type: 'success',
                message:
                  verifyRes.message ||
                  `Test payment of ${formatPaise(order.amount)} verified and settled.`,
              });
            } else {
              setStatus({
                type: 'info',
                message:
                  verifyRes?.message ||
                  'Payment is pending confirmation. Your balance has not changed yet.',
              });
            }
          } catch (err) {
            setStatus({
              type: 'error',
              message:
                err.message ||
                'Could not verify test payment. Your balance has not changed.',
            });
          } finally {
            setRzpKey(null);
          }
        },
        modal: {
          ondismiss: async () => {
            try {
              await cancelRazorpayTestOrder(order.orderId);
            } catch {
              // Non-fatal; balance is unchanged either way.
            }
            setStatus({
              type: 'info',
              message: 'Payment cancelled. Your balance has not changed.',
            });
            setRzpKey(null);
          },
        },
      });

      rzp.on('payment.failed', (resp) => {
        const desc = resp?.error?.description || 'Test payment failed.';
        setStatus({
          type: 'error',
          message: `${desc} Your balance has not changed.`,
        });
        setRzpKey(null);
      });

      rzp.open();
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.message || 'Could not start Razorpay test checkout.',
      });
      setRzpKey(null);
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
                  const isDebtorSelf = currentUserId === tx.fromUserId;
                  const canSettle =
                    isDebtorSelf || currentUserId === tx.toUserId || isGroupOwner;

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
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                          <Button
                            variant="primary"
                            className="settle-btn"
                            loading={settlingKey === key}
                            disabled={rzpKey === key}
                            onClick={() => handleSettleClick(tx)}
                          >
                            Settle up
                          </Button>
                          {isDebtorSelf && (
                            <Button
                              variant="outline"
                              className="settle-btn"
                              loading={rzpKey === key}
                              disabled={settlingKey === key}
                              onClick={() => handleRazorpayPayClick(tx)}
                            >
                              Pay with Razorpay (Test)
                            </Button>
                          )}
                        </div>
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
                    const isTest =
                      item.isTestPayment || item.paymentMethod === 'razorpay_test';
                    return (
                      <div key={item.id} className="history-row">
                        <span>
                          <strong>{fromName}</strong> paid <strong>{toName}</strong>{' '}
                          {isTest && (
                            <span
                              className="ov-budget-badge ov-budget-badge--warning"
                              style={{ marginLeft: '0.35rem' }}
                            >
                              Test payment
                            </span>
                          )}{' '}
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
