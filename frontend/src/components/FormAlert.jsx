import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

const ICON_MAP = {
  error: AlertCircle,
  success: CheckCircle2,
  info: Info,
};

function FormAlert({ type = 'info', message, className = '' }) {
  if (!message) return null;

  const Icon = ICON_MAP[type] || Info;
  const role = type === 'error' ? 'alert' : 'status';

  return (
    <div className={`alert alert--${type} ${className}`.trim()} role={role}>
      <Icon size={18} className="alert__icon" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export default FormAlert;
