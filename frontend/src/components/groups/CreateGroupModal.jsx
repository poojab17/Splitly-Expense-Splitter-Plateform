import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import Button from '../Button.jsx';
import FormInput from '../FormInput.jsx';
import FormAlert from '../FormAlert.jsx';
import MiniBlob from '../dashboard/MiniBlob.jsx';
import { GROUP_THEMES } from './groupThemes.js';

function CreateGroupModal({
  isOpen,
  onClose,
  onSubmit,
  initialGroup = null,
}) {
  const isEditing = Boolean(initialGroup);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [themeId, setThemeId] = useState(GROUP_THEMES[2].id);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialGroup) {
      setName(initialGroup.name || '');
      setDescription(initialGroup.description || '');
      setThemeId(initialGroup.illustration || GROUP_THEMES[2].id);
    } else {
      setName('');
      setDescription('');
      setThemeId(GROUP_THEMES[2].id);
    }
    setErrors({});
    setSubmitError('');
  }, [isOpen, initialGroup]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    const trimmedName = name.trim();
    const trimmedDesc = description.trim();

    if (!trimmedName) {
      nextErrors.name = 'Please enter a group name.';
    } else if (trimmedName.length < 2) {
      nextErrors.name = 'Group name must be at least 2 characters.';
    } else if (trimmedName.length > 80) {
      nextErrors.name = 'Group name must be at most 80 characters.';
    }

    if (trimmedDesc.length > 300) {
      nextErrors.description = 'Description must be at most 300 characters.';
    }

    setErrors(nextErrors);
    setSubmitError('');

    if (Object.keys(nextErrors).length > 0) return;

    const selectedTheme = GROUP_THEMES.find((t) => t.id === themeId) || GROUP_THEMES[2];

    setIsSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        description: trimmedDesc,
        illustration: selectedTheme.illustration,
        color: selectedTheme.color,
      });
      onClose();
    } catch (error) {
      setSubmitError(error.message || 'Could not save group. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 id="group-modal-title" className="modal-title">
              {isEditing ? 'Edit group' : 'Create a group'}
            </h2>
            <p className="modal-subtitle">
              {isEditing
                ? 'Update your group name, notes, or pastel vibe.'
                : 'Pick a cute buddy and start splitting with friends.'}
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
          <FormInput
            id="group-name"
            name="name"
            label="Group name"
            placeholder="e.g. Goa Trip, Flat 4B, Friday Dinners"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
            }}
            error={errors.name}
            disabled={isSubmitting}
            required
          />

          <div className="field">
            <label htmlFor="group-description" className="field__label">
              Description <span className="field__optional">(optional)</span>
            </label>
            <textarea
              id="group-description"
              name="description"
              rows={2}
              className="modal-textarea"
              placeholder="What are you splitting together?"
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                if (errors.description) setErrors((prev) => ({ ...prev, description: '' }));
              }}
              disabled={isSubmitting}
              maxLength={300}
            />
            {errors.description && (
              <p className="field__error" role="alert">
                {errors.description}
              </p>
            )}
          </div>

          <div className="field">
            <span className="field__label">Choose a pastel buddy</span>
            <div className="theme-picker" role="radiogroup" aria-label="Group pastel theme">
              {GROUP_THEMES.map((theme) => {
                const selected = theme.id === themeId;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={theme.label}
                    className={`theme-swatch ${selected ? 'theme-swatch--selected' : ''}`}
                    style={{ backgroundColor: theme.color }}
                    onClick={() => setThemeId(theme.id)}
                    disabled={isSubmitting}
                  >
                    <MiniBlob variant={theme.illustration} size={42} />
                  </button>
                );
              })}
            </div>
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
                  ? 'Creating...'
                  : 'Create group'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CreateGroupModal;
