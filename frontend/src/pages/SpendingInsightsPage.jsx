import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  Info,
  Lightbulb,
  PiggyBank,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import EmptyState from '../components/dashboard/EmptyState.jsx';
import MiniBlob from '../components/dashboard/MiniBlob.jsx';
import FormAlert from '../components/FormAlert.jsx';
import { CategoryDonutChart } from '../components/analytics/AnalyticsCharts.jsx';
import { formatCompactRupees } from '../components/analytics/analyticsColors.js';
import { getCategoryMeta } from '../components/expenses/expenseConstants.js';
import { fetchSpendingInsights, saveBudget } from '../services/analyticsService.js';
import { formatDate, formatPaise, rupeesToPaise } from '../utils/formatters.js';
import '../styles/analytics.css';
import '../styles/insights.css';

const PERIOD_OPTIONS = [
  { id: 'month', label: 'This month' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: '90d', label: '90 days' },
];

const BUDGET_STATUS_META = {
  on_track: { label: 'On track', cls: 'insights-badge--low', bar: '#8fd96c' },
  warning: { label: 'Getting close', cls: 'insights-badge--medium', bar: '#ffd86b' },
  likely_to_exceed: { label: 'Likely to exceed', cls: 'insights-badge--high', bar: '#ff9c92' },
  exceeded: { label: 'Budget exceeded', cls: 'insights-badge--high', bar: '#f26c63' },
};

function InsightsSkeleton() {
  return (
    <div className="insights-page" aria-busy="true" aria-label="Loading spending insights">
      <div className="analytics-skeleton-grid">
        <div className="analytics-skeleton-box analytics-skeleton-box--kpi" />
        <div className="analytics-skeleton-box analytics-skeleton-box--kpi" />
        <div className="analytics-skeleton-box analytics-skeleton-box--kpi" />
        <div className="analytics-skeleton-box analytics-skeleton-box--kpi" />
      </div>
      <div className="insights-grid">
        <div className="insights-card insights-card--wide analytics-skeleton-box analytics-skeleton-box--chart" />
        <div className="insights-card insights-card--side analytics-skeleton-box analytics-skeleton-box--chart" />
      </div>
    </div>
  );
}

