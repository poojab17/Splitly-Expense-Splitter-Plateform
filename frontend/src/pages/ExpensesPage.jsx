import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, RotateCcw, Sparkles } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import Button from '../components/Button.jsx';
import FormAlert from '../components/FormAlert.jsx';
import EmptyState from '../components/dashboard/EmptyState.jsx';
import LoadingSkeleton from '../components/dashboard/LoadingSkeleton.jsx';
import AddExpenseModal from '../components/expenses/AddExpenseModal.jsx';
import ExpenseCard from '../components/expenses/ExpenseCard.jsx';
import { EXPENSE_CATEGORIES } from '../components/expenses/expenseConstants.js';
import { useAuth } from '../hooks/useAuth.js';
import { fetchGroups } from '../services/groupService.js';
import {
  createExpense,
  deleteExpense,
  fetchExpenses,
  updateExpense,
} from '../services/expenseService.js';
import { formatPaise } from '../utils/formatters.js';

function ExpensesPage() {
  const { user } = useAuth();

  const [groups, setGroups] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [isLoadingGroups, setIsLoadingGroups] = useState(true);
  const [isLoadingExpenses, setIsLoadingExpenses] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  // Filters
  const [groupFilter, setGroupFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [payerFilter, setPayerFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadGroups = useCallback(async () => {
    setIsLoadingGroups(true);
    try {
      const res = await fetchGroups();
      setGroups(res?.data?.groups || []);
    } catch (err) {
      setError(err.message || 'Could not load your groups.');
    } finally {
      setIsLoadingGroups(false);
    }
  }, []);

  const loadExpenses = useCallback(async () => {
    setIsLoadingExpenses(true);
    setError('');
    try {
      const res = await fetchExpenses({
        groupId: groupFilter,
        category: categoryFilter,
        paidBy: payerFilter,
        date: dateFilter,
      });
      setExpenses(res?.data?.expenses || []);
    } catch (err) {
      setError(err.message || 'Could not load expenses.');
    } finally {
      setIsLoadingExpenses(false);
    }
  }, [groupFilter, categoryFilter, payerFilter, dateFilter]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const availablePayers = useMemo(() => {
    const relevantGroups =
      groupFilter === 'all'
        ? groups
        : groups.filter((g) => g.id === groupFilter);

    const map = new Map();
    relevantGroups.forEach((group) => {
      (group.members || []).forEach((member) => {
        if (member?.id && !map.has(member.id)) {
          map.set(member.id, member);
        }
      });
    });
    return Array.from(map.values());
  }, [groups, groupFilter]);

  const totalPaise = useMemo(
    () => expenses.reduce((sum, exp) => sum + (exp.amount || 0), 0),
    [expenses]
  );

  const paidByYouPaise = useMemo(
    () =>
      expenses.reduce((sum, exp) => {
        const payerId = typeof exp.paidBy === 'object' ? exp.paidBy?.id : exp.paidBy;
        return payerId === user?.id ? sum + (exp.amount || 0) : sum;
      }, 0),
    [expenses, user?.id]
  );

  const hasActiveFilters =
    groupFilter !== 'all' ||
    categoryFilter !== 'all' ||
    payerFilter !== 'all' ||
    Boolean(dateFilter);

  const resetFilters = () => {
    setGroupFilter('all');
    setCategoryFilter('all');
    setPayerFilter('all');
    setDateFilter('');
  };

  const handleOpenAdd = () => {
    setEditingExpense(null);
    setStatusMessage('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (expense) => {
    setEditingExpense(expense);
    setStatusMessage('');
    setIsModalOpen(true);
  };

  const handleSaveExpense = async (payload) => {
    if (editingExpense) {
      await updateExpense(editingExpense.id, payload);
      setStatusMessage('Expense updated.');
    } else {
      await createExpense(payload);
      setStatusMessage('Expense added.');
    }
    await loadExpenses();
  };

  const handleDeleteExpense = async (expense) => {
    const confirmed = window.confirm(
      `Delete "${expense.description}" (${formatPaise(expense.amount)})?`
    );
    if (!confirmed) return;

    setDeletingId(expense.id);
    setError('');
    setStatusMessage('');
    try {
      await deleteExpense(expense.id);
      setExpenses((prev) => prev.filter((item) => item.id !== expense.id));
      setStatusMessage('Expense deleted.');
    } catch (err) {
      setError(err.message || 'Could not delete expense.');
    } finally {
      setDeletingId(null);
    }
  };

  const editingGroup = useMemo(() => {
    if (!editingExpense) return null;
    const gId =
      typeof editingExpense.groupId === 'object'
        ? editingExpense.groupId?.id
        : editingExpense.groupId;
    return groups.find((g) => g.id === gId) || null;
  }, [editingExpense, groups]);

  return (
    <DashboardLayout>
      <header className="dash-page-header expenses-header">
        <div>
          <h1 className="dash-page-header__title">Expenses</h1>
          <p className="dash-page-header__sub">
            Track shared bills, split equally, and filter across all your groups.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
          <Link
            to="/assistant"
            className="btn btn--secondary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              textDecoration: 'none',
            }}
          >
            <Sparkles size={16} aria-hidden="true" />
            Smart Assistant
          </Link>
          <Button
            variant="primary"
            leftIcon={<Plus size={18} aria-hidden="true" />}
            onClick={handleOpenAdd}
            disabled={isLoadingGroups || groups.length === 0}
          >
            Add expense
          </Button>
        </div>
      </header>

      {error && <FormAlert type="error" message={error} />}
      {statusMessage && <FormAlert type="success" message={statusMessage} />}

      {/* Summary Strip */}
      <section className="expenses-summary-strip" aria-label="Expense summary">
        <div className="expense-stat expense-stat--mint">
          <p className="expense-stat__label">Total Shown</p>
          <p className="expense-stat__value">{formatPaise(totalPaise)}</p>
        </div>
        <div className="expense-stat expense-stat--blue">
          <p className="expense-stat__label">Paid by You</p>
          <p className="expense-stat__value">{formatPaise(paidByYouPaise)}</p>
        </div>
        <div className="expense-stat expense-stat--yellow">
          <p className="expense-stat__label">Receipts</p>
          <p className="expense-stat__value">{expenses.length}</p>
        </div>
      </section>

      {/* Filters */}
      <section className="dash-panel" aria-label="Filter expenses">
        <div className="expense-filters">
          <div className="expense-filter-field">
            <label htmlFor="filter-group">Group</label>
            <select
              id="filter-group"
              className="expense-select"
              value={groupFilter}
              onChange={(event) => {
                setGroupFilter(event.target.value);
                setPayerFilter('all');
              }}
            >
              <option value="all">All groups</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </select>
          </div>

          <div className="expense-filter-field">
            <label htmlFor="filter-category">Category</label>
            <select
              id="filter-category"
              className="expense-select"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="all">All categories</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.emoji} {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div className="expense-filter-field">
            <label htmlFor="filter-payer">Payer</label>
            <select
              id="filter-payer"
              className="expense-select"
              value={payerFilter}
              onChange={(event) => setPayerFilter(event.target.value)}
            >
              <option value="all">Everyone</option>
              {availablePayers.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                  {member.id === user?.id ? ' (You)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="expense-filter-field">
            <label htmlFor="filter-date">Date</label>
            <input
              id="filter-date"
              type="date"
              className="expense-date-input"
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value)}
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              className="expense-filters__clear"
              onClick={resetFilters}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </section>

      {/* Expense List */}
      <section className="dash-panel" aria-labelledby="expenses-list-heading">
        <div className="dash-section__head">
          <h2 id="expenses-list-heading" className="dash-section__title">
            {hasActiveFilters ? 'Filtered expenses' : 'Recent expenses'}
          </h2>
        </div>

        {isLoadingGroups || isLoadingExpenses ? (
          <LoadingSkeleton rows={3} />
        ) : groups.length === 0 ? (
          <EmptyState
            blob="blue"
            title="Create a group first"
            description="Expenses belong to a group so Splitly knows who to split with."
            action={
              <Link to="/groups" className="btn btn--primary">
                Go to groups
              </Link>
            }
          />
        ) : expenses.length === 0 ? (
          <EmptyState
            blob="yellow"
            title={hasActiveFilters ? 'No matching expenses' : 'No expenses recorded yet'}
            description={
              hasActiveFilters
                ? 'Try clearing or adjusting your filters to see more expenses.'
                : 'Add your first shared bill and Splitly will split it equally right away.'
            }
            action={
              hasActiveFilters ? (
                <Button variant="outline" onClick={resetFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button
                  variant="primary"
                  leftIcon={<Plus size={17} aria-hidden="true" />}
                  onClick={handleOpenAdd}
                >
                  Add your first expense
                </Button>
              )
            }
          />
        ) : (
          <div className="expense-list">
            {expenses.map((expense) => (
              <ExpenseCard
                key={expense.id}
                expense={expense}
                currentUserId={user?.id}
                showGroupBadge={groupFilter === 'all'}
                onEdit={handleOpenEdit}
                onDelete={handleDeleteExpense}
                isDeleting={deletingId === expense.id}
              />
            ))}
          </div>
        )}
      </section>

      <AddExpenseModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingExpense(null);
        }}
        onSubmit={handleSaveExpense}
        groups={groups}
        lockedGroup={editingGroup}
        initialExpense={editingExpense}
      />
    </DashboardLayout>
  );
}

export default ExpensesPage;
