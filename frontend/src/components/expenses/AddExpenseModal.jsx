import { useEffect, useMemo, useState } from 'react';
import { Calendar, IndianRupee, ReceiptText, X } from 'lucide-react';
import Button from '../Button.jsx';
import FormInput from '../FormInput.jsx';
import FormAlert from '../FormAlert.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import {
  formatPaise,
  paiseToRupeesInput,
  rupeesToPaise,
  toDateInputValue,
} from '../../utils/formatters.js';
import { EXPENSE_CATEGORIES, SPLIT_METHODS } from './expenseConstants.js';

const TOTAL_BPS = 10000;
const EMPTY_GROUPS = [];

const parsePctToBps = (value) => {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const raw = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [intPart, fracPart = ''] = raw.split('.');
  const bps = Number(intPart) * 100 + Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > TOTAL_BPS) return null;
  return bps;
};

const parsePositiveIntShare = (value) => {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const raw = String(value).trim();
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  return n;
};

const computeLargestRemainderPaise = (amountPaise, items) => {
  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
  if (!amountPaise || totalWeight <= 0) return {};
  let distributed = 0;
  const rows = items.map((item, index) => {
    const num = BigInt(amountPaise) * BigInt(item.weight);
    const den = BigInt(totalWeight);
    const floorVal = Number(num / den);
    const rem = num % den;
    distributed += floorVal;
    return { uid: item.uid, share: floorVal, rem, index };
  });
  const leftover = amountPaise - distributed;
  if (leftover > 0) {
    const sorted = [...rows].sort((a, b) => {
      if (b.rem > a.rem) return 1;
      if (b.rem < a.rem) return -1;
      return a.index - b.index;
    });
    for (let i = 0; i < leftover; i += 1) {
      sorted[i].share += 1;
    }
  }
  const map = {};
  rows.forEach((r) => {
    map[r.uid] = r.share;
  });
  return map;
};