function SpendingInsightsPage() {
  const [period, setPeriod] = useState('month');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Budget form state
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);
  const [budgetMessage, setBudgetMessage] = useState('');

  const loadInsights = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      try {
        const res = await fetchSpendingInsights(period);
        const payload = res?.data || null;
        setData(payload);
        if (payload?.budgetPrediction?.overall?.monthlyLimit) {
          setBudgetInput(String(Math.round(payload.budgetPrediction.overall.monthlyLimit / 100)));
        }
      } catch (err) {
        setError(err.message || 'Could not load spending insights. Please try again.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [period]
  );

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  const handleSaveBudget = async (event) => {
    event.preventDefault();
    const limitPaise = rupeesToPaise(budgetInput);
    if (!limitPaise) {
      setError('Please enter a valid positive monthly budget amount in ₹.');
      return;
    }

    setSavingBudget(true);
    setBudgetMessage('');
    setError('');
    try {
      await saveBudget({ category: 'overall', monthlyLimit: limitPaise });
      setShowBudgetForm(false);
      setBudgetMessage('Monthly budget updated! Recalculating your forecast.');
      await loadInsights({ silent: true });
    } catch (err) {
      setError(err.message || 'Could not save your budget.');
    } finally {
      setSavingBudget(false);
    }
  };

  const overallBudget = data?.budgetPrediction?.overall || null;
  const budgetMeta = overallBudget
    ? BUDGET_STATUS_META[overallBudget.status] || BUDGET_STATUS_META.on_track
    : null;

  const donutData = (data?.categoryBreakdown || [])
    .filter((c) => c.amount > 0)
    .map((c) => ({
      category: c.category,
      totalSpending: c.amount,
      expenseCount: c.expenseCount,
      percentage: c.percentageOfTotal,
    }));

  const hasData = Boolean(data?.dataSufficiency?.hasData);
  const pctChange = data?.percentageChange;
  const changeLabel =
    pctChange === null || pctChange === undefined
      ? data?.isNewSpending
        ? 'New spending'
        : 'No prior data'
      : `${pctChange > 0 ? '+' : ''}${pctChange.toFixed(1)}% vs prior`;

  return (
    <DashboardLayout>
      <div className="insights-page">
        {/* Hero */}
        <header className="insights-hero">
          <div className="insights-hero__content">
            <span className="insights-hero__eyebrow">
              <Sparkles size={13} /> Spending Insights AI
            </span>
            <h1 className="insights-hero__title">Your Personal Spending Coach</h1>
            <p className="insights-hero__sub">
              Friendly trend explanations, unusual expense alerts, and budget forecasts powered
              by your real Splitly share history.
            </p>
          </div>
          <div className="insights-hero__right">
            <button
              type="button"
              className="analytics-refresh-btn"
              onClick={() => loadInsights({ silent: true })}
              disabled={loading || refreshing}
            >
              <RefreshCw size={15} className={refreshing ? 'analytics-spin' : ''} />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
            <MiniBlob variant="yellow" size={56} />
          </div>
        </header>

        {/* Controls */}
        <section className="insights-controls" aria-label="Insight period selector">
          <div className="insights-period-pills">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`insights-period-pill ${
                  period === opt.id ? 'insights-period-pill--active' : ''
                }`}
                onClick={() => setPeriod(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span className="insights-metric-note">
            <Info size={14} /> Counts your assigned share, not full group bills
          </span>
        </section>

        {error ? <FormAlert type="error" message={error} /> : null}
        {budgetMessage ? <FormAlert type="success" message={budgetMessage} /> : null}

        {loading ? <InsightsSkeleton /> : null}

        {!loading && error && !data ? (
          <section className="analytics-error-card" role="alert">
            <h2 className="analytics-error-card__title">Couldn&apos;t load insights</h2>
            <p className="analytics-error-card__text">{error}</p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => loadInsights()}
            >
              Try again
            </button>
          </section>
        ) : null}

        {!loading && data && !hasData ? (
          <section className="dash-panel">
            <EmptyState
              blob="mint"
              title="More expense history needed"
              description={
                data.dataSufficiency?.message ||
                'Add shared expenses where you participate and Splitly will calculate your real spending trends and insights here.'
              }
              action={
                <Link to="/expenses" className="btn btn--primary">
                  Add an Expense
                </Link>
              }
            />
          </section>
        ) : null}

        {!loading && data && hasData ? (
          <>
            {data.dataSufficiency?.isPreliminary ? (
              <div className="insights-preliminary-banner">
                <Info size={16} />
                <span>
                  Preliminary insights — add a few more expenses for stronger trend comparisons
                  and outlier detection.
                </span>
              </div>
            ) : null}

            {/* AI Summary Banner */}
            <section className="insights-ai-banner" aria-live="polite">
              <MiniBlob variant="pink" size={44} />
              <div className="insights-ai-banner__body">
                <span className="insights-ai-banner__label">
                  <Sparkles size={13} />{' '}
                  {data.aiStatus === 'generated'
                    ? 'AI Summary'
                    : 'Analytics Summary'}
                </span>
                <p className="insights-ai-banner__text">
                  {data.aiSummary
                    ? data.aiSummary
                    : data.aiStatus === 'not_configured' || data.aiStatus === 'unavailable'
                      ? 'Your calculated spending analytics are shown below. AI commentary is temporarily unavailable right now.'
                      : `You spent ${formatPaise(data.totalSpent)} across ${data.expenseCount} shared expenses in ${data.periodLabel}.`}
                </p>
              </div>
            </section>

            {/* 1. Spending Overview KPIs */}
            <section className="insights-kpis" aria-label="Spending overview">
              <article className="insights-kpi insights-kpi--blue">
                <div className="insights-kpi__top">
                  <span className="insights-kpi__label">Your Share ({data.periodLabel})</span>
                  <span className="insights-kpi__icon">
                    <Wallet size={16} />
                  </span>
                </div>
                <p className="insights-kpi__value">{formatPaise(data.totalSpent)}</p>
                <p className="insights-kpi__meta">
                  {data.expenseCount} {data.expenseCount === 1 ? 'expense' : 'expenses'}
                </p>
              </article>

              <article className="insights-kpi insights-kpi--pink">
                <div className="insights-kpi__top">
                  <span className="insights-kpi__label">Change vs Previous</span>
                  <span className="insights-kpi__icon">
                    {pctChange !== null && pctChange < 0 ? (
                      <TrendingDown size={16} />
                    ) : (
                      <TrendingUp size={16} />
                    )}
                  </span>
                </div>
                <p className="insights-kpi__value">{changeLabel}</p>
                <p className="insights-kpi__meta">
                  Prior: {formatPaise(data.previousPeriodSpent)}
                </p>
              </article>

              <article className="insights-kpi insights-kpi--mint">
                <div className="insights-kpi__top">
                  <span className="insights-kpi__label">Average Daily Spend</span>
                  <span className="insights-kpi__icon">
                    <CalendarClock size={16} />
                  </span>
                </div>
                <p className="insights-kpi__value">
                  {formatPaise(data.averageDailySpending)}
                </p>
                <p className="insights-kpi__meta">
                  {data.highestSpendingDay
                    ? `Peak: ${formatDate(data.highestSpendingDay.date)}`
                    : 'Steady spending'}
                </p>
              </article>

              <article className="insights-kpi insights-kpi--yellow">
                <div className="insights-kpi__top">
                  <span className="insights-kpi__label">Monthly Budget Used</span>
                  <span className="insights-kpi__icon">
                    <PiggyBank size={16} />
                  </span>
                </div>
                <p className="insights-kpi__value">
                  {overallBudget ? `${overallBudget.percentageUsed.toFixed(0)}%` : 'Not set'}
                </p>
                <p className="insights-kpi__meta">
                  {overallBudget
                    ? `${formatPaise(overallBudget.spent)} of ${formatPaise(overallBudget.monthlyLimit)}`
                    : 'Set a budget below'}
                </p>
              </article>
            </section>

            {/* 2. Spending Trends (Line) + 3. Category Breakdown (Donut) */}
            <div className="insights-grid">
              <section className="insights-card insights-card--wide">
                <div className="insights-card__head">
                  <div>
                    <h2 className="insights-card__title">Spending Trends</h2>
                    <p className="insights-card__sub">
                      Daily personal share across {data.periodLabel.toLowerCase()}.
                    </p>
                  </div>
                  <span className="insights-badge insights-badge--info">
                    {data.dailyTrend?.length || 0} days
                  </span>
                </div>
                <div className="insights-chart-wrap">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={data.dailyTrend || []}
                      margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="4 4" stroke="#ebe6dd" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#767682', fontSize: 11, fontWeight: 700 }}
                        axisLine={{ stroke: '#e6e1d8' }}
                        tickLine={false}
                        minTickGap={22}
                      />
                      <YAxis
                        tickFormatter={formatCompactRupees}
                        tick={{ fill: '#767682', fontSize: 11, fontWeight: 700 }}
                        axisLine={false}
                        tickLine={false}
                        width={54}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const pt = payload[0].payload;
                          return (
                            <div className="analytics-tooltip">
                              <p className="analytics-tooltip__title">{pt.label}</p>
                              <div className="analytics-tooltip__row">
                                <span>Your Share</span>
                                <span>{formatPaise(pt.amount)}</span>
                              </div>
                              <div className="analytics-tooltip__row">
                                <span>Expenses</span>
                                <span>{pt.expenseCount}</span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="amount"
                        stroke="#5ea8f5"
                        strokeWidth={3}
                        dot={false}
                        activeDot={{ r: 6, fill: '#ff9c92', stroke: '#ffffff', strokeWidth: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="insights-card insights-card--side">
                <div className="insights-card__head">
                  <div>
                    <h2 className="insights-card__title">Category Breakdown</h2>
                    <p className="insights-card__sub">
                      How your personal share is distributed.
                    </p>
                  </div>
                </div>
                <CategoryDonutChart data={donutData} totalSpending={data.totalSpent} />
              </section>
            </div>

            {/* 4. AI Insights Cards */}
            {data.insights?.length > 0 ? (
              <section className="insights-card">
                <div className="insights-card__head">
                  <div>
                    <h2 className="insights-card__title">AI Insights</h2>
                    <p className="insights-card__sub">
                      Generated strictly from your verified backend statistics.
                    </p>
                  </div>
                  <span className="insights-badge insights-badge--info">
                    <Sparkles size={12} /> {data.insights.length} insights
                  </span>
                </div>
                <div className="insights-ai-grid">
                  {data.insights.map((item, idx) => {
                    const catMeta = getCategoryMeta(item.category);
                    const sevClass =
                      item.severity === 'high'
                        ? 'insights-badge--high'
                        : item.severity === 'medium'
                          ? 'insights-badge--medium'
                          : 'insights-badge--low';
                    return (
                      <article key={`${item.title}-${idx}`} className="insights-item-card">
                        <div className="insights-item-card__top">
                          <span className="insights-item-card__cat">
                            {catMeta.emoji} {catMeta.label}
                          </span>
                          <span className={`insights-badge ${sevClass}`}>
                            {item.severity}
                          </span>
                        </div>
                        <h3 className="insights-item-card__title">{item.title}</h3>
                        <p className="insights-item-card__desc">{item.description}</p>
                      </article>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {/* 5. Unusual Expenses + 6. Budget Forecast */}
            <div className="insights-grid">
              <section className="insights-card insights-card--half">
                <div className="insights-card__head">
                  <div>
                    <h2 className="insights-card__title">Unusual Expenses</h2>
                    <p className="insights-card__sub">
                      Expenses significantly above your category baseline.
                    </p>
                  </div>
                  <span className="insights-badge insights-badge--medium">
                    <AlertTriangle size={12} /> {data.unusualExpenses?.length || 0} flagged
                  </span>
                </div>

                {data.unusualExpenses?.length > 0 ? (
                  <div className="insights-outlier-list">
                    {data.unusualExpenses.map((item) => {
                      const catMeta = getCategoryMeta(item.category);
                      return (
                        <div key={item.expenseId} className="insights-outlier">
                          <div className="insights-outlier__top">
                            <span className="insights-outlier__name">
                              {catMeta.emoji} {item.description}
                            </span>
                            <span className="insights-outlier__amount">
                              {formatPaise(item.amount)}
                            </span>
                          </div>
                          <p className="insights-outlier__reason">{item.reason}</p>
                          <span className="insights-kpi__meta">
                            {formatDate(item.date)}
                            {item.groupName ? ` · ${item.groupName}` : ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="insights-empty-box">
                    <span>No unusual spikes detected in this period.</span>
                    <span>Your spending looks steady!</span>
                  </div>
                )}
              </section>

              <section className="insights-card insights-card--half">
                <div className="insights-card__head">
                  <div>
                    <h2 className="insights-card__title">Budget Forecast</h2>
                    <p className="insights-card__sub">
                      Projected month-end total at your current daily pace.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="analytics-chip"
                    onClick={() => setShowBudgetForm((prev) => !prev)}
                  >
                    {overallBudget ? 'Edit budget' : 'Set budget'}
                  </button>
                </div>

                {showBudgetForm ? (
                  <form className="insights-budget-form" onSubmit={handleSaveBudget}>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      className="insights-budget-input"
                      placeholder="Monthly budget in ₹ (e.g. 15000)"
                      value={budgetInput}
                      onChange={(e) => setBudgetInput(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="btn btn--primary"
                      disabled={savingBudget}
                    >
                      {savingBudget ? 'Saving…' : 'Save'}
                    </button>
                  </form>
                ) : null}

                {overallBudget ? (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className={`insights-badge ${budgetMeta.cls}`}>
                        {budgetMeta.label}
                      </span>
                      <span className="insights-kpi__meta">
                        {overallBudget.daysRemaining} days left this month
                      </span>
                    </div>

                    <div className="insights-progress">
                      <div
                        className="insights-progress__fill"
                        style={{
                          width: `${Math.min(100, overallBudget.percentageUsed)}%`,
                          background: budgetMeta.bar,
                        }}
                      />
                    </div>

                    <div className="insights-budget-stats">
                      <div className="insights-budget-stat">
                        <span className="insights-budget-stat__label">Spent</span>
                        <span className="insights-budget-stat__val">
                          {formatPaise(overallBudget.spent)}
                        </span>
                      </div>
                      <div className="insights-budget-stat">
                        <span className="insights-budget-stat__label">Limit</span>
                        <span className="insights-budget-stat__val">
                          {formatPaise(overallBudget.monthlyLimit)}
                        </span>
                      </div>
                      <div className="insights-budget-stat">
                        <span className="insights-budget-stat__label">Remaining</span>
                        <span className="insights-budget-stat__val">
                          {formatPaise(Math.max(0, overallBudget.remaining))}
                        </span>
                      </div>
                      <div className="insights-budget-stat">
                        <span className="insights-budget-stat__label">Projected</span>
                        <span className="insights-budget-stat__val">
                          {formatPaise(overallBudget.predictedMonthEnd)}
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="insights-empty-box">
                    <span>No monthly budget configured yet.</span>
                    <span>Set a limit to unlock overrun predictions!</span>
                  </div>
                )}
              </section>
            </div>

            {/* 7. Smart Suggestions */}
            {data.suggestions?.length > 0 ? (
              <section className="insights-card">
                <div className="insights-card__head">
                  <div>
                    <h2 className="insights-card__title">Smart Suggestions</h2>
                    <p className="insights-card__sub">
                      Practical saving ideas tailored to your actual spending habits.
                    </p>
                  </div>
                </div>
                <ul className="insights-suggestions">
                  {data.suggestions.map((tip, idx) => (
                    <li key={`${idx}-${tip}`} className="insights-suggestion-item">
                      <Lightbulb size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : null}
      </div>
    </DashboardLayout>
  );
}

export default SpendingInsightsPage;
