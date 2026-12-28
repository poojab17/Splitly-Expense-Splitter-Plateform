function FormInput({
  id,
  name,
  label,
  type = 'text',
  value,
  onChange,
  onBlur,
  placeholder = '',
  autoComplete,
  error = '',
  hint = '',
  leftIcon = null,
  rightSlot = null,
  disabled = false,
  required = false,
}) {
  const errorId = error ? `${id}-error` : undefined;
  const hintId = !error && hint ? `${id}-hint` : undefined;
  const describedBy = errorId || hintId;

  const inputClasses = [
    'field__input',
    leftIcon ? 'field__input--has-left' : '',
    rightSlot ? 'field__input--has-right' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={`field ${error ? 'field--error' : ''}`}>
      {label && (
        <label htmlFor={id} className="field__label">
          {label}
        </label>
      )}
      <div className="field__control">
        {leftIcon && (
          <span className="field__icon" aria-hidden="true">
            {leftIcon}
          </span>
        )}
        <input
          id={id}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          required={required}
          className={inputClasses}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
        />
        {rightSlot}
      </div>
      {error ? (
        <p id={errorId} className="field__error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export default FormInput;
