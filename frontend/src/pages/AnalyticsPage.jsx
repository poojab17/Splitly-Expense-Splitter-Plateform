import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Calendar,
  Flame,
  ReceiptText,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import EmptyState from '../components/dashboard/EmptyState.jsx';
import { fetchAnalytics } from '../services/analyticsService.js';
import {
  formatDate,
  formatPaise,
  getInitials,
  toDateInputValue,
} from '../utils/formatters.js';
import { getCategoryMeta, getSplitLabel } from '../components/expenses/expenseConstants.js';
import {
  CategoryDonutChart,
  ContributionBarChart,
  GroupComparisonChart,
  MonthlyTrendsChart,
} from '../components/analytics/AnalyticsCharts.jsx';
import {
  RANK_BADGE_COLORS,
  getCategoryChartColor,
  getMemberAvatarBg,
} from '../components/analytics/analyticsColors.js';
import '../styles/analytics.css';

const DATE_PRESETS = [
  { id: 'all', label: 'All time' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 3 months' },
  { id: 'year', label: 'This year' },
];

const computePresetDates = (presetId) => {
  const today = new Date();
  if (presetId === 'all') {
    return { fromDate: '', toDate: '' };
  }
  if (presetId === '30d') {
    const start = new Date(today);
    start.setDate(start.getDate() - 29);
    return { fromDate: toDateInputValue(start), toDate: toDateInputValue(today) };
  }
  if (presetId === '90d') {
    const start = new Date(today);
    start.setDate(start.getDate() - 89);
    return { fromDate: toDateInputValue(start), toDate: toDateInputValue(today) };
  }
  if (presetId === 'year') {
    const start = new Date(today.getFullYear(), 0, 1);
    return { fromDate: toDateInputValue(start), toDate: toDateInputValue(today) };
  }
  return { fromDate: '', toDate: '' };
};

function AnalyticsSkeleton() {
  return (
    <div className="analytics-page" aria-busy="true" aria-label="Loading analytics">
      <div className="analytics-skeleton-grid">
        <div className="analytics-skeleton-box analytics-skeleton-box--kpi" />
        <div className="analytics-skeleton-box analytics-skeleton-box--kpi" />
        <div className="analytics-skeleton-box analytics-skeleton-box--kpi" />
        <div className="analytics-skeleton-box analytics-skeleton-box--kpi" />
      </div>
      <div className="analytics-grid">
        <div className="analytics-card analytics-card--wide analytics-skeleton-box analytics-skeleton-box--chart" />
        <div className="analytics-card analytics-card--side analytics-skeleton-box analytics-skeleton-box--chart" />
      </div>
    </div>
  );
}

function AnalyticsPage() {
  const [groupId, setGroupId] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [activePreset, setActivePreset] = useState('all');

  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      try {
        const res = await fetchAnalytics({
          groupId,
          fromDate,
          toDate,
        });
        setAnalytics(res?.data || null);
      } catch (err) {
        setError(err.message || 'Could not load analytics data. Please try again.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [groupId, fromDate, toDate]
  );

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handlePresetClick = (presetId) => {
    const { fromDate: nextFrom, toDate: nextTo } = computePresetDates(presetId);
    setActivePreset(presetId);
    setFromDate(nextFrom);
    setToDate(nextTo);
  };

  const handleFromChange = (event) => {
    setActivePreset('custom');
    setFromDate(event.target.value);
  };

  const handleToChange = (event) => {
    setActivePreset('custom');
    setToDate(event.target.value);
  };

  const handleClearFilters = () => {
    setGroupId('all');
    setFromDate('');
    setToDate('');
    setActivePreset('all');
  };

  const hasActiveFilters = groupId !== 'all' || Boolean(fromDate) || Boolean(toDate);

  const groups = analytics?.groups || [];
  const summary = analytics?.summary || {
    totalSpending: 0,
    expenseCount: 0,
    averageExpense: 0,
    largestExpense: 0,
    groupCount: 0,
    topCategory: null,
    highestSpendingMonth: null,
  };
  const monthlyTrends = analytics?.monthlyTrends || [];
  const categoryBreakdown = analytics?.categoryBreakdown || [];
  const highestCategories = analytics?.highestCategories || [];
  const individualContributions = analytics?.individualContributions || [];
  const groupComparison = analytics?.groupComparison || [];
  const expenseHistory = analytics?.expenseHistory || [];
  const historyMeta = analytics?.historyMeta || { total: 0, limit: 25 };

  const topCategoryMeta = summary.topCategory
    ? getCategoryMeta(summary.topCategory.category)
    : null;

  const selectedGroupName = useMemo(() => {
    if (groupId === 'all') return 'All my groups';
    return groups.find((g) => g.id === groupId)?.name || 'Selected group';
  }, [groupId, groups]);

  const hasNoGroups = !loading && !error && groups.length === 0;
  const hasNoExpenses =
    !loading && !error && groups.length > 0 && summary.expenseCount === 0;

  return (
    <DashboardLayout>
      <div className="analytics-page">
        {/* Hero Header */}
        <header className="analytics-hero">
          <div className="analytics-hero__content">
            <span className="analytics-hero__eyebrow">
              <BarChart3 size={14} /> Spending Insights
            </span>
            <h1 className="analytics-hero__title">Analytics &amp; Reporting</h1>
            <p className="analytics-hero__sub">
              Real-time MongoDB spending breakdowns across {selectedGroupName.toLowerCase()}.
            </p>
          </div>
          <div className="analytics-hero__actions">
            <Link
              to="/insights"
              className="analytics-refresh-btn"
              style={{ textDecoration: 'none', background: '#fff9e6', borderColor: '#f6dc8e' }}
            >
              <Sparkles size={15} />
              AI Insights
            </Link>
            <button
              type="button"
              className="analytics-refresh-btn"
              onClick={() => loadAnalytics({ silent: true })}
              disabled={loading || refreshing}
            >
              <RefreshCw size={15} className={refreshing ? 'analytics-spin' : ''} />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </header>

        {/* Filters */}
        <section className="analytics-filters" aria-label="Analytics filters">
          <div className="analytics-filters__row">
            <label className="analytics-field">
              <span className="analytics-field__label">
                <Users size={14} /> Group
              </span>
              <select
                className="analytics-select"
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                disabled={loading && groups.length === 0}
              >
                <option value="all">All my groups ({groups.length})</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="analytics-field">
              <span className="analytics-field__label">
                <Calendar size={14} /> From date
              </span>
              <input
                type="date"
                className="analytics-date-input"
                value={fromDate}
                max={toDate || undefined}
                onChange={handleFromChange}
              />
            </label>

            <label className="analytics-field">
              <span className="analytics-field__label">
                <Calendar size={14} /> To date
              </span>
              <input
                type="date"
                className="analytics-date-input"
                value={toDate}
                min={fromDate || undefined}
                onChange={handleToChange}
              />
            </label>
          </div>

          <div className="analytics-presets">
            <div className="analytics-presets__group">
              {DATE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`analytics-chip ${
                    activePreset === preset.id ? 'analytics-chip--active' : ''
                  }`}
                  onClick={() => handlePresetClick(preset.id)}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {hasActiveFilters ? (
              <button
                type="button"
                className="analytics-clear-btn"
                onClick={handleClearFilters}
              >
                <X size={14} /> Clear filters
              </button>
            ) : null}
          </div>
        </section>

        {/* Loading State */}
        {loading ? <AnalyticsSkeleton /> : null}

        {/* Error State */}
        {!loading && error ? (
          <section className="analytics-error-card" role="alert">
            <h2 className="analytics-error-card__title">Couldn&apos;t load analytics</h2>
            <p className="analytics-error-card__text">{error}</p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => loadAnalytics()}
            >
              Try again
            </button>
          </section>
        ) : null}

        {/* Empty State: No groups at all */}
        {hasNoGroups ? (
          <section className="dash-panel">
            <EmptyState
              blob="blue"
              title="Join or create a group first"
              description="Once you belong to a group and log shared expenses, Splitly will turn them into pastel spending charts here."
              action={
                <Link to="/groups" className="btn btn--primary">
                  Go to Groups
                </Link>
              }
            />
          </section>
        ) : null}

        {/* Empty State: Groups exist, but no matching expenses */}
        {hasNoExpenses ? (
          <>
            <section className="dash-panel">
              <EmptyState
                blob="pink"
                title={
                  hasActiveFilters
                    ? 'No expenses match these filters'
                    : 'Nothing to chart yet'
                }
                description={
                  hasActiveFilters
                    ? 'Try widening your date range or selecting a different group to view spending insights.'
                    : 'Add your first shared expense and your spending trends, category charts, and contribution breakdowns will appear automatically.'
                }
                action={
                  hasActiveFilters ? (
                    <button
                      type="button"
                      className="btn btn--secondary"
                      onClick={handleClearFilters}
                    >
                      Reset filters
                    </button>
                  ) : (
                    <Link to="/expenses" className="btn btn--primary">
                      Add an Expense
                    </Link>
                  )
                }
              />
            </section>

            {/* Still show Group Comparison when comparing across groups */}
            {groupComparison.length > 0 ? (
              <section className="analytics-card">
                <div className="analytics-card__head">
                  <div>
                    <h2 className="analytics-card__title">Group-wise Spending</h2>
                    <p className="analytics-card__sub">
                      Spending across all groups you belong to in this date range.
                    </p>
                  </div>
                  <span className="analytics-card__pill">
                    {groupComparison.length}{' '}
                    {groupComparison.length === 1 ? 'group' : 'groups'}
                  </span>
                </div>
                <GroupComparisonChart data={groupComparison} />
              </section>
            ) : null}
          </>
        ) : null}

        {/* Main Analytics Dashboard */}
        {!loading && !error && !hasNoGroups && !hasNoExpenses ? (
          <>
            {/* KPI Summary Row */}
            <section className="analytics-kpis" aria-label="Key spending metrics">
              <article className="analytics-kpi analytics-kpi--blue">
                <div className="analytics-kpi__top">
                  <span className="analytics-kpi__label">Total Group Spending</span>
                  <span className="analytics-kpi__icon">
                    <Wallet size={17} />
                  </span>
                </div>
                <p className="analytics-kpi__value">
                  {formatPaise(summary.totalSpending)}
                </p>
                <p className="analytics-kpi__meta">
                  {summary.expenseCount}{' '}
                  {summary.expenseCount === 1 ? 'expense' : 'expenses'} across{' '}
                  {summary.groupCount}{' '}
                  {summary.groupCount === 1 ? 'group' : 'groups'}
                </p>
              </article>

              <article className="analytics-kpi analytics-kpi--mint">
                <div className="analytics-kpi__top">
                  <span className="analytics-kpi__label">Average Expense</span>
                  <span className="analytics-kpi__icon">
                    <ReceiptText size={17} />
                  </span>
                </div>
                <p className="analytics-kpi__value">
                  {formatPaise(summary.averageExpense)}
                </p>
                <p className="analytics-kpi__meta">
                  Largest: {formatPaise(summary.largestExpense)}
                </p>
              </article>

              <article className="analytics-kpi analytics-kpi--peach">
                <div className="analytics-kpi__top">
                  <span className="analytics-kpi__label">Top Category</span>
                  <span className="analytics-kpi__icon">
                    {topCategoryMeta ? (
                      <span aria-hidden="true">{topCategoryMeta.emoji}</span>
                    ) : (
                      <Flame size={17} />
                    )}
                  </span>
                </div>
                <p className="analytics-kpi__value">
                  {topCategoryMeta ? topCategoryMeta.label : '—'}
                </p>
                <p className="analytics-kpi__meta">
                  {summary.topCategory
                    ? `${formatPaise(summary.topCategory.totalSpending)} (${summary.topCategory.percentage.toFixed(1)}%)`
                    : 'No expenses yet'}
                </p>
              </article>

              <article className="analytics-kpi analytics-kpi--pink">
                <div className="analytics-kpi__top">
                  <span className="analytics-kpi__label">Peak Month</span>
                  <span className="analytics-kpi__icon">
                    <TrendingUp size={17} />
                  </span>
                </div>
                <p className="analytics-kpi__value">
                  {summary.highestSpendingMonth
                    ? summary.highestSpendingMonth.label
                    : '—'}
                </p>
                <p className="analytics-kpi__meta">
                  {summary.highestSpendingMonth
                    ? formatPaise(summary.highestSpendingMonth.totalSpending)
                    : 'No trend data'}
                </p>
              </article>
            </section>

            {/* Row 1: Monthly Trends + Category-wise Donut */}
            <div className="analytics-grid">
              <section className="analytics-card analytics-card--wide">
                <div className="analytics-card__head">
                  <div>
                    <h2 className="analytics-card__title">Monthly Spending Trends</h2>
                    <p className="analytics-card__sub">
                      Total shared expenses grouped by month.
                    </p>
                  </div>
                  <span className="analytics-card__pill">
                    {monthlyTrends.length}{' '}
                    {monthlyTrends.length === 1 ? 'month' : 'months'}
                  </span>
                </div>
                <MonthlyTrendsChart data={monthlyTrends} />
              </section>

              <section className="analytics-card analytics-card--side">
                <div className="analytics-card__head">
                  <div>
                    <h2 className="analytics-card__title">Category-wise Spending</h2>
                    <p className="analytics-card__sub">
                      Share of spending by category.
                    </p>
                  </div>
                  <span className="analytics-card__pill">
                    {categoryBreakdown.length}{' '}
                    {categoryBreakdown.length === 1 ? 'category' : 'categories'}
                  </span>
                </div>
                <CategoryDonutChart
                  data={categoryBreakdown}
                  totalSpending={summary.totalSpending}
                />
              </section>
            </div>

            {/* Row 2: Individual Contributions + Group Comparison */}
            <div className="analytics-grid">
              <section className="analytics-card analytics-card--half">
                <div className="analytics-card__head">
                  <div>
                    <h2 className="analytics-card__title">Individual Contributions</h2>
                    <p className="analytics-card__sub">
                      Total paid vs. assigned share for each member.
                    </p>
                  </div>
                  <span className="analytics-card__pill">
                    {individualContributions.length}{' '}
                    {individualContributions.length === 1 ? 'member' : 'members'}
                  </span>
                </div>

                <ContributionBarChart data={individualContributions} />

                <div className="analytics-members">
                  {individualContributions.map((member, idx) => {
                    const netClass =
                      member.netBalance > 0
                        ? 'analytics-net-pill--pos'
                        : member.netBalance < 0
                          ? 'analytics-net-pill--neg'
                          : 'analytics-net-pill--even';
                    const netLabel =
                      member.netBalance > 0
                        ? `+${formatPaise(member.netBalance)}`
                        : member.netBalance < 0
                          ? formatPaise(member.netBalance)
                          : 'Settled';

                    return (
                      <div key={member.userId} className="analytics-member-row">
                        <div className="analytics-member-row__left">
                          <span
                            className="analytics-member-avatar"
                            style={{ background: getMemberAvatarBg(idx) }}
                          >
                            {getInitials(member.name)}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div className="analytics-member-row__name">
                              {member.name}
                              {member.isCurrentUser ? ' (You)' : ''}
                            </div>
                            <div className="analytics-member-row__sub">
                              Share: {formatPaise(member.totalShare)} ·{' '}
                              {member.expenseCount}{' '}
                              {member.expenseCount === 1 ? 'expense paid' : 'expenses paid'}
                            </div>
                          </div>
                        </div>
                        <div className="analytics-member-row__right">
                          <div className="analytics-member-row__paid">
                            {formatPaise(member.totalPaid)}
                          </div>
                          <span className={`analytics-net-pill ${netClass}`}>
                            {netLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="analytics-card analytics-card--half">
                <div className="analytics-card__head">
                  <div>
                    <h2 className="analytics-card__title">Group-wise Comparison</h2>
                    <p className="analytics-card__sub">
                      Compare spending across all groups you belong to.
                    </p>
                  </div>
                  <span className="analytics-card__pill">
                    {groupComparison.length}{' '}
                    {groupComparison.length === 1 ? 'group' : 'groups'}
                  </span>
                </div>

                <GroupComparisonChart data={groupComparison} />

                <div className="analytics-group-list">
                  {groupComparison.map((group) => (
                    <div
                      key={group.groupId}
                      className={`analytics-group-row ${
                        groupId !== 'all' && group.isSelected
                          ? 'analytics-group-row--selected'
                          : ''
                      }`}
                    >
                      <div className="analytics-group-row__left">
                        <span
                          className="analytics-group-swatch"
                          style={{ background: group.color }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div className="analytics-group-row__name">{group.name}</div>
                          <div className="analytics-group-row__meta">
                            {group.memberCount}{' '}
                            {group.memberCount === 1 ? 'member' : 'members'} ·{' '}
                            {group.expenseCount}{' '}
                            {group.expenseCount === 1 ? 'expense' : 'expenses'} ·{' '}
                            {group.percentage.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                      <span className="analytics-group-row__amount">
                        {formatPaise(group.totalSpending)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Row 3: Highest Spending Categories + Expense History */}
            <div className="analytics-grid">
              <section className="analytics-card analytics-card--side">
                <div className="analytics-card__head">
                  <div>
                    <h2 className="analytics-card__title">Highest Spending Categories</h2>
                    <p className="analytics-card__sub">
                      Top categories ranked by total spending.
                    </p>
                  </div>
                  <span className="analytics-card__pill">Top {highestCategories.length}</span>
                </div>

                <div className="analytics-rank-list">
                  {highestCategories.map((item, idx) => {
                    const meta = getCategoryMeta(item.category);
                    const barColor = getCategoryChartColor(item.category);
                    const badgeBg =
                      RANK_BADGE_COLORS[idx % RANK_BADGE_COLORS.length];

                    return (
                      <div key={item.category} className="analytics-rank-item">
                        <div className="analytics-rank-item__top">
                          <div className="analytics-rank-item__info">
                            <span
                              className="analytics-rank-badge"
                              style={{ background: badgeBg }}
                            >
                              #{item.rank}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div className="analytics-rank-item__name">
                                {meta.emoji} {meta.label}
                              </div>
                              <div className="analytics-rank-item__count">
                                {item.expenseCount}{' '}
                                {item.expenseCount === 1 ? 'expense' : 'expenses'}
                              </div>
                            </div>
                          </div>
                          <div className="analytics-rank-item__right">
                            <div className="analytics-rank-item__amount">
                              {formatPaise(item.totalSpending)}
                            </div>
                            <div className="analytics-rank-item__pct">
                              {item.percentage.toFixed(1)}%
                            </div>
                          </div>
                        </div>
                        <div className="analytics-progress">
                          <div
                            className="analytics-progress__fill"
                            style={{
                              width: `${Math.max(4, Math.min(100, item.percentage))}%`,
                              background: barColor,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="analytics-card analytics-card--wide">
                <div className="analytics-card__head">
                  <div>
                    <h2 className="analytics-card__title">Expense History</h2>
                    <p className="analytics-card__sub">
                      Showing {expenseHistory.length} of {historyMeta.total} matching{' '}
                      {historyMeta.total === 1 ? 'expense' : 'expenses'}.
                    </p>
                  </div>
                  <Link
                    to="/expenses"
                    className="analytics-card__pill"
                    style={{ textDecoration: 'none' }}
                  >
                    View all →
                  </Link>
                </div>

                <div className="analytics-table-wrap">
                  <table className="analytics-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Expense</th>
                        <th>Category</th>
                        <th>Group</th>
                        <th>Paid by</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expenseHistory.map((expense) => {
                        const meta = getCategoryMeta(expense.category);
                        const groupObj =
                          typeof expense.groupId === 'object' ? expense.groupId : null;
                        const payerObj =
                          typeof expense.paidBy === 'object' ? expense.paidBy : null;

                        return (
                          <tr key={expense.id}>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              {formatDate(expense.date)}
                            </td>
                            <td>
                              <div className="analytics-desc-cell">
                                <span className="analytics-desc-cell__main">
                                  {expense.description}
                                </span>
                                <span className="analytics-desc-cell__sub">
                                  {getSplitLabel(expense.splitType)}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span
                                className="analytics-cat-pill"
                                style={{ background: meta.color }}
                              >
                                <span aria-hidden="true">{meta.emoji}</span>
                                {meta.label}
                              </span>
                            </td>
                            <td>
                              <span
                                className="analytics-group-tag"
                                style={{ background: groupObj?.color || '#e3f0ff' }}
                              >
                                {groupObj?.name || 'Group'}
                              </span>
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              {payerObj?.name || 'Member'}
                            </td>
                            <td className="analytics-amount-cell">
                              {formatPaise(expense.amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </>
        ) : null}
      </div>
    </DashboardLayout>
  );
}

export default AnalyticsPage;
