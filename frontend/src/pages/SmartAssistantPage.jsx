import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Mic,
  MicOff,
  Pencil,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import FormAlert from '../components/FormAlert.jsx';
import MiniBlob from '../components/dashboard/MiniBlob.jsx';
import { EXPENSE_CATEGORIES, getCategoryMeta, getSplitLabel } from '../components/expenses/expenseConstants.js';
import { fetchGroups } from '../services/groupService.js';
import { createExpense } from '../services/expenseService.js';
import { parseExpenseWithAI } from '../services/aiService.js';
import {
  formatDate,
  formatPaise,
  getInitials,
  paiseToRupeesInput,
  rupeesToPaise,
} from '../utils/formatters.js';
import '../styles/assistant.css';

const EXAMPLE_PROMPTS = [
  'I paid 2400 for dinner yesterday, split between me, Rahul and Ananya.',
  'Rahul paid 1200 for groceries today, split equally between the four flatmates.',
  'Add 850 for cab rides, I paid and Ananya owes me half.',
  'Yesterday I spent 300 on coffee for me and Rahul.',
  'We spent 5000 on hotel booking, split equally among everyone in Goa Trip.',
  'I paid 1800 for pizza last night. Rahul had 700 worth, Ananya had 500 and I had the rest.',
  'Add 2500 for fuel to our Goa trip group, paid by me, shared by all five members.',
];

const MAX_INPUT_LENGTH = 1000;

