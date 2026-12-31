import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import FormAlert from '../components/FormAlert.jsx';
import LoadingSkeleton from '../components/dashboard/LoadingSkeleton.jsx';
import MiniBlob from '../components/dashboard/MiniBlob.jsx';
import {
  EXPENSE_CATEGORIES,
  getCategoryMeta,
} from '../components/expenses/expenseConstants.js';
import { useAuth } from '../hooks/useAuth.js';
import { updateProfile } from '../services/authService.js';
import {
  deleteBudget,
  fetchBudgetSummary,
  saveBudget,
} from '../services/analyticsService.js';
import { formatDate, formatPaise, getInitials, paiseToRupeesInput } from '../utils/formatters.js';

const parsePositiveBudgetPaise = (raw) => {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { paise: null, error: 'Please enter a budget amount in ₹.' };
  }
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return {
      paise: null,
      error: 'Enter a valid positive number (up to 2 decimal places).',
    };
  }
  const numeric = Number(trimmed);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return { paise: null, error: 'Budget must be greater than ₹0.' };
  }
  const paise = Math.round(numeric * 100);
  if (!Number.isInteger(paise) || paise <= 0) {
    return { paise: null, error: 'Budget must be greater than ₹0.' };
  }
  return { paise, error: '' };
};

const getStatusLabel = (status) => {
  if (status === 'over') return 'Over budget';
  if (status === 'warning') return 'Near limit';
  return 'On track';
};

