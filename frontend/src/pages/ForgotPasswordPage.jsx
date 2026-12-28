import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import FramedAuthLayout from '../layouts/FramedAuthLayout.jsx';
import FormInput from '../components/FormInput.jsx';
import Button from '../components/Button.jsx';
import FormAlert from '../components/FormAlert.jsx';
import { validateForgotPasswordForm } from '../utils/validators.js';
import { requestPasswordReset } from '../services/authService.js';

function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState({ type: '', message: '' });
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (event) => {
    setEmail(event.target.value);
    if (error) setError('');
    if (status.message) setStatus({ type: '', message: '' });
  };

  const handleBlur = () => {
    const validationErrors = validateForgotPasswordForm({ email });
    setError(validationErrors.email || '');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const validationErrors = validateForgotPasswordForm({ email });
    setError(validationErrors.email || '');
    setStatus({ type: '', message: '' });

    if (validationErrors.email) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await requestPasswordReset({ email });
      setSubmittedEmail(email.trim());
      setStatus({
        type: 'success',
        message:
          response?.message ||
          'If an account exists for that email, a password reset link is on its way.',
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FramedAuthLayout logoSize="framed-sm" logoAsLink bubbleText="Split it~">
      <header className="framed-header">
        <h1 className="framed-title">Reset your password</h1>
        <p className="framed-subtitle">
          Enter your email and we&apos;ll send reset instructions.
        </p>
      </header>

      <div className="framed-stack">
        {submittedEmail ? (
          <div className="success-panel" role="status">
            <div className="success-panel__badge" aria-hidden="true">
              <MailCheck size={28} />
            </div>
            <h2 className="success-panel__title">Check your inbox</h2>
            <p className="success-panel__text">
              {status.message} ({submittedEmail})
            </p>
            <Button
              variant="outline"
              fullWidth
              onClick={() => {
                setSubmittedEmail('');
                setStatus({ type: '', message: '' });
              }}
            >
              Try another email
            </Button>
          </div>
        ) : (
          <>
            <FormAlert type={status.type || 'info'} message={status.message} />

            <form className="framed-form" onSubmit={handleSubmit} noValidate>
              <FormInput
                id="forgot-email"
                name="email"
                label="Email"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                value={email}
                onChange={handleChange}
                onBlur={handleBlur}
                error={error}
                disabled={isSubmitting}
                required
              />

              <Button type="submit" variant="primary" fullWidth loading={isSubmitting}>
                {isSubmitting ? 'Sending reset link...' : 'Send reset link'}
              </Button>
            </form>
          </>
        )}

        <div className="framed-foot-group">
          <p className="framed-foot">
            Remembered your password? <Link to="/login">Sign in</Link>
          </p>
          <p className="framed-foot">
            <Link to="/">Back to all sign-in options</Link>
          </p>
        </div>
      </div>
    </FramedAuthLayout>
  );
}

export default ForgotPasswordPage;
