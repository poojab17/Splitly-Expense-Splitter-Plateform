import { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import FormInput from './FormInput.jsx';

function PasswordInput({
  id,
  name,
  label,
  value,
  onChange,
  onBlur,
  placeholder = 'Enter your password',
  autoComplete = 'current-password',
  error = '',
  hint = '',
  hideLeftIcon = false,
  disabled = false,
  required = false,
}) {
  const [visible, setVisible] = useState(false);

  const toggleButton = (
    <button
      type="button"
      className="field__toggle"
      onClick={() => setVisible((prev) => !prev)}
      aria-label={visible ? 'Hide password' : 'Show password'}
      aria-pressed={visible}
      disabled={disabled}
    >
      {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
    </button>
  );

  return (
    <FormInput
      id={id}
      name={name}
      label={label}
      type={visible ? 'text' : 'password'}
      value={value}
      onChange={onChange}
      onBlur={onBlur}
      placeholder={placeholder}
      autoComplete={autoComplete}
      error={error}
      hint={hint}
      leftIcon={hideLeftIcon ? null : <Lock size={18} />}
      rightSlot={toggleButton}
      disabled={disabled}
      required={required}
    />
  );
}

export default PasswordInput;