function ProfilePage() {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();

  // Profile form
  const [name, setName] = useState(user?.name || '');
  const [upiId, setUpiId] = useState(user?.upiId || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState({ type: '', message: '' });

  // Budget summary & forms
  const [budgetSummary, setBudgetSummary] = useState(null);
  const [loadingBudget, setLoadingBudget] = useState(true);
  const [overallInput, setOverallInput] = useState('');
  const [overallError, setOverallError] = useState('');
  const [savingOverall, setSavingOverall] = useState(false);
  const [budgetFeedback, setBudgetFeedback] = useState({ type: '', message: '' });

  const [categoryInputs, setCategoryInputs] = useState({});
  const [categoryErrors, setCategoryErrors] = useState({});
  const [savingCategory, setSavingCategory] = useState(null);
  const [deletingBudgetId, setDeletingBudgetId] = useState(null);

  useEffect(() => {
    setName(user?.name || '');
    setUpiId(user?.upiId || '');
  }, [user?.name, user?.upiId]);

  const loadBudgetSummary = useCallback(async () => {
    setLoadingBudget(true);
    try {
      const res = await fetchBudgetSummary();
      const data = res?.data || null;
      setBudgetSummary(data);

      setOverallInput(
        data?.overall?.monthlyLimit ? paiseToRupeesInput(data.overall.monthlyLimit) : ''
      );

      const nextInputs = {};
      (data?.categories || []).forEach((item) => {
        nextInputs[item.category] = paiseToRupeesInput(item.monthlyLimit);
      });
      setCategoryInputs(nextInputs);
    } catch (err) {
      setBudgetFeedback({
        type: 'error',
        message: err.message || 'Could not load your monthly budget.',
      });
    } finally {
      setLoadingBudget(false);
    }
  }, []);

  useEffect(() => {
    loadBudgetSummary();
  }, [loadBudgetSummary]);

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    const trimmedName = name.trim();
    setProfileFeedback({ type: '', message: '' });

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setProfileFeedback({
        type: 'error',
        message: 'Name must be between 2 and 80 characters.',
      });
      return;
    }

    setProfileSaving(true);
    try {
      await updateProfile({ name: trimmedName, upiId: upiId.trim() });
      await refreshUser();
      setProfileFeedback({ type: 'success', message: 'Profile saved.' });
    } catch (err) {
      setProfileFeedback({
        type: 'error',
        message: err.message || 'Could not update your profile.',
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSaveOverallBudget = async (event) => {
    event.preventDefault();
    setBudgetFeedback({ type: '', message: '' });

    const { paise, error } = parsePositiveBudgetPaise(overallInput);
    setOverallError(error);
    if (error) return;

    setSavingOverall(true);
    try {
      await saveBudget({ category: 'overall', monthlyLimit: paise });
      setBudgetFeedback({ type: 'success', message: 'Monthly budget saved.' });
      await loadBudgetSummary();
    } catch (err) {
      setBudgetFeedback({
        type: 'error',
        message: err.message || 'Could not save monthly budget.',
      });
    } finally {
      setSavingOverall(false);
    }
  };

  const handleSaveCategoryLimit = async (categoryId) => {
    setBudgetFeedback({ type: '', message: '' });
    const rawValue = categoryInputs[categoryId] ?? '';
    const { paise, error } = parsePositiveBudgetPaise(rawValue);

    setCategoryErrors((prev) => ({ ...prev, [categoryId]: error }));
    if (error) return;

    setSavingCategory(categoryId);
    try {
      await saveBudget({ category: categoryId, monthlyLimit: paise });
      setBudgetFeedback({
        type: 'success',
        message: `${getCategoryMeta(categoryId).label} limit saved.`,
      });
      await loadBudgetSummary();
    } catch (err) {
      setBudgetFeedback({
        type: 'error',
        message: err.message || 'Could not save category limit.',
      });
    } finally {
      setSavingCategory(null);
    }
  };

  const handleDeleteBudget = async (budgetId, label) => {
    if (!budgetId) return;
    setDeletingBudgetId(budgetId);
    setBudgetFeedback({ type: '', message: '' });
    try {
      await deleteBudget(budgetId);
      setBudgetFeedback({ type: 'success', message: `${label} removed.` });
      await loadBudgetSummary();
    } catch (err) {
      setBudgetFeedback({
        type: 'error',
        message: err.message || 'Could not remove budget.',
      });
    } finally {
      setDeletingBudgetId(null);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const overall = budgetSummary?.overall || null;
  const configuredCategoriesMap = new Map(
    (budgetSummary?.categories || []).map((c) => [c.category, c])
  );

  return (
    <DashboardLayout>
      {/* 1. Pastel Hero Banner matching Dashboard */}
      <header className="ov-hero prof-hero">
        <div className="ov-hero__content">
          <h1 className="ov-hero__title">Profile</h1>
          <p className="ov-hero__subtitle">Your details, UPI ID and budget.</p>
        </div>

        <div className="ov-hero__art" aria-hidden="true">
          <span className="exp-hero__blob exp-hero__blob--mint">
            <MiniBlob variant="mint" size={56} />
          </span>
          <span className="exp-hero__blob exp-hero__blob--yellow">
            <MiniBlob variant="yellow" size={104} />
          </span>
        </div>
      </header>

      {/* 2. Two-column Profile & Budget layout */}
      <div className="prof-grid">
        {/* Left: About you */}
        <section className="ov-card prof-card" aria-labelledby="profile-account-heading">
          <div className="ov-card__head">
            <h2 id="profile-account-heading" className="ov-card__title">
              About you
            </h2>
          </div>

          <div className="prof-identity">
            <p className="prof-identity__name">{user?.name || '—'}</p>
            <p className="prof-identity__meta">
              {user?.email || '—'} · since {formatDate(user?.createdAt)}
            </p>
          </div>

          {profileFeedback.message && (
            <FormAlert type={profileFeedback.type || 'info'} message={profileFeedback.message} />
          )}

          <form className="prof-form" onSubmit={handleSaveProfile} noValidate>
            <div className="prof-field">
              <label htmlFor="profile-name">Name</label>
              <input
                id="profile-name"
                name="name"
                type="text"
                className="prof-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={profileSaving}
                required
              />
            </div>

            <div className="prof-field">
              <label htmlFor="profile-upi">UPI ID</label>
              <input
                id="profile-upi"
                name="upiId"
                type="text"
                className="prof-input"
                placeholder="e.g. yourname@okaxis"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                disabled={profileSaving}
              />
            </div>

            <div className="prof-form__actions">
              <button
                type="submit"
                className="ov-btn ov-btn--primary ov-btn--pill ov-btn--full"
                disabled={profileSaving}
              >
                {profileSaving ? 'Saving…' : 'Save profile'}
              </button>
              <button
                type="button"
                className="ov-btn ov-btn--outline-dark ov-btn--pill ov-btn--full"
                onClick={handleLogout}
              >
                Log out
              </button>
            </div>
          </form>
        </section>

        {/* Right: Monthly budget */}
        <section className="ov-card prof-card" aria-labelledby="profile-budget-heading">
          <div className="ov-card__head">
            <h2 id="profile-budget-heading" className="ov-card__title">
              Monthly budget
            </h2>
          </div>

          {budgetFeedback.message && (
            <FormAlert type={budgetFeedback.type || 'info'} message={budgetFeedback.message} />
          )}

          {loadingBudget ? (
            <LoadingSkeleton rows={2} />
          ) : (
            <>
              {overall && (
                <div className={`prof-budget-banner prof-budget-banner--${overall.status}`}>
                  <div className="ov-budget-usage__top">
                    <span className="prof-budget-banner__label">
                      Spent {formatPaise(overall.spent)} of {formatPaise(overall.monthlyLimit)}
                    </span>
                    <span className={`prof-budget-banner__status`}>
                      {getStatusLabel(overall.status)} · {overall.percentageUsed.toFixed(0)}%
                    </span>
                  </div>
                  <div
                    className="ov-budget-track"
                    role="progressbar"
                    aria-valuenow={Math.round(overall.percentageUsed)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className={`ov-budget-fill ov-budget-fill--${overall.status}`}
                      style={{ width: `${Math.min(100, Math.max(0, overall.percentageUsed))}%` }}
                    />
                  </div>
                  <p className="prof-budget-banner__meta">
                    {overall.remaining >= 0
                      ? `${formatPaise(overall.remaining)} left this month`
                      : `Over budget by ${formatPaise(Math.abs(overall.remaining))}`}
                  </p>
                </div>
              )}

              <form className="prof-budget-form" onSubmit={handleSaveOverallBudget} noValidate>
                <div className="prof-field prof-budget-form__input">
                  <label htmlFor="monthly-budget-input">Overall monthly limit (₹)</label>
                  <input
                    id="monthly-budget-input"
                    name="monthlyBudget"
                    type="number"
                    min="1"
                    step="0.01"
                    className="prof-input"
                    placeholder="e.g. 15000"
                    value={overallInput}
                    onChange={(e) => {
                      setOverallInput(e.target.value);
                      if (overallError) setOverallError('');
                    }}
                    disabled={savingOverall}
                  />
                  {overallError && <p className="ov-assistant-error">{overallError}</p>}
                </div>
                <div className="prof-budget-form__btns">
                  <button
                    type="submit"
                    className="ov-btn ov-btn--primary ov-btn--pill"
                    disabled={savingOverall}
                  >
                    {savingOverall ? 'Saving…' : overall ? 'Update budget' : 'Set budget'}
                  </button>
                  {overall?.id && (
                    <button
                      type="button"
                      className="ov-btn ov-btn--outline-dark ov-btn--pill"
                      disabled={deletingBudgetId === overall.id}
                      onClick={() => handleDeleteBudget(overall.id, 'Monthly budget')}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </form>

              {/* Optional Category Limits — keep all categories */}
              <div className="prof-cat-limits">
                <h3 className="prof-cat-limits__title">Category limits (optional)</h3>
                <div className="prof-cat-limits__list">
                  {EXPENSE_CATEGORIES.map((cat) => {
                    const usage = configuredCategoriesMap.get(cat.id) || null;
                    const errorMsg = categoryErrors[cat.id] || '';
                    return (
                      <div key={cat.id} className="prof-cat-row">
                        <div className="prof-cat-row__top">
                          <span className="prof-cat-row__name">
                            {cat.emoji} {cat.label}
                          </span>
                          <div className="prof-cat-row__controls">
                            <input
                              type="number"
                              min="1"
                              step="0.01"
                              className="prof-input prof-cat-input"
                              placeholder="No limit (₹)"
                              aria-label={`Monthly limit for ${cat.label}`}
                              value={categoryInputs[cat.id] ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCategoryInputs((prev) => ({ ...prev, [cat.id]: val }));
                                if (categoryErrors[cat.id]) {
                                  setCategoryErrors((prev) => ({ ...prev, [cat.id]: '' }));
                                }
                              }}
                              disabled={savingCategory === cat.id}
                            />
                            <button
                              type="button"
                              className="ov-btn ov-btn--primary ov-btn--pill prof-cat-save-btn"
                              disabled={savingCategory === cat.id}
                              onClick={() => handleSaveCategoryLimit(cat.id)}
                            >
                              {savingCategory === cat.id ? 'Saving…' : 'Save'}
                            </button>
                            {usage?.id && (
                              <button
                                type="button"
                                className="exp-row__icon-btn exp-row__icon-btn--danger"
                                disabled={deletingBudgetId === usage.id}
                                onClick={() => handleDeleteBudget(usage.id, `${cat.label} limit`)}
                                aria-label={`Remove ${cat.label} limit`}
                                title={`Remove ${cat.label} limit`}
                              >
                                <X size={15} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>

                        {errorMsg && <p className="ov-assistant-error">{errorMsg}</p>}

                        {usage && (
                          <div className="prof-cat-usage">
                            <div className="ov-cat-limit-usage__meta">
                              <span>
                                {formatPaise(usage.spent)} of {formatPaise(usage.monthlyLimit)}
                              </span>
                              <span>{usage.percentageUsed.toFixed(0)}%</span>
                            </div>
                            <div className="ov-budget-track">
                              <div
                                className={`ov-budget-fill ov-budget-fill--${usage.status}`}
                                style={{
                                  width: `${Math.min(100, Math.max(0, usage.percentageUsed))}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}

export default ProfilePage;
