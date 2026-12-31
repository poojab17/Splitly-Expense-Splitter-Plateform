import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Save, Trash2 } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import Button from '../components/Button.jsx';
import FormInput from '../components/FormInput.jsx';
import FormAlert from '../components/FormAlert.jsx';
import LoadingSkeleton from '../components/dashboard/LoadingSkeleton.jsx';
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
      <header className="ov-header">
        <div>
          <h1 className="ov-title">Profile</h1>
          <p className="ov-subtitle">
            Manage your account details, UPI ID, and monthly budget ({budgetSummary?.monthLabel || 'IST'}).
          </p>
        </div>
        <div className="ov-header__actions">
          <Button
            variant="outline"
            leftIcon={<LogOut size={16} aria-hidden="true" />}
            onClick={handleLogout}
          >
            Log out
          </Button>
        </div>
      </header>

      {/* Account Details */}
      <section className="ov-card" aria-labelledby="profile-account-heading">
        <div className="profile-card__head">
          <span className="dash-avatar dash-avatar--lg" aria-hidden="true">
            {user?.avatar ? <img src={user.avatar} alt="" /> : getInitials(user?.name)}
          </span>
          <div style={{ minWidth: 0 }}>
            <h2 id="profile-account-heading" className="profile-card__name">
              {user?.name || '—'}
            </h2>
            <p className="profile-card__email">
              {user?.email || '—'} · Member since {formatDate(user?.createdAt)}
            </p>
          </div>
        </div>

        {profileFeedback.message && (
          <FormAlert type={profileFeedback.type || 'info'} message={profileFeedback.message} />
        )}

        <form className="ov-profile-form" onSubmit={handleSaveProfile} noValidate>
          <div className="ov-profile-grid">
            <FormInput
              id="profile-name"
              name="name"
              label="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={profileSaving}
              required
            />
            <FormInput
              id="profile-upi"
              name="upiId"
              label="UPI ID"
              placeholder="e.g. yourname@okaxis"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              disabled={profileSaving}
            />
          </div>

          <div className="ov-profile-actions">
            <Button
              type="submit"
              variant="primary"
              loading={profileSaving}
              leftIcon={<Save size={16} aria-hidden="true" />}
            >
              Save profile
            </Button>
          </div>
        </form>
      </section>

      {/* Monthly Budget */}
      <section className="ov-card" aria-labelledby="profile-budget-heading">
        <div className="ov-card__head">
          <div>
            <h2 id="profile-budget-heading" className="ov-card__title">
              Monthly budget
            </h2>
            <p className="ov-subtitle">
              Counts only your share of expenses in {budgetSummary?.monthLabel || 'the current month'} (Asia/Kolkata).
            </p>
          </div>
        </div>

        {budgetFeedback.message && (
          <FormAlert type={budgetFeedback.type || 'info'} message={budgetFeedback.message} />
        )}

        {loadingBudget ? (
          <LoadingSkeleton rows={2} />
        ) : (
          <>
            <form className="ov-budget-form" onSubmit={handleSaveOverallBudget} noValidate>
              <div className="ov-budget-input-wrap">
                <FormInput
                  id="monthly-budget-input"
                  name="monthlyBudget"
                  type="number"
                  min="1"
                  step="0.01"
                  label="Overall monthly limit (₹)"
                  placeholder="e.g. 15000"
                  value={overallInput}
                  onChange={(e) => {
                    setOverallInput(e.target.value);
                    if (overallError) setOverallError('');
                  }}
                  error={overallError}
                  disabled={savingOverall}
                />
              </div>
              <div className="ov-budget-form__btns">
                <Button type="submit" variant="primary" loading={savingOverall}>
                  {overall ? 'Update budget' : 'Set budget'}
                </Button>
                {overall?.id && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={deletingBudgetId === overall.id}
                    onClick={() => handleDeleteBudget(overall.id, 'Monthly budget')}
                    leftIcon={<Trash2 size={15} aria-hidden="true" />}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </form>

            {overall && (
              <div className={`ov-budget-usage ov-budget-usage--${overall.status}`}>
                <div className="ov-budget-usage__top">
                  <span className="ov-budget-usage__label">
                    Spent {formatPaise(overall.spent)} of {formatPaise(overall.monthlyLimit)}
                  </span>
                  <span className={`ov-budget-badge ov-budget-badge--${overall.status}`}>
                    {getStatusLabel(overall.status)} · {overall.percentageUsed.toFixed(0)}%
                  </span>
                </div>
                <div className="ov-budget-track" role="progressbar" aria-valuenow={Math.round(overall.percentageUsed)} aria-valuemin={0} aria-valuemax={100}>
                  <div
                    className={`ov-budget-fill ov-budget-fill--${overall.status}`}
                    style={{ width: `${Math.min(100, Math.max(0, overall.percentageUsed))}%` }}
                  />
                </div>
                <p className="ov-budget-usage__meta">
                  {overall.remaining >= 0
                    ? `${formatPaise(overall.remaining)} left this month`
                    : `Over budget by ${formatPaise(Math.abs(overall.remaining))}`}
                </p>
              </div>
            )}

            {/* Optional Category Limits */}
            <div className="ov-cat-limits">
              <h3 className="ov-cat-limits__title">Category limits (optional)</h3>
              <div className="ov-cat-limits__list">
                {EXPENSE_CATEGORIES.map((cat) => {
                  const usage = configuredCategoriesMap.get(cat.id) || null;
                  const errorMsg = categoryErrors[cat.id] || '';
                  return (
                    <div key={cat.id} className="ov-cat-limit-row">
                      <div className="ov-cat-limit-row__top">
                        <span className="ov-cat-limit-row__name">
                          {cat.emoji} {cat.label}
                        </span>
                        <div className="ov-cat-limit-row__controls">
                          <input
                            type="number"
                            min="1"
                            step="0.01"
                            className="ov-assistant-input ov-cat-limit-input"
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
                            className="ov-btn ov-btn--primary"
                            disabled={savingCategory === cat.id}
                            onClick={() => handleSaveCategoryLimit(cat.id)}
                          >
                            {savingCategory === cat.id ? 'Saving…' : 'Save'}
                          </button>
                          {usage?.id && (
                            <button
                              type="button"
                              className="ov-btn"
                              disabled={deletingBudgetId === usage.id}
                              onClick={() => handleDeleteBudget(usage.id, `${cat.label} limit`)}
                              aria-label={`Remove ${cat.label} limit`}
                              title={`Remove ${cat.label} limit`}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      {errorMsg && <p className="ov-assistant-error">{errorMsg}</p>}

                      {usage && (
                        <div className="ov-cat-limit-usage">
                          <div className="ov-budget-track">
                            <div
                              className={`ov-budget-fill ov-budget-fill--${usage.status}`}
                              style={{
                                width: `${Math.min(100, Math.max(0, usage.percentageUsed))}%`,
                              }}
                            />
                          </div>
                          <div className="ov-cat-limit-usage__meta">
                            <span>
                              {formatPaise(usage.spent)} / {formatPaise(usage.monthlyLimit)}
                            </span>
                            <span className={`ov-budget-badge ov-budget-badge--${usage.status}`}>
                              {getStatusLabel(usage.status)} · {usage.percentageUsed.toFixed(0)}%
                            </span>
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
    </DashboardLayout>
  );
}

export default ProfilePage;
