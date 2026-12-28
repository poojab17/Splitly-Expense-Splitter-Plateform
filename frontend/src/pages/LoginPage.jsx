import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import FramedAuthLayout from '../layouts/FramedAuthLayout.jsx';
import FormInput from '../components/FormInput.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import Button from '../components/Button.jsx';
import FormAlert from '../components/FormAlert.jsx';
import { validateLoginForm } from '../utils/validators.js';
import { loginWithEmail } from '../services/authService.js';
import { useAuth } from '../hooks/useAuth.js';

function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setSession } = useAuth();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ type: '', message: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (status.message) {
      setStatus({ type: '', message: '' });
    }
  };

  const handleBlur = (event) => {
    const { name } = event.target;
    const validationErrors = validateLoginForm(values);
    setErrors((prev) => ({ ...prev, [name]: validationErrors[name] || '' }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const validationErrors = validateLoginForm(values);
    setErrors(validationErrors);
    setStatus({ type: '', message: '' });

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await loginWithEmail(values);
      const sessionData = response?.data;
      if (!sessionData?.token || !sessionData?.user) {
        throw new Error('Unexpected response from server. Please try again.');
      }
      setSession(sessionData);
      navigate(redirectTo, { replace: true });
    } catch (error) {
      setStatus({
        type: 'error',
        message: error.message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FramedAuthLayout logoSize="framed-sm" logoAsLink bubbleText="Split it~">
      <header className="framed-header">
        <h1 className="framed-title">Welcome back</h1>
        <p className="framed-subtitle">Sign in with your email.</p>
      </header>

      <div className="framed-stack">
        <FormAlert type={status.type || 'info'} message={status.message} />

        <form className="framed-form" onSubmit={handleSubmit} noValidate>
          <FormInput
            id="login-email"
            name="email"
            label="Email"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            value={values.email}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.email}
            disabled={isSubmitting}
            required
          />

          <PasswordInput
            id="login-password"
            name="password"
            label="Password"
            placeholder="Your password"
            autoComplete="current-password"
            hideLeftIcon
            value={values.password}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.password}
            disabled={isSubmitting}
            required
          />

          <div className="framed-form__row">
            <Link to="/forgot-password" className="framed-inline-link">
              Forgot password?
            </Link>
          </div>

          <Button type="submit" variant="primary" fullWidth loading={isSubmitting}>
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        <div className="framed-foot-group">
          <p className="framed-foot">
            New to Splitly? <Link to="/register">Create an account</Link>
          </p>
          <p className="framed-foot">
            <Link to="/">Back to all sign-in options</Link>
          </p>
        </div>
      </div>
    </FramedAuthLayout>
  );
}

export default LoginPage;