function AddExpenseModal({
  isOpen,
  onClose,
  onSubmit,
  groups = EMPTY_GROUPS,
  lockedGroup = null,
  initialExpense = null,
}) {
  const { user } = useAuth();
  const isEditing = Boolean(initialExpense);

  const [groupId, setGroupId] = useState('');
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState('food');
  const [paidBy, setPaidBy] = useState('');
  const [selectedParticipants, setSelectedParticipants] = useState([]);
  const [splitType, setSplitType] = useState('equal');
  const [shareInputs, setShareInputs] = useState({});
  const [percentageInputs, setPercentageInputs] = useState({});
  const [ratioInputs, setRatioInputs] = useState({});
  const [date, setDate] = useState(toDateInputValue());
  const [notes, setNotes] = useState('');

  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeGroup = useMemo(() => {
    if (lockedGroup) return lockedGroup;
    return groups.find((g) => g.id === groupId) || null;
  }, [lockedGroup, groups, groupId]);

  const members = useMemo(() => activeGroup?.members || [], [activeGroup]);

  const initialExpenseId = initialExpense?.id || null;
  const lockedGroupId = lockedGroup?.id || null;

  useEffect(() => {
    if (!isOpen) return;

    if (initialExpense) {
      const initialGroupId =
        typeof initialExpense.groupId === 'object'
          ? initialExpense.groupId?.id
          : initialExpense.groupId;
      const initialPaidBy =
        typeof initialExpense.paidBy === 'object'
          ? initialExpense.paidBy?.id
          : initialExpense.paidBy;
      const initialParticipants = initialExpense.participants || [];
      const initialParticipantIds = initialParticipants
        .map((p) => (typeof p.user === 'object' ? p.user?.id : p.user))
        .filter(Boolean);

      const nextShareInputs = {};
      const nextPercentageInputs = {};
      const nextRatioInputs = {};
      initialParticipants.forEach((p) => {
        const uid = typeof p.user === 'object' ? p.user?.id : p.user;
        if (!uid) return;
        nextShareInputs[uid] = paiseToRupeesInput(p.share);
        if (typeof p.percentageBps === 'number') {
          nextPercentageInputs[uid] = (p.percentageBps / 100)
            .toFixed(2)
            .replace(/\.00$/, '');
        }
        if (typeof p.sharesCount === 'number') {
          nextRatioInputs[uid] = String(p.sharesCount);
        }
      });

      setGroupId(lockedGroupId || initialGroupId || '');
      setDescription(initialExpense.description || '');
      setAmountInput(paiseToRupeesInput(initialExpense.amount));
      setCategory(initialExpense.category || 'other');
      setPaidBy(initialPaidBy || '');
      setSelectedParticipants(initialParticipantIds);
      setSplitType(initialExpense.splitType || 'equal');
      setShareInputs(nextShareInputs);
      setPercentageInputs(nextPercentageInputs);
      setRatioInputs(nextRatioInputs);
      setDate(toDateInputValue(initialExpense.date));
      setNotes(initialExpense.notes || '');
    } else {
      const defaultGroup = lockedGroup || groups[0] || null;
      const defaultMembers = defaultGroup?.members || [];
      const defaultPayer =
        defaultMembers.find((m) => m.id === user?.id)?.id || defaultMembers[0]?.id || '';

      setGroupId(defaultGroup?.id || '');
      setDescription('');
      setAmountInput('');
      setCategory('food');
      setPaidBy(defaultPayer);
      setSelectedParticipants(defaultMembers.map((m) => m.id));
      setSplitType('equal');
      setShareInputs({});
      setPercentageInputs({});
      setRatioInputs({});
      setDate(toDateInputValue());
      setNotes('');
    }

    setErrors({});
    setSubmitError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialExpenseId, lockedGroupId]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const handleGroupChange = (nextGroupId) => {
    setGroupId(nextGroupId);
    const nextGroup = groups.find((g) => g.id === nextGroupId);
    const nextMembers = nextGroup?.members || [];
    const defaultPayer =
      nextMembers.find((m) => m.id === user?.id)?.id || nextMembers[0]?.id || '';
    setPaidBy(defaultPayer);
    setSelectedParticipants(nextMembers.map((m) => m.id));
    setShareInputs({});
    setPercentageInputs({});
    setRatioInputs({});
    setErrors((prev) => ({
      ...prev,
      groupId: '',
      paidBy: '',
      participants: '',
      splitDetails: '',
    }));
  };

  const toggleParticipant = (memberId) => {
    setSelectedParticipants((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
    if (errors.participants || errors.splitDetails) {
      setErrors((prev) => ({ ...prev, participants: '', splitDetails: '' }));
    }
  };

  const selectAllParticipants = () => {
    setSelectedParticipants(members.map((m) => m.id));
    if (errors.participants || errors.splitDetails) {
      setErrors((prev) => ({ ...prev, participants: '', splitDetails: '' }));
    }
  };

  const parsedPaise = rupeesToPaise(amountInput);
  const selectedMembers = members.filter((m) => selectedParticipants.includes(m.id));
  const isAmountSplitMode = splitType === 'unequal' || splitType === 'custom';
  const isPercentageMode = splitType === 'percentage';
  const isSharesMode = splitType === 'shares';

  const enteredSharesPaise = selectedParticipants.reduce((sum, uid) => {
    const raw = shareInputs[uid];
    if (raw === undefined || String(raw).trim() === '') return sum;
    const numeric = Number(raw);
    if (!Number.isFinite(numeric) || numeric < 0) return sum;
    return sum + Math.round(numeric * 100);
  }, 0);

  const enteredBps = selectedParticipants.reduce((sum, uid) => {
    const bps = parsePctToBps(percentageInputs[uid]);
    return bps === null ? sum : sum + bps;
  }, 0);

  const ratioItems = selectedParticipants
    .map((uid) => ({ uid, weight: parsePositiveIntShare(ratioInputs[uid]) || 0 }))
    .filter((item) => item.weight > 0);
  const totalRatioWeight = ratioItems.reduce((sum, item) => sum + item.weight, 0);

  const liveEqualPaiseMap = (() => {
    if (!parsedPaise || selectedParticipants.length === 0) return {};
    const count = selectedParticipants.length;
    const base = Math.floor(parsedPaise / count);
    const rem = parsedPaise % count;
    const map = {};
    selectedParticipants.forEach((uid, idx) => {
      map[uid] = base + (idx < rem ? 1 : 0);
    });
    return map;
  })();

  const livePctPaiseMap = (() => {
    if (!parsedPaise || enteredBps !== TOTAL_BPS) return {};
    return computeLargestRemainderPaise(
      parsedPaise,
      selectedParticipants.map((uid) => ({
        uid,
        weight: parsePctToBps(percentageInputs[uid]) || 0,
      }))
    );
  })();

  const liveRatioPaiseMap = (() => {
    if (!parsedPaise || totalRatioWeight <= 0) return {};
    return computeLargestRemainderPaise(parsedPaise, ratioItems);
  })();

  const perPersonPreviewPaise =
    parsedPaise && selectedParticipants.length > 0
      ? Math.floor(parsedPaise / selectedParticipants.length)
      : null;

  const amountDiffPaise = parsedPaise !== null ? parsedPaise - enteredSharesPaise : null;
  const bpsDiff = TOTAL_BPS - enteredBps;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};

    const effectiveGroupId = lockedGroup?.id || groupId;
    if (!effectiveGroupId) {
      nextErrors.groupId = 'Please select a group.';
    }

    const trimmedDescription = description.trim();
    if (!trimmedDescription) {
      nextErrors.description = 'Please enter an expense title.';
    } else if (trimmedDescription.length < 2) {
      nextErrors.description = 'Title must be at least 2 characters.';
    }

    const amountPaise = rupeesToPaise(amountInput);
    if (amountPaise === null) {
      nextErrors.amount = 'Enter a positive amount (e.g. 250 or 250.50).';
    }

    if (!paidBy) {
      nextErrors.paidBy = 'Please select who paid.';
    }

    if (selectedParticipants.length === 0) {
      nextErrors.participants = 'Select at least one participant.';
    }

    if (!date) {
      nextErrors.date = 'Please pick a date.';
    }

    if (notes.trim().length > 500) {
      nextErrors.notes = 'Notes must be at most 500 characters.';
    }

    let participantsPayload = selectedParticipants;

    if (selectedParticipants.length > 0 && amountPaise !== null) {
      if (isAmountSplitMode) {
        const built = [];
        let sumPaise = 0;
        for (const uid of selectedParticipants) {
          const raw = shareInputs[uid];
          if (raw === undefined || String(raw).trim() === '') {
            nextErrors.splitDetails = 'Enter an amount for every selected participant.';
            break;
          }
          const numeric = Number(raw);
          if (!Number.isFinite(numeric) || numeric < 0) {
            nextErrors.splitDetails = 'Shares cannot be negative or invalid.';
            break;
          }
          const sharePaise = Math.round(numeric * 100);
          sumPaise += sharePaise;
          built.push({ user: uid, share: sharePaise });
        }
        if (!nextErrors.splitDetails && sumPaise !== amountPaise) {
          const diff = amountPaise - sumPaise;
          nextErrors.splitDetails =
            diff > 0
              ? `Shares are ${formatPaise(diff)} short of the total.`
              : `Shares exceed the total by ${formatPaise(Math.abs(diff))}.`;
        }
        participantsPayload = built;
      } else if (isPercentageMode) {
        const built = [];
        let totalBps = 0;
        for (const uid of selectedParticipants) {
          const bps = parsePctToBps(percentageInputs[uid]);
          if (bps === null) {
            nextErrors.splitDetails =
              'Enter valid non-negative percentages (up to 2 decimal places) for all participants.';
            break;
          }
          totalBps += bps;
          built.push({ user: uid, percentage: String(percentageInputs[uid]).trim() });
        }
        if (!nextErrors.splitDetails && totalBps !== TOTAL_BPS) {
          nextErrors.splitDetails = `Percentages must total 100% (currently ${(totalBps / 100).toFixed(2).replace(/\.00$/, '')}%).`;
        }
        participantsPayload = built;
      } else if (isSharesMode) {
        const built = [];
        let weightSum = 0;
        for (const uid of selectedParticipants) {
          const weight = parsePositiveIntShare(ratioInputs[uid]);
          if (weight === null) {
            nextErrors.splitDetails =
              'Enter a positive whole number of shares for every selected participant.';
            break;
          }
          weightSum += weight;
          built.push({ user: uid, sharesCount: weight });
        }
        if (!nextErrors.splitDetails && weightSum <= 0) {
          nextErrors.splitDetails = 'Total shares must be greater than zero.';
        }
        participantsPayload = built;
      }
    }

    setErrors(nextErrors);
    setSubmitError('');
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      await onSubmit({
        ...(isEditing ? {} : { groupId: effectiveGroupId }),
        description: trimmedDescription,
        amount: amountPaise,
        category,
        paidBy,
        participants: participantsPayload,
        splitType,
        date,
        notes: notes.trim(),
      });
      onClose();
    } catch (error) {
      setSubmitError(error.message || 'Could not save expense. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="modal-card modal-card--wide">
        <div className="modal-header">
          <div>
            <h2 id="expense-modal-title" className="modal-title">
              {isEditing ? 'Edit expense' : 'Add an expense'}
            </h2>
            <p className="modal-subtitle">
              {activeGroup
                ? `Splitting in ${activeGroup.name}`
                : 'Pick a group and split the bill in seconds.'}
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close dialog"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <FormAlert type="error" message={submitError} />

        <form className="modal-form" onSubmit={handleSubmit} noValidate>
          {!lockedGroup && !isEditing && (
            <div className="field">
              <label htmlFor="expense-group" className="field__label">
                Group
              </label>
              <select
                id="expense-group"
                className="expense-select"
                value={groupId}
                onChange={(event) => handleGroupChange(event.target.value)}
                disabled={isSubmitting}
              >
                <option value="">Select a group</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.memberCount} {g.memberCount === 1 ? 'member' : 'members'})
                  </option>
                ))}
              </select>
              {errors.groupId && (
                <p className="field__error" role="alert">
                  {errors.groupId}
                </p>
              )}
            </div>
          )}

          <FormInput
            id="expense-title"
            name="description"
            label="Expense title"
            placeholder="e.g. Dinner at Spice Garden, Cab to airport"
            leftIcon={<ReceiptText size={17} />}
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              if (errors.description) setErrors((prev) => ({ ...prev, description: '' }));
            }}
            error={errors.description}
            disabled={isSubmitting}
            required
          />

          <div className="modal-grid-2">
            <FormInput
              id="expense-amount"
              name="amount"
              type="number"
              step="0.01"
              min="0.01"
              label="Amount (₹)"
              placeholder="0.00"
              leftIcon={<IndianRupee size={17} />}
              value={amountInput}
              onChange={(event) => {
                setAmountInput(event.target.value);
                if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
              }}
              error={errors.amount}
              disabled={isSubmitting}
              required
            />

            <div className="field">
              <label htmlFor="expense-category" className="field__label">
                Category
              </label>
              <select
                id="expense-category"
                className="expense-select"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                disabled={isSubmitting}
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.emoji} {cat.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="modal-grid-2">
            <div className="field">
              <label htmlFor="expense-paid-by" className="field__label">
                Paid by
              </label>
              <select
                id="expense-paid-by"
                className="expense-select"
                value={paidBy}
                onChange={(event) => {
                  setPaidBy(event.target.value);
                  if (errors.paidBy) setErrors((prev) => ({ ...prev, paidBy: '' }));
                }}
                disabled={isSubmitting || members.length === 0}
              >
                <option value="">Select payer</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                    {member.id === user?.id ? ' (You)' : ''}
                  </option>
                ))}
              </select>
              {errors.paidBy && (
                <p className="field__error" role="alert">
                  {errors.paidBy}
                </p>
              )}
            </div>

            <FormInput
              id="expense-date"
              name="date"
              type="date"
              label="Date"
              leftIcon={<Calendar size={17} />}
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                if (errors.date) setErrors((prev) => ({ ...prev, date: '' }));
              }}
              error={errors.date}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="field">
            <div className="participants-header">
              <span className="field__label">
                Participants ({selectedParticipants.length}/{members.length})
              </span>
              {members.length > 0 && (
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={selectAllParticipants}
                  disabled={isSubmitting}
                >
                  Select all
                </button>
              )}
            </div>

            {members.length === 0 ? (
              <p className="dash-muted">Select a group to choose participants.</p>
            ) : (
              <div className="participant-grid" role="group" aria-label="Expense participants">
                {members.map((member) => {
                  const selected = selectedParticipants.includes(member.id);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      aria-pressed={selected}
                      className={`participant-chip ${selected ? 'participant-chip--selected' : ''}`}
                      onClick={() => toggleParticipant(member.id)}
                      disabled={isSubmitting}
                    >
                      <span>{selected ? '✓' : '+'}</span>
                      <span>
                        {member.name}
                        {member.id === user?.id ? ' (You)' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {errors.participants && (
              <p className="field__error" role="alert">
                {errors.participants}
              </p>
            )}
          </div>

          <div className="field">
            <span className="field__label">Split method</span>
            <div className="split-method-grid" role="radiogroup" aria-label="Split method">
              {SPLIT_METHODS.map((method) => {
                const active = splitType === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={!method.available || isSubmitting}
                    className={`split-method-btn ${active ? 'split-method-btn--active' : ''}`}
                    onClick={() => {
                      setSplitType(method.id);
                      if (errors.splitDetails) {
                        setErrors((prev) => ({ ...prev, splitDetails: '' }));
                      }
                    }}
                  >
                    <span className="split-method-btn__label">{method.label}</span>
                    <span className="split-method-btn__desc">{method.description}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Equal Split Preview */}
          {splitType === 'equal' && perPersonPreviewPaise !== null && (
            <div className="split-preview">
              <div>
                Equal split preview: <strong>{formatPaise(perPersonPreviewPaise)}</strong> base per
                person across {selectedParticipants.length}{' '}
                {selectedParticipants.length === 1 ? 'participant' : 'participants'} (total{' '}
                <strong>{formatPaise(parsedPaise)}</strong>)
              </div>
              <div className="expense-card__shares" style={{ marginTop: '0.45rem' }}>
                {selectedMembers.map((member) => (
                  <span key={member.id} className="share-chip">
                    {member.id === user?.id ? 'You' : member.name}:{' '}
                    {formatPaise(liveEqualPaiseMap[member.id] ?? 0)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Unequal / Custom Amount Inputs */}
          {isAmountSplitMode && selectedMembers.length > 0 && (
            <div className="field">
              <span className="field__label">
                {splitType === 'custom' ? 'Custom shares (₹)' : 'Exact amounts (₹)'}
              </span>
              <div className="split-inputs-list">
                {selectedMembers.map((member) => (
                  <div key={member.id} className="split-input-row">
                    <span className="split-input-row__name">
                      {member.name}
                      {member.id === user?.id ? ' (You)' : ''}
                    </span>
                    <div className="split-input-row__control">
                      <span className="split-input-row__unit">₹</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="split-number-input"
                        placeholder="0.00"
                        value={shareInputs[member.id] ?? ''}
                        onChange={(event) => {
                          const value = event.target.value;
                          setShareInputs((prev) => ({ ...prev, [member.id]: value }));
                          if (errors.splitDetails) {
                            setErrors((prev) => ({ ...prev, splitDetails: '' }));
                          }
                        }}
                        disabled={isSubmitting}
                        aria-label={`Share for ${member.name}`}
                      />
                    </div>
                  </div>
                ))}
              </div>
              {amountDiffPaise !== null && (
                <div
                  className={`split-preview ${
                    amountDiffPaise === 0 ? 'split-preview--ok' : 'split-preview--warn'
                  }`}
                >
                  Allocated: <strong>{formatPaise(enteredSharesPaise)}</strong> /{' '}
                  {formatPaise(parsedPaise)} ·{' '}
                  {amountDiffPaise === 0
                    ? 'Balanced!'
                    : amountDiffPaise > 0
                      ? `${formatPaise(amountDiffPaise)} left to assign`
                      : `${formatPaise(Math.abs(amountDiffPaise))} over total`}
                </div>
              )}
            </div>
          )}

          {/* Percentage Inputs */}
          {isPercentageMode && selectedMembers.length > 0 && (
            <div className="field">
              <span className="field__label">Percentages (%)</span>
              <div className="split-inputs-list">
                {selectedMembers.map((member) => (
                  <div key={member.id} className="split-input-row">
                    <span className="split-input-row__name">
                      {member.name}
                      {member.id === user?.id ? ' (You)' : ''}
                    </span>
                    <div className="split-input-row__control">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        className="split-number-input"
                        placeholder="0"
                        value={percentageInputs[member.id] ?? ''}
                        onChange={(event) => {
                          const value = event.target.value;
                          setPercentageInputs((prev) => ({ ...prev, [member.id]: value }));
                          if (errors.splitDetails) {
                            setErrors((prev) => ({ ...prev, splitDetails: '' }));
                          }
                        }}
                        disabled={isSubmitting}
                        aria-label={`Percentage for ${member.name}`}
                      />
                      <span className="split-input-row__unit">%</span>
                      {livePctPaiseMap[member.id] !== undefined && (
                        <span className="share-chip" style={{ marginLeft: '0.4rem' }}>
                          {formatPaise(livePctPaiseMap[member.id])}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div
                className={`split-preview ${
                  bpsDiff === 0 ? 'split-preview--ok' : 'split-preview--warn'
                }`}
              >
                Total: <strong>{(enteredBps / 100).toFixed(2).replace(/\.00$/, '')}%</strong> / 100%
                ·{' '}
                {bpsDiff === 0
                  ? 'Balanced!'
                  : bpsDiff > 0
                    ? `${(bpsDiff / 100).toFixed(2).replace(/\.00$/, '')}% remaining`
                    : `${(Math.abs(bpsDiff) / 100).toFixed(2).replace(/\.00$/, '')}% over`}
              </div>
            </div>
          )}

          {/* Shares (Ratio) Inputs */}
          {isSharesMode && selectedMembers.length > 0 && (
            <div className="field">
              <span className="field__label">Shares (ratio weights)</span>
              <div className="split-inputs-list">
                {selectedMembers.map((member) => (
                  <div key={member.id} className="split-input-row">
                    <span className="split-input-row__name">
                      {member.name}
                      {member.id === user?.id ? ' (You)' : ''}
                    </span>
                    <div className="split-input-row__control">
                      <input
                        type="number"
                        step="1"
                        min="1"
                        className="split-number-input"
                        placeholder="1"
                        value={ratioInputs[member.id] ?? ''}
                        onChange={(event) => {
                          const value = event.target.value;
                          setRatioInputs((prev) => ({ ...prev, [member.id]: value }));
                          if (errors.splitDetails) {
                            setErrors((prev) => ({ ...prev, splitDetails: '' }));
                          }
                        }}
                        disabled={isSubmitting}
                        aria-label={`Shares for ${member.name}`}
                      />
                      <span className="split-input-row__unit">×</span>
                      {liveRatioPaiseMap[member.id] !== undefined && (
                        <span className="share-chip" style={{ marginLeft: '0.4rem' }}>
                          {formatPaise(liveRatioPaiseMap[member.id])}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div
                className={`split-preview ${
                  totalRatioWeight > 0 &&
                  selectedParticipants.every((uid) => parsePositiveIntShare(ratioInputs[uid]) !== null)
                    ? 'split-preview--ok'
                    : 'split-preview--warn'
                }`}
              >
                Total shares: <strong>{totalRatioWeight}</strong>
                {parsedPaise ? ` · Total ${formatPaise(parsedPaise)}` : ''}
              </div>
            </div>
          )}

          {errors.splitDetails && (
            <p className="field__error" role="alert">
              {errors.splitDetails}
            </p>
          )}

          <div className="field">
            <label htmlFor="expense-notes" className="field__label">
              Notes <span className="field__optional">(optional)</span>
            </label>
            <textarea
              id="expense-notes"
              rows={2}
              className="modal-textarea"
              placeholder="Receipt details, tip, or anything helpful..."
              value={notes}
              onChange={(event) => {
                setNotes(event.target.value);
                if (errors.notes) setErrors((prev) => ({ ...prev, notes: '' }));
              }}
              disabled={isSubmitting}
              maxLength={500}
            />
            {errors.notes && (
              <p className="field__error" role="alert">
                {errors.notes}
              </p>
            )}
          </div>

          <div className="modal-actions">
            <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={isSubmitting}>
              {isEditing
                ? isSubmitting
                  ? 'Saving...'
                  : 'Save changes'
                : isSubmitting
                  ? 'Adding...'
                  : 'Add expense'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AddExpenseModal;
