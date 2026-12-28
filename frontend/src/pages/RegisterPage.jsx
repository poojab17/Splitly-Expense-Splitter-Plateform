import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import FramedAuthLayout from '../layouts/FramedAuthLayout.jsx';
import FormInput from '../components/FormInput.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import Button from '../components/Button.jsx';
import FormAlert from '../components/FormAlert.jsx';
import { validateRegisterForm } from '../utils/validators.js';
import { registerWithEmail } from '../services/authService.js';
import { useAuth } from '../hooks/useAuth.js';

const INITIAL_VALUES = {
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
};

function RegisterPage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();

  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ type: '', message: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (name === 'password' && errors.confirmPassword) {
      setErrors((prev) => ({ ...prev, confirmPassword: '' }));
    }
    if (status.message) {
      setStatus({ type: '', message: '' });
    }
  };

  const handleBlur = (event) => {
    const { name } = event.target;
    const validationErrors = validateRegisterForm(values);
    setErrors((prev) => ({ ...prev, [name]: validationErrors[name] || '' }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const validationErrors = validateRegisterForm(values);
    setErrors(validationErrors);
    setStatus({ type: '', message: '' });

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await registerWithEmail(values);
      const sessionData = response?.data;
      if (!sessionData?.token || !sessionData?.user) {
        throw new Error('Unexpected response from server. Please try again.');
      }
      setSession(sessionData);
      navigate('/dashboard', { replace: true });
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
    <FramedAuthLayout
      logoSize="framed-sm"
      logoAsLink
      bubbleText="Split it~"
      className="framed-page--tall"
    >
      <header className="framed-header">
        <h1 className="framed-title">Create your account</h1>
        <p className="framed-subtitle">Start splitting with your friends.</p>
      </header>

      <div className="framed-stack">
        <FormAlert type={status.type || 'info'} message={status.message} />

        <form className="framed-form framed-form--compact" onSubmit={handleSubmit} noValidate>
          <FormInput
            id="register-full-name"
            name="fullName"
            label="Name"
            type="text"
            placeholder="Your name"
            autoComplete="name"
            value={values.fullName}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.fullName}
            disabled={isSubmitting}
            required
          />

          <FormInput
            id="register-email"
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
            id="register-password"
            name="password"
            label="Password"
            placeholder="At least 8 characters"
            autoComplete="new-password"
            hideLeftIcon
            value={values.password}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.password}
            disabled={isSubmitting}
            required
          />

          <PasswordInput
            id="register-confirm-password"
            name="confirmPassword"
            label="Confirm password"
            placeholder="Re-enter your password"
            autoComplete="new-password"
            hideLeftIcon
            value={values.confirmPassword}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.confirmPassword}
            disabled={isSubmitting}
            required
          />

          <Button type="submit" variant="primary" fullWidth loading={isSubmitting}>
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <p className="framed-foot">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </FramedAuthLayout>
  );
}

export default RegisterPage;
