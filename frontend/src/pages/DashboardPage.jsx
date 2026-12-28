import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import MiniBlob from '../components/dashboard/MiniBlob.jsx';
import LoadingSkeleton from '../components/dashboard/LoadingSkeleton.jsx';
import FormAlert from '../components/FormAlert.jsx';
import CreateGroupModal from '../components/groups/CreateGroupModal.jsx';
import AddExpenseModal from '../components/expenses/AddExpenseModal.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { createGroup, fetchGroups } from '../services/groupService.js';
import { createExpense, fetchExpenses } from '../services/expenseService.js';
import { fetchGroupBalances } from '../services/settlementService.js';
import { formatDate, formatPaise, getFirstName } from '../utils/formatters.js';

function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [groups, setGroups] = useState([]);
  const [groupBalances, setGroupBalances] = useState({});
  const [expenses, setExpenses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [groupsRes, expensesRes] = await Promise.all([
        fetchGroups(),
        fetchExpenses().catch(() => ({ data: { expenses: [] } })),
      ]);
      const loadedGroups = groupsRes?.data?.groups || [];
      setGroups(loadedGroups);
      setExpenses(expensesRes?.data?.expenses || []);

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
                },
              ];
            } catch {
              return [g.id, { myNetBalance: 0, isAllSettled: true }];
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

  const { totalYouOwePaise, totalOwedToYouPaise, netBalancePaise } = useMemo(() => {
    let owe = 0;
    let owed = 0;
    Object.values(groupBalances).forEach((entry) => {
      if (entry.myNetBalance < 0) owe += Math.abs(entry.myNetBalance);
      else if (entry.myNetBalance > 0) owed += entry.myNetBalance;
    });
    return {
      totalYouOwePaise: owe,
      totalOwedToYouPaise: owed,
      netBalancePaise: owed - owe,
    };
  }, [groupBalances]);

  const hasGroups = groups.length > 0;
  const hasExpenses = expenses.length > 0;
  const isAllSettled = totalYouOwePaise === 0 && totalOwedToYouPaise === 0;
  const firstName = getFirstName(user?.name);

  const greetingSubtitle = isAllSettled
    ? "You're all settled up. Nothing to pay, nothing to collect."
    : netBalancePaise > 0
      ? `You're owed ${formatPaise(netBalancePaise)} overall.`
      : netBalancePaise < 0
        ? `You owe ${formatPaise(Math.abs(netBalancePaise))} overall.`
        : 'Balances are even across your active groups.';

  const handleSettleUpClick = () => {
    if (groups.length === 1) {
      navigate(`/groups/${groups[0].id}`);
    } else {
      navigate('/groups');
    }
  };

  const getGroupStatusLabel = (group) => {
    const info = groupBalances[group.id];
    if (!info || info.isAllSettled || info.myNetBalance === 0) return 'settled';
    if (info.myNetBalance > 0) return `owed ${formatPaise(info.myNetBalance)}`;
    return `owe ${formatPaise(Math.abs(info.myNetBalance))}`;
  };

  return (
    <DashboardLayout>
      {error && <FormAlert type="error" message={error} />}

      {/* Greeting Banner */}
      <section className="mock-hero" aria-label="Welcome greeting">
        <div className="mock-hero__left">
          <div className="mock-hero__blob" aria-hidden="true">
            <MiniBlob variant="mint" size={44} />
          </div>
          <div className="mock-hero__text">
            <h1 className="mock-hero__title">Hey, {firstName}!</h1>
            <p className="mock-hero__subtitle">{greetingSubtitle}</p>
          </div>
        </div>

        <div className="mock-hero__actions">
          <button
            type="button"
            className="mock-btn mock-btn--dark"
            onClick={() => (hasGroups ? setIsAddExpenseOpen(true) : setIsCreateGroupOpen(true))}
          >
            + Add expense
          </button>
          <button
            type="button"
            className="mock-btn mock-btn--light"
            onClick={handleSettleUpClick}
          >
            Settle up
          </button>
        </div>
      </section>

      {/* Balance Stat Cards */}
      <section className="mock-stats" aria-label="Balance summary">
        <article className="mock-stat mock-stat--owe">
          <p className="mock-stat__label">You owe</p>
          <p className="mock-stat__value">{formatPaise(totalYouOwePaise)}</p>
          <p className="mock-stat__note">Across active groups</p>
        </article>

        <article className="mock-stat mock-stat--owed">
          <p className="mock-stat__label">You are owed</p>
          <p className="mock-stat__value">{formatPaise(totalOwedToYouPaise)}</p>
          <p className="mock-stat__note">Waiting to be settled</p>
        </article>

        <article className="mock-stat mock-stat--net">
          <p className="mock-stat__label">Net balance</p>
          <p className="mock-stat__value">
            {netBalancePaise > 0 ? '+' : ''}
            {formatPaise(netBalancePaise)}
          </p>
          <p className="mock-stat__note">
            {isAllSettled ? 'All square' : 'Owed minus owing'}
          </p>
        </article>
      </section>

      {/* Main Split Panels */}
      <div className="mock-panels">
        {/* Left: Your groups */}
        <section className="mock-panel" aria-labelledby="dash-groups-heading">
          <div className="mock-panel__head">
            <h2 id="dash-groups-heading" className="mock-panel__title">
              Your groups
            </h2>
            <Link to="/groups" className="mock-panel__link">
              View all
            </Link>
          </div>

          {isLoading ? (
            <LoadingSkeleton rows={2} />
          ) : (
            <div className="mock-group-list">
              {groups.slice(0, 4).map((group) => (
                <Link
                  key={group.id}
                  to={`/groups/${group.id}`}
                  className="mock-group-row"
                >
                  <div className="mock-group-row__left">
                    <span
                      className="mock-group-row__icon"
                      style={{ backgroundColor: group.color || '#d8e6ff' }}
                      aria-hidden="true"
                    >
                      <MiniBlob variant={group.illustration || 'blue'} size={34} />
                    </span>
                    <div className="mock-group-row__meta">
                      <p className="mock-group-row__name">{group.name}</p>
                      <p className="mock-group-row__sub">
                        {group.memberCount} {group.memberCount === 1 ? 'member' : 'members'} ·{' '}
                        {getGroupStatusLabel(group)}
                      </p>
                    </div>
                  </div>
                  <ArrowRight size={16} className="mock-group-row__arrow" aria-hidden="true" />
                </Link>
              ))}

              <button
                type="button"
                className="mock-create-dashed"
                onClick={() => setIsCreateGroupOpen(true)}
              >
                + Create group
              </button>
            </div>
          )}
        </section>

        {/* Right: Get started / Recent activity */}
        <section className="mock-panel mock-panel--relative" aria-labelledby="dash-right-heading">
          <div className="mock-panel__head">
            <h2 id="dash-right-heading" className="mock-panel__title">
              {hasExpenses ? 'Recent activity' : 'Get started'}
            </h2>
            {hasExpenses && (
              <Link to="/expenses" className="mock-panel__link">
                View all
              </Link>
            )}
          </div>

          {hasExpenses ? (
            <div className="mock-activity-list">
              {expenses.slice(0, 5).map((exp) => {
                const groupName =
                  typeof exp.groupId === 'object' ? exp.groupId?.name : '';
                return (
                  <Link
                    key={exp.id}
                    to={
                      typeof exp.groupId === 'object' && exp.groupId?.id
                        ? `/groups/${exp.groupId.id}`
                        : '/expenses'
                    }
                    className="mock-activity-row"
                  >
                    <div>
                      <p className="mock-activity-row__title">{exp.description}</p>
                      <p className="mock-activity-row__sub">
                        {groupName ? `${groupName} · ` : ''}
                        {formatDate(exp.date)}
                      </p>
                    </div>
                    <strong className="mock-activity-row__amount">
                      {formatPaise(exp.amount)}
                    </strong>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="mock-steps">
              <button
                type="button"
                className="mock-step"
                onClick={() => setIsCreateGroupOpen(true)}
              >
                <span
                  className={`mock-step__circle ${hasGroups ? 'mock-step__circle--done' : ''}`}
                >
                  {hasGroups ? <Check size={16} strokeWidth={2.8} aria-hidden="true" /> : '1'}
                </span>
                <span className="mock-step__label">Create a group</span>
              </button>

              <button
                type="button"
                className="mock-step"
                onClick={() => (hasGroups ? setIsAddExpenseOpen(true) : setIsCreateGroupOpen(true))}
              >
                <span className="mock-step__circle">2</span>
                <span className="mock-step__label">Add your first expense</span>
              </button>

              <button
                type="button"
                className="mock-step"
                onClick={handleSettleUpClick}
              >
                <span className="mock-step__circle">3</span>
                <span className="mock-step__label">Settle up with friends</span>
              </button>

              <p className="mock-steps__hint">
                Your recent activity will appear here after your first expense.
              </p>
            </div>
          )}

          <div className="mock-corner-mascot" aria-hidden="true">
            <MiniBlob variant="peach" size={50} />
          </div>
        </section>
      </div>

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
