import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import LoadingSkeleton from '../components/dashboard/LoadingSkeleton.jsx';
import FormAlert from '../components/FormAlert.jsx';
import MiniBlob from '../components/dashboard/MiniBlob.jsx';
import CreateGroupModal from '../components/groups/CreateGroupModal.jsx';
import AddExpenseModal from '../components/expenses/AddExpenseModal.jsx';
import { getCategoryMeta } from '../components/expenses/expenseConstants.js';
import { useAuth } from '../hooks/useAuth.js';
import { createGroup, fetchGroups } from '../services/groupService.js';
import { createExpense, fetchExpenses } from '../services/expenseService.js';
import { fetchGroupBalances, recordSettlement } from '../services/settlementService.js';
import { openRazorpayTestCheckout } from '../services/paymentService.js';
import { fetchBudgetSummary } from '../services/analyticsService.js';
import { parseExpenseWithAI } from '../services/aiService.js';
import { formatDate, formatPaise, getFirstName } from '../utils/formatters.js';

function formatCompactAmount(paise) {
  const rupees = (paise || 0) / 100;
  const hasDecimals = Math.abs(rupees - Math.round(rupees)) > 0.001;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(rupees);
}

function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [groups, setGroups] = useState([]);
  const [groupBalances, setGroupBalances] = useState({});
  const [expenses, setExpenses] = useState([]);
  const [budgetSummary, setBudgetSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [settlingKey, setSettlingKey] = useState(null);
  const [rzpKey, setRzpKey] = useState(null);
  const [settleFeedback, setSettleFeedback] = useState({ type: '', message: '' });

  // Inline Smart Assistant (reuses existing parseExpenseWithAI + createExpense)
  const [assistantInput, setAssistantInput] = useState('');
  const [assistantReply, setAssistantReply] = useState('');
  const [assistantStage, setAssistantStage] = useState('idle');
  const [assistantResult, setAssistantResult] = useState(null);
  const [assistantError, setAssistantError] = useState('');
  const [assistantSuccess, setAssistantSuccess] = useState('');

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [groupsRes, expensesRes, budgetRes] = await Promise.all([
        fetchGroups(),
        fetchExpenses().catch(() => ({ data: { expenses: [] } })),
        fetchBudgetSummary().catch(() => ({ data: null })),
      ]);
      const loadedGroups = groupsRes?.data?.groups || [];
      setGroups(loadedGroups);
      setExpenses(expensesRes?.data?.expenses || []);
      setBudgetSummary(budgetRes?.data || null);

      if (loadedGroups.length > 0) {
        const balanceEntries = await Promise.all(
          loadedGroups.map(async (g) => {
            try {
              const res = await fetchGroupBalances(g.id);
              const myEntry = (res?.data?.balances || []).find(
                (b) => b.userId === user?.id
              );
              return [
                g.id,
                {
                  myNetBalance: myEntry?.netBalance || 0,
                  isAllSettled: Boolean(res?.data?.isAllSettled),
                  suggestedSettlements: res?.data?.suggestedSettlements || [],
                },
              ];
            } catch {
              return [
                g.id,
                { myNetBalance: 0, isAllSettled: true, suggestedSettlements: [] },
              ];
            }
          })
        );
        setGroupBalances(Object.fromEntries(balanceEntries));
      } else {
        setGroupBalances({});
      }
    } catch (err) {
      setError(err.message || 'Could not load your dashboard right now.');
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleCreateGroup = async (payload) => {
    await createGroup(payload);
    await loadDashboard();
  };

  const handleAddExpense = async (payload) => {
    await createExpense(payload);
    await loadDashboard();
  };

  const {
    totalYouOwePaise,
    totalOwedToYouPaise,
    netBalancePaise,
    oweGroupCount,
    owedGroupCount,
    oweGroups,
    mySettlements,
  } = useMemo(() => {
    let owe = 0;
    let owed = 0;
    const oweList = [];
    let owedCount = 0;
    const settlements = [];

    groups.forEach((group) => {
      const entry = groupBalances[group.id];
      if (!entry) return;

      if (entry.myNetBalance < 0) {
        owe += Math.abs(entry.myNetBalance);
        oweList.push(group.name);
      } else if (entry.myNetBalance > 0) {
        owed += entry.myNetBalance;
        owedCount += 1;
      }

      (entry.suggestedSettlements || []).forEach((tx) => {
        if (tx.fromUserId === user?.id || tx.toUserId === user?.id) {
          settlements.push({
            ...tx,
            groupId: group.id,
            groupName: group.name,
            isYouOwing: tx.fromUserId === user?.id,
          });
        }
      });
    });

    return {
      totalYouOwePaise: owe,
      totalOwedToYouPaise: owed,
      netBalancePaise: owed - owe,
      oweGroupCount: oweList.length,
      owedGroupCount: owedCount,
      oweGroups: oweList,
      mySettlements: settlements,
    };
  }, [groups, groupBalances, user?.id]);

  const {
    totalSpendingPaise,
    averageExpensePaise,
    largestExpensePaise,
    categoryTotals,
    groupTotals,
  } = useMemo(() => {
    let total = 0;
    let largest = 0;
    const catMap = new Map();
    const grpMap = new Map();

    groups.forEach((g) => {
      grpMap.set(g.id, { id: g.id, name: g.name, amount: 0 });
    });

    expenses.forEach((exp) => {
      const amount = exp.amount || 0;
      total += amount;
      if (amount > largest) largest = amount;

      const catId = exp.category || 'other';
      catMap.set(catId, (catMap.get(catId) || 0) + amount);

      const gId = typeof exp.groupId === 'object' ? exp.groupId?.id : exp.groupId;
      const gName = typeof exp.groupId === 'object' ? exp.groupId?.name : 'Group';
      if (gId) {
        const existing = grpMap.get(gId) || { id: gId, name: gName, amount: 0 };
        existing.amount += amount;
        grpMap.set(gId, existing);
      }
    });

    const categories = Array.from(catMap.entries())
      .map(([id, amount]) => ({
        id,
        label: getCategoryMeta(id).label,
        amount,
      }))
      .sort((a, b) => b.amount - a.amount);

    const groupRows = Array.from(grpMap.values()).sort((a, b) => b.amount - a.amount);

    return {
      totalSpendingPaise: total,
      averageExpensePaise: expenses.length > 0 ? Math.round(total / expenses.length) : 0,
      largestExpensePaise: largest,
      categoryTotals: categories,
      groupTotals: groupRows,
    };
  }, [expenses, groups]);

  const maxCategoryAmount = categoryTotals[0]?.amount || 1;
  const maxGroupAmount = groupTotals[0]?.amount || 1;

  const hasGroups = groups.length > 0;
  const isAllSettled = totalYouOwePaise === 0 && totalOwedToYouPaise === 0;
  const firstName = getFirstName(user?.name);

  const summarySubtitle = isAllSettled
    ? `Hey ${firstName}, you're all settled up.`
    : netBalancePaise < 0
      ? `Hey ${firstName}, you owe ${formatPaise(Math.abs(netBalancePaise))}${
          oweGroups.length === 1 ? ` in ${oweGroups[0]}` : ` across ${oweGroups.length} groups`
        }.`
      : netBalancePaise > 0
        ? `Hey ${firstName}, you're owed ${formatPaise(netBalancePaise)} overall.`
        : `Hey ${firstName}, your balances are even across active groups.`;

  const handleSettleUpClick = () => {
    if (groups.length === 1) {
      navigate(`/groups/${groups[0].id}`);
    } else {
      navigate('/groups');
    }
  };

  const handleRecordPayment = async (tx) => {
    const key = `${tx.groupId}-${tx.fromUserId}-${tx.toUserId}-${tx.amount}`;
    const fromLabel = tx.isYouOwing ? 'You' : tx.from?.name || 'Member';
    const toLabel = tx.isYouOwing ? tx.to?.name || 'Member' : 'You';
    const confirmed = window.confirm(
      `Record payment: ${fromLabel} paid ${toLabel} ${formatPaise(tx.amount)} in ${tx.groupName}?`
    );
    if (!confirmed) return;

    setSettlingKey(key);
    setSettleFeedback({ type: '', message: '' });
    try {
      await recordSettlement({
        groupId: tx.groupId,
        fromUser: tx.fromUserId,
        toUser: tx.toUserId,
        amount: tx.amount,
        idempotencyKey: `${key}-${Date.now()}`,
      });
      setSettleFeedback({
        type: 'success',
        message: `Payment of ${formatPaise(tx.amount)} recorded in ${tx.groupName}.`,
      });
      await loadDashboard();
    } catch (err) {
      setSettleFeedback({
        type: 'error',
        message: err.message || 'Could not record payment.',
      });
    } finally {
      setSettlingKey(null);
    }
  };

  const handleRazorpayPay = async (tx) => {
    const key = `${tx.groupId}-${tx.fromUserId}-${tx.toUserId}-${tx.amount}`;
    setRzpKey(key);
    setSettleFeedback({ type: '', message: '' });

    try {
      await openRazorpayTestCheckout({
        groupId: tx.groupId,
        toUser: tx.toUserId,
        receiverName: getFirstName(tx.to?.name || 'Member'),
        groupName: tx.groupName,
        onSuccess: async (verifyRes, order) => {
          setSettleFeedback({
            type: 'success',
            message:
              verifyRes?.message ||
              `Test payment of ${formatPaise(order.amount)} verified and settled in ${tx.groupName}.`,
          });
          setRzpKey(null);
          await loadDashboard();
        },
        onPending: (verifyRes) => {
          setSettleFeedback({
            type: 'info',
            message:
              verifyRes?.message ||
              'Payment is pending confirmation. Your balance has not changed yet.',
          });
          setRzpKey(null);
        },
        onCancel: () => {
          setSettleFeedback({
            type: 'info',
            message: 'Payment cancelled. Your balance has not changed.',
          });
          setRzpKey(null);
        },
        onError: (message) => {
          setSettleFeedback({ type: 'error', message });
          setRzpKey(null);
        },
      });
    } catch (err) {
      setSettleFeedback({
        type: 'error',
        message: err.message || 'Could not start Razorpay test checkout.',
      });
      setRzpKey(null);
    }
  };

  const runAssistantParse = async ({ replyText = '' } = {}) => {
    const trimmed = assistantInput.trim();
    if (!trimmed) {
      setAssistantError('Enter an expense description first.');
      return;
    }

    setAssistantError('');
    setAssistantSuccess('');
    setAssistantStage('processing');

    try {
      const response = await parseExpenseWithAI({
        input: trimmed,
        groupId: 'auto',
        clarificationAnswer: replyText.trim() || undefined,
      });
      const data = response?.data;
      setAssistantResult(data);
      setAssistantStage(data?.needsClarification ? 'clarification' : 'preview');
    } catch (err) {
      setAssistantError(err.message || 'Could not evaluate that expense.');
      setAssistantStage('idle');
    }
  };

  const handleAssistantSubmit = (event) => {
    event.preventDefault();
    setAssistantReply('');
    runAssistantParse();
  };

  const handleAssistantClarify = (event) => {
    event.preventDefault();
    if (!assistantReply.trim()) {
      setAssistantError('Please answer the question to continue.');
      return;
    }
    runAssistantParse({ replyText: assistantReply });
    setAssistantReply('');
  };

  const handleConfirmAssistantDraft = async () => {
    const draft = assistantResult?.draft;
    if (!draft?.groupId || !draft?.paidBy || !draft?.participants?.length || !draft?.amount) {
      setAssistantError('Some required details are missing. Please try again.');
      return;
    }

    setAssistantError('');
    setAssistantStage('saving');
    try {
      const participantsPayload =
        draft.splitType === 'equal'
          ? draft.participants.map((userId) => ({ user: userId }))
          : draft.splitType === 'percentage'
            ? draft.shares.map((s) => ({ user: s.user, percentageBps: s.percentageBps }))
            : draft.shares.map((s) => ({ user: s.user, share: s.share }));

      await createExpense({
        groupId: draft.groupId,
        description: draft.description,
        amount: draft.amount,
        paidBy: draft.paidBy,
        participants: participantsPayload,
        splitType: draft.splitType,
        category: draft.category,
        date: draft.expenseDate,
        notes: draft.notes || '',
      });

      setAssistantSuccess(`Added "${draft.description}" (${formatPaise(draft.amount)}).`);
      setAssistantInput('');
      setAssistantResult(null);
      setAssistantStage('idle');
      await loadDashboard();
    } catch (err) {
      setAssistantError(err.message || 'Could not save the expense.');
      setAssistantStage('preview');
    }
  };

  const resetAssistant = () => {
    setAssistantResult(null);
    setAssistantReply('');
    setAssistantError('');
    setAssistantSuccess('');
    setAssistantStage('idle');
  };

  const getGroupStatus = (group) => {
    const info = groupBalances[group.id];
    if (!info || info.isAllSettled || info.myNetBalance === 0) {
      return { label: 'Settled', className: 'ov-group-card__status' };
    }
    if (info.myNetBalance < 0) {
      return {
        label: `You owe ${formatCompactAmount(Math.abs(info.myNetBalance))}`,
        className: 'ov-group-card__status ov-group-card__status--owe',
      };
    }
    return {
      label: `Owed ${formatCompactAmount(info.myNetBalance)}`,
      className: 'ov-group-card__status ov-group-card__status--owed',
    };
  };

  const getMySharePaise = (exp) => {
    const participants = Array.isArray(exp.participants) ? exp.participants : [];
    const match = participants.find((p) => {
      const uid = typeof p.user === 'object' ? p.user?.id : p.user;
      return uid === user?.id;
    });
    return match ? match.share || 0 : 0;
  };

  const draft = assistantResult?.draft || null;

  const overallBudget = budgetSummary?.overall || null;
  const budgetStatus = overallBudget?.status || null;

  return (
    <DashboardLayout>
      {error && <FormAlert type="error" message={error} />}
      {settleFeedback.message && (
        <FormAlert type={settleFeedback.type || 'info'} message={settleFeedback.message} />
      )}

      {/* 1. Hero Banner: greeting, dynamic summary, mascot artwork & actions */}
      <header className="ov-hero">
        <div className="ov-hero__content">
          <h1 className="ov-hero__title">Hey {firstName}!</h1>
          <p className="ov-hero__subtitle">{summarySubtitle}</p>
        </div>

        <div className="ov-hero__art" aria-hidden="true">
          <svg
            className="ov-hero__ribbon"
            viewBox="0 0 360 120"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M8 106 C64 90, 96 48, 128 58 C160 68, 152 108, 188 94 C216 82, 232 46, 266 54"
              stroke="#121214"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
          <span className="ov-hero__blob ov-hero__blob--mint">
            <MiniBlob variant="mint" size={56} />
          </span>
          <span className="ov-hero__blob ov-hero__blob--blue">
            <MiniBlob variant="blue" size={116} />
          </span>
          <span className="ov-hero__blob ov-hero__blob--yellow">
            <MiniBlob variant="yellow" size={98} />
          </span>
        </div>

        <div className="ov-hero__actions">
          <button
            type="button"
            className="ov-btn ov-btn--primary ov-btn--pill"
            onClick={() => (hasGroups ? setIsAddExpenseOpen(true) : setIsCreateGroupOpen(true))}
          >
            + Add expense
          </button>
          <button
            type="button"
            className="ov-btn ov-btn--pill"
            onClick={handleSettleUpClick}
          >
            Settle up
          </button>
        </div>
      </header>

      {/* 2. Smart Assistant input */}
      <section className="ov-card" aria-labelledby="ov-assistant-heading">
        <div className="ov-card__head">
          <h2 id="ov-assistant-heading" className="ov-card__title">
            Smart Assistant
          </h2>
        </div>

        <form className="ov-assistant-form" onSubmit={handleAssistantSubmit}>
          <input
            type="text"
            className="ov-assistant-input"
            value={assistantInput}
            onChange={(e) => setAssistantInput(e.target.value)}
            placeholder="Try: I paid 900 for pizza in Goa trip"
            aria-label="Describe an expense for Smart Assistant"
            disabled={assistantStage === 'processing' || assistantStage === 'saving'}
          />
          <button
            type="submit"
            className="ov-btn ov-btn--primary ov-btn--pill ov-assistant-submit"
            disabled={
              assistantStage === 'processing' ||
              assistantStage === 'saving' ||
              !assistantInput.trim()
            }
          >
            {assistantStage === 'processing' ? 'Evaluating…' : 'Split it~'}
          </button>
        </form>

        {(assistantError ||
          assistantSuccess ||
          assistantStage === 'clarification' ||
          assistantStage === 'preview' ||
          assistantStage === 'saving') && (
          <div className="ov-assistant-feedback">
            {assistantError && <p className="ov-assistant-error">{assistantError}</p>}
            {assistantSuccess && <p className="ov-assistant-success">{assistantSuccess}</p>}

            {assistantStage === 'clarification' && assistantResult && (
              <>
                {assistantResult.clarificationQuestions?.length > 0 && (
                  <ul className="ov-assistant-questions">
                    {assistantResult.clarificationQuestions.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                )}
                <form className="ov-assistant-reply-row" onSubmit={handleAssistantClarify}>
                  <input
                    type="text"
                    className="ov-assistant-input"
                    value={assistantReply}
                    onChange={(e) => setAssistantReply(e.target.value)}
                    placeholder="Type your answer..."
                  />
                  <button type="submit" className="ov-btn ov-btn--primary">
                    Update
                  </button>
                  <button type="button" className="ov-btn" onClick={resetAssistant}>
                    Cancel
                  </button>
                </form>
              </>
            )}

            {(assistantStage === 'preview' || assistantStage === 'saving') && draft && (
              <div className="ov-assistant-preview">
                <div>
                  <p className="ov-assistant-preview__title">
                    {draft.description} · {formatPaise(draft.amount)}
                  </p>
                  <p className="ov-assistant-preview__meta">
                    {draft.groupName || 'Group'} · Paid by {draft.paidByDetails?.name || 'Member'}{' '}
                    · {getCategoryMeta(draft.category).label}
                  </p>
                </div>
                <div className="ov-assistant-preview__actions">
                  <button
                    type="button"
                    className="ov-btn ov-btn--primary"
                    onClick={handleConfirmAssistantDraft}
                    disabled={assistantStage === 'saving'}
                  >
                    {assistantStage === 'saving' ? 'Saving…' : 'Confirm & add'}
                  </button>
                  <button
                    type="button"
                    className="ov-btn"
                    onClick={resetAssistant}
                    disabled={assistantStage === 'saving'}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. Four Pastel Stats with matching MiniBlobs */}
      <section className="ov-stats" aria-label="Spending summary">
        <article className="ov-stat ov-stat--pink">
          <div className="ov-stat__top">
            <p className="ov-stat__label">You owe</p>
            <span className="ov-stat__blob" aria-hidden="true">
              <MiniBlob variant="pink" size={34} />
            </span>
          </div>
          <p
            className={`ov-stat__value ${
              totalYouOwePaise > 0 ? 'ov-stat__value--owed' : ''
            }`}
          >
            {formatPaise(totalYouOwePaise)}
          </p>
          <p className="ov-stat__note">
            {oweGroupCount === 0
              ? 'All settled'
              : `${oweGroupCount} ${oweGroupCount === 1 ? 'group' : 'groups'}`}
          </p>
        </article>

        <article className="ov-stat ov-stat--mint">
          <div className="ov-stat__top">
            <p className="ov-stat__label">You are owed</p>
            <span className="ov-stat__blob" aria-hidden="true">
              <MiniBlob variant="mint" size={34} />
            </span>
          </div>
          <p className="ov-stat__value">{formatPaise(totalOwedToYouPaise)}</p>
          <p className="ov-stat__note">
            {owedGroupCount === 0
              ? 'Nothing pending'
              : `${owedGroupCount} ${owedGroupCount === 1 ? 'group' : 'groups'}`}
          </p>
        </article>

        <article className="ov-stat ov-stat--blue">
          <div className="ov-stat__top">
            <p className="ov-stat__label">Total spending</p>
            <span className="ov-stat__blob" aria-hidden="true">
              <MiniBlob variant="blue" size={34} />
            </span>
          </div>
          <p className="ov-stat__value">{formatPaise(totalSpendingPaise)}</p>
          <p className="ov-stat__note">
            {expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'}
          </p>
        </article>

        <article
          className={`ov-stat ov-stat--yellow ${
            budgetStatus === 'over'
              ? 'ov-stat--budget-over'
              : budgetStatus === 'warning'
                ? 'ov-stat--budget-warning'
                : ''
          }`}
        >
          <div className="ov-stat__top">
            <p className="ov-stat__label">Budget left</p>
            <span className="ov-stat__blob" aria-hidden="true">
              <MiniBlob variant="yellow" size={34} />
            </span>
          </div>
          {overallBudget ? (
            <>
              <p
                className={`ov-stat__value ${
                  budgetStatus === 'over'
                    ? 'ov-stat__value--over'
                    : budgetStatus === 'warning'
                      ? 'ov-stat__value--warning'
                      : ''
                }`}
              >
                {overallBudget.remaining >= 0
                  ? formatPaise(overallBudget.remaining)
                  : `-${formatPaise(Math.abs(overallBudget.remaining))}`}
              </p>
              <div
                className="ov-budget-track ov-budget-track--compact"
                role="progressbar"
                aria-label="Monthly budget used"
                aria-valuenow={Math.round(overallBudget.percentageUsed)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className={`ov-budget-fill ov-budget-fill--${budgetStatus}`}
                  style={{
                    width: `${Math.min(100, Math.max(0, overallBudget.percentageUsed))}%`,
                  }}
                />
              </div>
              <p className="ov-stat__note">
                {budgetStatus === 'over'
                  ? `Over budget (${overallBudget.percentageUsed.toFixed(0)}%)`
                  : budgetStatus === 'warning'
                    ? `Warning: ${overallBudget.percentageUsed.toFixed(0)}% used`
                    : `${formatPaise(overallBudget.spent)} of ${formatPaise(overallBudget.monthlyLimit)}`}
              </p>
            </>
          ) : (
            <>
              <p className="ov-stat__value">Not set</p>
              <p className="ov-stat__note">
                <Link to="/profile" className="ov-card__link">
                  Set budget
                </Link>
              </p>
            </>
          )}
        </article>
      </section>

      {/* 4. Three Panels: category, group, to settle */}
      <section className="ov-panels" aria-label="Spending breakdown and settlements">
        <article className="ov-card">
          <div className="ov-card__head">
            <h2 className="ov-card__title">Where it went</h2>
          </div>
          {categoryTotals.length === 0 ? (
            <p className="ov-empty-inline">No expenses recorded yet.</p>
          ) : (
            <div className="ov-bars ov-bars--category">
              {categoryTotals.slice(0, 5).map((item) => (
                <div key={item.id} className="ov-bar-row">
                  <div className="ov-bar-row__meta">
                    <span className="ov-bar-row__label">{item.label}</span>
                    <span className="ov-bar-row__amount">
                      {formatCompactAmount(item.amount)}
                    </span>
                  </div>
                  <div className="ov-bar-track">
                    <div
                      className="ov-bar-fill"
                      style={{
                        width: `${
                          item.amount > 0
                            ? Math.max(4, Math.round((item.amount / maxCategoryAmount) * 100))
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="ov-card">
          <div className="ov-card__head">
            <h2 className="ov-card__title">By group</h2>
          </div>
          {groupTotals.length === 0 ? (
            <p className="ov-empty-inline">No groups yet.</p>
          ) : (
            <div className="ov-bars ov-bars--group">
              {groupTotals.slice(0, 5).map((item) => (
                <div key={item.id} className="ov-bar-row">
                  <div className="ov-bar-row__meta">
                    <span className="ov-bar-row__label">{item.name}</span>
                    <span className="ov-bar-row__amount">
                      {formatCompactAmount(item.amount)}
                    </span>
                  </div>
                  <div className="ov-bar-track">
                    <div
                      className="ov-bar-fill"
                      style={{
                        width: `${
                          item.amount > 0
                            ? Math.max(4, Math.round((item.amount / maxGroupAmount) * 100))
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="ov-card">
          <div className="ov-card__head">
            <h2 className="ov-card__title">Time to settle</h2>
          </div>
          {mySettlements.length === 0 ? (
            <p className="ov-empty-inline">Nothing to settle right now.</p>
          ) : (
            <div className="ov-settle-list">
              {mySettlements.slice(0, 3).map((tx) => {
                const key = `${tx.groupId}-${tx.fromUserId}-${tx.toUserId}-${tx.amount}`;
                const title = tx.isYouOwing
                  ? `You owe ${tx.to?.name || 'Member'}`
                  : `${tx.from?.name || 'Member'} owes you`;

                return (
                  <div key={key} className="ov-settle-item">
                    <div className="ov-settle-item__top">
                      <span className="ov-settle-item__blob" aria-hidden="true">
                        <MiniBlob variant={tx.isYouOwing ? 'pink' : 'mint'} size={42} />
                      </span>
                      <div className="ov-settle-item__info">
                        <p className="ov-settle-item__title">{title}</p>
                        <p className="ov-settle-item__sub">{tx.groupName}</p>
                      </div>
                      <span
                        className={`ov-settle-item__amount ${
                          tx.isYouOwing ? '' : 'ov-settle-item__amount--positive'
                        }`}
                      >
                        {formatCompactAmount(tx.amount)}
                      </span>
                    </div>
                    {tx.isYouOwing ? (
                      <div className="ov-settle-item__actions">
                        <button
                          type="button"
                          className="ov-btn ov-btn--primary ov-btn--pill ov-btn--full"
                          disabled={rzpKey === key || settlingKey === key}
                          onClick={() => handleRazorpayPay(tx)}
                        >
                          {rzpKey === key ? 'Opening Razorpay…' : 'Pay with Razorpay (Test)'}
                        </button>
                        <button
                          type="button"
                          className="ov-btn ov-btn--outline-dark ov-btn--pill ov-btn--full"
                          disabled={settlingKey === key || rzpKey === key}
                          onClick={() => handleRecordPayment(tx)}
                        >
                          {settlingKey === key ? 'Recording…' : 'Record manually'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="ov-btn ov-btn--outline-dark ov-btn--pill ov-btn--full"
                        disabled={settlingKey === key}
                        onClick={() => handleRecordPayment(tx)}
                      >
                        {settlingKey === key ? 'Recording…' : 'Record payment'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </section>

      {/* 5. Your crew */}
      <section className="ov-card" aria-labelledby="ov-groups-heading">
        <div className="ov-card__head">
          <h2 id="ov-groups-heading" className="ov-card__title">
            Your crew
          </h2>
          <button
            type="button"
            className="ov-card__link"
            onClick={() => setIsCreateGroupOpen(true)}
          >
            + Create group
          </button>
        </div>

        {isLoading ? (
          <LoadingSkeleton rows={2} />
        ) : groups.length === 0 ? (
          <p className="ov-empty-inline">
            No groups yet. Create a group to start splitting expenses.
          </p>
        ) : (
          <div className="ov-groups-grid">
            {groups.map((group, idx) => {
              const status = getGroupStatus(group);
              const crewTones = ['pink', 'mint', 'blue', 'yellow', 'peach'];
              const blobVariant = group.illustration || crewTones[idx % crewTones.length];
              const crewToneClass = `ov-group-card--${crewTones[idx % crewTones.length]}`;

              return (
                <Link
                  key={group.id}
                  to={`/groups/${group.id}`}
                  className={`ov-group-card ${crewToneClass}`}
                >
                  <span className="ov-group-card__blob" aria-hidden="true">
                    <MiniBlob variant={blobVariant} size={42} />
                  </span>
                  <div className="ov-group-card__body">
                    <p className="ov-group-card__name">{group.name}</p>
                    <p className="ov-group-card__meta">
                      {group.memberCount} {group.memberCount === 1 ? 'member' : 'members'} ·{' '}
                      <span className={status.className}>{status.label}</span>
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. Recent activity table */}
      <section className="ov-card" aria-labelledby="ov-activity-heading">
        <div className="ov-card__head">
          <h2 id="ov-activity-heading" className="ov-card__title">
            Recent activity
          </h2>
          <Link to="/expenses" className="ov-card__link">
            View all
          </Link>
        </div>

        {isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : expenses.length === 0 ? (
          <p className="ov-empty-inline">
            Your recent expenses will appear here once you add one.
          </p>
        ) : (
          <div className="ov-table-wrap">
            <table className="ov-table">
              <thead>
                <tr>
                  <th>Expense</th>
                  <th>Category</th>
                  <th>Group</th>
                  <th>Paid by</th>
                  <th className="ov-num">Date</th>
                  <th className="ov-num">Your share</th>
                  <th className="ov-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {expenses.slice(0, 8).map((exp) => {
                  const categoryMeta = getCategoryMeta(exp.category);
                  const groupObj = typeof exp.groupId === 'object' ? exp.groupId : null;
                  const payerObj = typeof exp.paidBy === 'object' ? exp.paidBy : null;
                  const payerLabel =
                    payerObj?.id === user?.id ? 'You' : payerObj?.name || 'Member';
                  const myShare = getMySharePaise(exp);

                  const overallBudget = budgetSummary?.overall || null;
  const budgetStatus = overallBudget?.status || null;

  return (
                    <tr key={exp.id}>
                      <td>
                        <Link
                          to={groupObj?.id ? `/groups/${groupObj.id}` : '/expenses'}
                          className="ov-table-link"
                        >
                          {exp.description}
                        </Link>
                      </td>
                      <td>{categoryMeta.label}</td>
                      <td>{groupObj?.name || '—'}</td>
                      <td>{payerLabel}</td>
                      <td className="ov-num">{formatDate(exp.date)}</td>
                      <td className="ov-num">{formatPaise(myShare)}</td>
                      <td className="ov-num">{formatPaise(exp.amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CreateGroupModal
        isOpen={isCreateGroupOpen}
        onClose={() => setIsCreateGroupOpen(false)}
        onSubmit={handleCreateGroup}
      />

      <AddExpenseModal
        isOpen={isAddExpenseOpen}
        onClose={() => setIsAddExpenseOpen(false)}
        onSubmit={handleAddExpense}
        groups={groups}
      />
    </DashboardLayout>
  );
}

export default DashboardPage;