function SmartAssistantPage() {
  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState('auto');
  const [input, setInput] = useState('');
  const [clarificationReply, setClarificationReply] = useState('');

  // State machine: idle | processing | clarification | preview | saving | saved
  const [stage, setStage] = useState('idle');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [savedExpense, setSavedExpense] = useState(null);

  // Inline edit state for confirmation preview
  const [isEditing, setIsEditing] = useState(false);
  const [editValues, setEditValues] = useState({
    description: '',
    amountRupees: '',
    category: 'other',
    expenseDate: '',
  });

  // Optional Voice Input (Web Speech API)
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetchGroups()
      .then((res) => {
        if (active) {
          setGroups(res?.data?.groups || []);
        }
      })
      .catch(() => {
        // Non-fatal here; parse call will still validate on backend.
      });
    return () => {
      active = false;
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  const populateEditFields = (draft) => {
    setEditValues({
      description: draft.description || '',
      amountRupees: draft.amount ? paiseToRupeesInput(draft.amount) : '',
      category: draft.category || 'other',
      expenseDate: draft.expenseDate || '',
    });
  };

  const handleToggleVoice = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Voice input is not supported in this browser. You can type your expense below.');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    setError('');
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev.trim()} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const runParse = async ({ replyText = '' } = {}) => {
    const trimmed = input.trim();
    if (!trimmed) {
      setError('Tell Splitly what you spent first.');
      return;
    }

    setError('');
    setStage('processing');
    setIsEditing(false);

    try {
      const response = await parseExpenseWithAI({
        input: trimmed,
        groupId: selectedGroupId,
        clarificationAnswer: replyText.trim() || undefined,
      });

      const data = response?.data;
      setResult(data);
      if (data?.draft) {
        populateEditFields(data.draft);
      }

      if (data?.needsClarification) {
        setStage('clarification');
      } else {
        setStage('preview');
      }
    } catch (err) {
      setError(err.message || 'Could not understand that expense. Please try again.');
      setStage('idle');
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setClarificationReply('');
    runParse();
  };

  const handleClarificationSubmit = (event) => {
    event.preventDefault();
    if (!clarificationReply.trim()) {
      setError('Please answer the clarification question to continue.');
      return;
    }
    runParse({ replyText: clarificationReply });
    setClarificationReply('');
  };

  const handlePickAmbiguous = (label) => {
    setClarificationReply((prev) => (prev ? `${prev}, ${label}` : label));
  };

  const handleApplyEdits = () => {
    if (!result?.draft) return;
    const nextPaise = rupeesToPaise(editValues.amountRupees);
    if (!editValues.description.trim() || editValues.description.trim().length < 2) {
      setError('Description must be at least 2 characters long.');
      return;
    }
    if (!nextPaise) {
      setError('Amount must be a positive number.');
      return;
    }
    setError('');

    const updatedDraft = {
      ...result.draft,
      description: editValues.description.trim(),
      amount: nextPaise,
      category: editValues.category,
      expenseDate: editValues.expenseDate || result.draft.expenseDate,
    };

    // If equal split and amount changed, preview shares will be recalculated on backend on save.
    const nextShares =
      updatedDraft.splitType === 'equal' && updatedDraft.participants.length > 0
        ? (() => {
            const count = updatedDraft.participants.length;
            const base = Math.floor(nextPaise / count);
            const rem = nextPaise % count;
            return updatedDraft.shares.map((s, idx) => ({
              ...s,
              share: base + (idx < rem ? 1 : 0),
            }));
          })()
        : updatedDraft.shares;

    setResult({
      ...result,
      draft: {
        ...updatedDraft,
        shares: nextShares,
      },
    });
    setIsEditing(false);
  };

  const handleConfirmExpense = async () => {
    if (!result?.draft) return;
    const draft = result.draft;

    if (!draft.groupId || !draft.paidBy || !draft.participants?.length || !draft.amount) {
      setError('Some required expense details are still missing. Please try again.');
      return;
    }

    setError('');
    setStage('saving');

    try {
      // Send validated draft to the existing POST /api/expenses endpoint.
      // Backend revalidates membership, payer, participants, and recalculates shares.
      const participantsPayload =
        draft.splitType === 'equal'
          ? draft.participants.map((userId) => ({ user: userId }))
          : draft.splitType === 'percentage'
            ? draft.shares.map((s) => ({
                user: s.user,
                percentageBps: s.percentageBps,
              }))
            : draft.shares.map((s) => ({
                user: s.user,
                share: s.share,
              }));

      const res = await createExpense({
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

      setSavedExpense(res?.data?.expense || null);
      setStage('saved');
    } catch (err) {
      setError(err.message || 'Could not save the expense. Please review and try again.');
      setStage('preview');
    }
  };

  const handleTryAgain = () => {
    setResult(null);
    setSavedExpense(null);
    setClarificationReply('');
    setIsEditing(false);
    setError('');
    setStage('idle');
  };

  const draft = result?.draft || null;
  const categoryMeta = useMemo(
    () => (draft ? getCategoryMeta(draft.category) : null),
    [draft]
  );

  const ambiguousEntries = useMemo(
    () => Object.entries(result?.ambiguousMatches || {}),
    [result]
  );

  return (
    <DashboardLayout>
      <div className="assistant-page">
        {/* Hero */}
        <header className="assistant-hero">
          <div className="assistant-hero__content">
            <span className="assistant-hero__badge">
              <Sparkles size={13} /> Smart Expense Assistant
            </span>
            <h1 className="assistant-hero__title">Just tell Splitly what you spent</h1>
            <p className="assistant-hero__sub">
              Type an expense in plain English. Splitly extracts the details, resolves your
              group members, calculates the split, and asks you to confirm before saving.
            </p>
          </div>
          <div className="assistant-hero__mascot">
            <MiniBlob variant="mint" size={64} />
          </div>
        </header>

        {error ? <FormAlert type="error" message={error} /> : null}

        {/* Input Composer */}
        {stage !== 'saved' ? (
          <section className="assistant-card">
            <form onSubmit={handleSubmit} className="assistant-card" style={{ padding: 0, border: 'none', boxShadow: 'none' }}>
              <div className="assistant-context-row">
                <label className="assistant-group-picker">
                  <span>Group context:</span>
                  <select
                    className="assistant-select"
                    value={selectedGroupId}
                    onChange={(e) => setSelectedGroupId(e.target.value)}
                  >
                    <option value="auto">Auto-detect from message</option>
                    {groups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="assistant-char-count">
                  {input.length}/{MAX_INPUT_LENGTH}
                </span>
              </div>

              <div className="assistant-textarea-wrap">
                <textarea
                  className="assistant-textarea"
                  value={input}
                  maxLength={MAX_INPUT_LENGTH}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Tell Splitly what you spent... e.g. I paid ₹2400 for dinner with Rahul and Ananya."
                  aria-label="Describe your expense in plain English"
                />
              </div>

              <div className="assistant-composer-actions">
                <div className="assistant-left-actions">
                  <button
                    type="button"
                    className={`assistant-mic-btn ${
                      isListening ? 'assistant-mic-btn--listening' : ''
                    }`}
                    onClick={handleToggleVoice}
                    title="Voice input (optional)"
                  >
                    {isListening ? <MicOff size={16} /> : <Mic size={16} />}
                    {isListening ? 'Listening…' : 'Voice'}
                  </button>
                </div>

                <button
                  type="submit"
                  className="assistant-submit-btn"
                  disabled={stage === 'processing' || stage === 'saving' || !input.trim()}
                >
                  <Sparkles size={16} />
                  Understand Expense
                </button>
              </div>
            </form>

            {stage === 'idle' ? (
              <div className="assistant-examples">
                <span className="assistant-examples__label">Try an example</span>
                <div className="assistant-examples__grid">
                  {EXAMPLE_PROMPTS.map((example) => (
                    <button
                      key={example}
                      type="button"
                      className="assistant-example-chip"
                      onClick={() => setInput(example)}
                    >
                      &ldquo;{example}&rdquo;
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Processing State */}
        {stage === 'processing' ? (
          <section className="assistant-processing" aria-live="polite">
            <MiniBlob variant="blue" size={56} />
            <h2 className="assistant-processing__title">
              Splitly is figuring out your expense...
            </h2>
            <p className="assistant-processing__sub">
              Checking your group members and calculating shares safely.
            </p>
            <div className="assistant-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </section>
        ) : null}

        {/* Clarification State */}
        {stage === 'clarification' && result ? (
          <section className="assistant-clarify" aria-live="polite">
            <div className="assistant-clarify__head">
              <MiniBlob variant="yellow" size={44} />
              <div>
                <h2 className="assistant-clarify__title">
                  Almost there! I need a quick detail
                </h2>
                <p className="assistant-clarify__sub">
                  Answer below and Splitly will finish preparing your expense preview.
                </p>
              </div>
            </div>

            {result.clarificationQuestions?.length > 0 ? (
              <ul className="assistant-question-list">
                {result.clarificationQuestions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            ) : null}

            {result.validationErrors?.length > 0 ? (
              <ul className="assistant-question-list" style={{ color: '#a51d2a' }}>
                {result.validationErrors.map((errText) => (
                  <li key={errText}>{errText}</li>
                ))}
              </ul>
            ) : null}

            {ambiguousEntries.map(([label, options]) => (
              <div key={label} className="assistant-ambig-box">
                <span className="assistant-ambig-box__label">
                  Choose which &ldquo;{label}&rdquo; you meant:
                </span>
                <div className="assistant-ambig-chips">
                  {options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="assistant-ambig-chip"
                      onClick={() =>
                        handlePickAmbiguous(
                          opt.email ? `${opt.name} (${opt.email})` : opt.name
                        )
                      }
                    >
                      {opt.name}
                      {opt.email ? ` · ${opt.email}` : ''}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <form className="assistant-reply-row" onSubmit={handleClarificationSubmit}>
              <input
                type="text"
                className="assistant-reply-input"
                value={clarificationReply}
                onChange={(e) => setClarificationReply(e.target.value)}
                placeholder="Type your answer (e.g. Rahul Verma in Flatmates)"
              />
              <button type="submit" className="assistant-submit-btn">
                <Send size={15} />
                Update Draft
              </button>
              <button
                type="button"
                className="assistant-secondary-btn"
                onClick={handleTryAgain}
              >
                <RotateCcw size={15} />
                Try Again
              </button>
            </form>
          </section>
        ) : null}

        {/* Confirmation Preview State */}
        {(stage === 'preview' || stage === 'saving') && draft ? (
          <section className="assistant-preview" aria-live="polite">
            <div className="assistant-preview__head">
              <div>
                <span className="assistant-preview__eyebrow">
                  <CheckCircle2 size={14} /> Ready to confirm — not saved yet
                </span>
                <h2 className="assistant-preview__title">{draft.description}</h2>
              </div>
              <div className="assistant-preview__amount">
                <span className="assistant-preview__amount-label">
                  {draft.currency || 'INR'} Total
                </span>
                <span className="assistant-preview__amount-val">
                  {formatPaise(draft.amount)}
                </span>
              </div>
            </div>

            {isEditing ? (
              <div className="assistant-edit-grid">
                <div className="assistant-edit-field">
                  <label htmlFor="edit-desc">Description</label>
                  <input
                    id="edit-desc"
                    type="text"
                    className="assistant-edit-input"
                    value={editValues.description}
                    onChange={(e) =>
                      setEditValues((prev) => ({ ...prev, description: e.target.value }))
                    }
                  />
                </div>
                <div className="assistant-edit-field">
                  <label htmlFor="edit-amount">Amount (₹)</label>
                  <input
                    id="edit-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    className="assistant-edit-input"
                    value={editValues.amountRupees}
                    onChange={(e) =>
                      setEditValues((prev) => ({ ...prev, amountRupees: e.target.value }))
                    }
                  />
                </div>
                <div className="assistant-edit-field">
                  <label htmlFor="edit-category">Category</label>
                  <select
                    id="edit-category"
                    className="assistant-edit-input"
                    value={editValues.category}
                    onChange={(e) =>
                      setEditValues((prev) => ({ ...prev, category: e.target.value }))
                    }
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.emoji} {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="assistant-edit-field">
                  <label htmlFor="edit-date">Date</label>
                  <input
                    id="edit-date"
                    type="date"
                    className="assistant-edit-input"
                    value={editValues.expenseDate}
                    onChange={(e) =>
                      setEditValues((prev) => ({ ...prev, expenseDate: e.target.value }))
                    }
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="assistant-submit-btn"
                    style={{ height: 40 }}
                    onClick={handleApplyEdits}
                  >
                    Save Edits
                  </button>
                  <button
                    type="button"
                    className="assistant-secondary-btn"
                    style={{ height: 40 }}
                    onClick={() => setIsEditing(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="assistant-meta-grid">
                <div className="assistant-meta-item">
                  <span className="assistant-meta-item__label">Category</span>
                  <span className="assistant-meta-item__val">
                    {categoryMeta?.emoji} {categoryMeta?.label}
                  </span>
                </div>
                <div className="assistant-meta-item">
                  <span className="assistant-meta-item__label">Date</span>
                  <span className="assistant-meta-item__val">
                    {formatDate(draft.expenseDate)}
                  </span>
                </div>
                <div className="assistant-meta-item">
                  <span className="assistant-meta-item__label">Paid by</span>
                  <span className="assistant-meta-item__val">
                    {draft.paidByDetails?.name || 'Member'}
                  </span>
                </div>
                <div className="assistant-meta-item">
                  <span className="assistant-meta-item__label">Group</span>
                  <span className="assistant-meta-item__val">
                    {draft.groupName || 'Group'}
                  </span>
                </div>
                <div className="assistant-meta-item">
                  <span className="assistant-meta-item__label">Split Type</span>
                  <span className="assistant-meta-item__val">
                    {getSplitLabel(draft.splitType)}
                  </span>
                </div>
              </div>
            )}

            {/* Shares */}
            <div className="assistant-shares">
              <h3 className="assistant-shares__title">
                Participants &amp; Shares ({draft.shares.length})
              </h3>
              {draft.shares.map((item) => (
                <div key={item.user} className="assistant-share-row">
                  <div className="assistant-share-row__left">
                    <span className="assistant-share-avatar">
                      {getInitials(item.member?.name || 'M')}
                    </span>
                    <span className="assistant-share-row__name">
                      {item.member?.name || 'Member'}
                    </span>
                  </div>
                  <span className="assistant-share-row__amount">
                    {formatPaise(item.share)}
                  </span>
                </div>
              ))}
            </div>

            {result?.assumptions?.length > 0 ? (
              <div className="assistant-assumptions">
                {result.assumptions.map((note) => (
                  <span key={note} className="assistant-assumption-pill">
                    💡 {note}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="assistant-preview-actions">
              <button
                type="button"
                className="assistant-confirm-btn"
                onClick={handleConfirmExpense}
                disabled={stage === 'saving'}
              >
                <CheckCircle2 size={17} />
                {stage === 'saving' ? 'Adding Expense…' : 'Confirm & Add Expense'}
              </button>

              <button
                type="button"
                className="assistant-secondary-btn"
                onClick={() => {
                  populateEditFields(draft);
                  setIsEditing((prev) => !prev);
                }}
                disabled={stage === 'saving'}
              >
                <Pencil size={15} />
                Edit Details
              </button>

              <button
                type="button"
                className="assistant-secondary-btn"
                onClick={handleTryAgain}
                disabled={stage === 'saving'}
              >
                <RotateCcw size={15} />
                Try Again
              </button>
            </div>
          </section>
        ) : null}

        {/* Success State */}
        {stage === 'saved' ? (
          <section className="assistant-success" aria-live="polite">
            <MiniBlob variant="mint" size={64} />
            <h2 className="assistant-success__title">Expense added to Splitly!</h2>
            <p className="assistant-success__text">
              {savedExpense
                ? `"${savedExpense.description}" (${formatPaise(savedExpense.amount)}) has been saved and your group balances are updated.`
                : 'Your expense has been saved and group balances are updated.'}
            </p>
            <div className="assistant-success__actions">
              <button
                type="button"
                className="assistant-submit-btn"
                onClick={() => {
                  setInput('');
                  handleTryAgain();
                }}
              >
                <Sparkles size={16} />
                Add Another Expense
              </button>
              <Link to="/expenses" className="assistant-secondary-btn" style={{ textDecoration: 'none' }}>
                View Expenses
              </Link>
              {savedExpense?.groupId?.id ? (
                <Link
                  to={`/groups/${savedExpense.groupId.id}`}
                  className="assistant-secondary-btn"
                  style={{ textDecoration: 'none' }}
                >
                  Open Group
                </Link>
              ) : null}
            </div>
          </section>
        ) : null}
      </div>
    </DashboardLayout>
  );
}

export default SmartAssistantPage;
