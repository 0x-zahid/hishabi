import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, authStorage, getRoleName, homePathFor, isOwnerUser } from '../api/client';
import ThemeToggle from '../components/ThemeToggle';

// The seeded demo accounts, offered as one-click fills on the sign-in form.
const DEMO_ACCOUNTS = [
  { role: 'Owner', username: 'owner', password: 'Hishab@Owner2026' },
  { role: 'Staff', username: 'staff', password: 'Hishab@Staff2026' },
];

// Line icons, drawn on a 24px grid with the stroke set by <Icon>.
const ICON_PATHS = {
  ai: (
    <>
      <path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z" />
      <path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
    </>
  ),
  dues: (
    <>
      <path d="M3 7a2 2 0 0 1 2-2h12v4" />
      <path d="M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z" />
      <circle cx="16" cy="14.5" r="1" />
    </>
  ),
  reports: (
    <>
      <path d="M3 21h18" />
      <path d="M7 17v-6" />
      <path d="M12 17V6" />
      <path d="M17 17v-3" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M3 3l18 18" />
      <path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2" />
      <path d="M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a10.4 10.4 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
};

function Icon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

export default function LoginPage() {
  const navigate = useNavigate();

  // Mode: 'signin' | 'signup'
  const [mode, setMode] = useState('signin');

  // Sign In Form State
  const [loginUsername, setLoginUsername] = useState('owner');
  const [loginPassword, setLoginPassword] = useState('Hishab@Owner2026');

  // Sign Up Form State
  const [fullName, setFullName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Status State
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setSuccess('');
    setShowPassword(false);
  };

  // 1-Click Demo Fill
  const fillDemo = (account) => {
    setLoginUsername(account.username);
    setLoginPassword(account.password);
    setError('');
  };

  // Sign In Submission
  const handleLogin = async (e) => {
    e.preventDefault();
    if (!loginUsername.trim() || !loginPassword) {
      setError('Please provide both username and password.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setSuccess('');

      const profile = await api.login(loginUsername.trim(), loginPassword);

      // Owners and staff may sign in; each page enforces its own role rules.
      const roleName = getRoleName(profile);
      if (!isOwnerUser(profile) && roleName !== 'staff') {
        authStorage.clearAuth();
        setError(
          `User '${profile?.username}' has no recognised role${roleName ? ` ('${roleName}')` : ''}. Please contact the owner.`
        );
        return;
      }

      navigate(homePathFor(profile));
    } catch (err) {
      setError(err.message || 'Login failed. Please check your credentials or backend server status.');
    } finally {
      setLoading(false);
    }
  };

  // Sign Up Submission
  const handleRegister = async (e) => {
    e.preventDefault();
    if (!fullName.trim() || !regUsername.trim() || !regPassword) {
      setError('Full Name, Username, and Password are required.');
      return;
    }

    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (regPassword !== confirmPassword) {
      setError('Passwords do not match. Please re-enter identical passwords.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setSuccess('');

      // 1. Register user
      await api.register({
        full_name: fullName.trim(),
        username: regUsername.trim(),
        email: regEmail.trim() || null,
        password: regPassword,
      });

      setSuccess('Account created successfully! Logging you into the Owner Dashboard...');

      // 2. Automatically log in with the new credentials
      await api.login(regUsername.trim(), regPassword);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Registration failed. Please check your input.');
    } finally {
      setLoading(false);
    }
  };

  const passwordToggle = (
    <button
      type="button"
      className="input-action"
      onClick={() => setShowPassword((shown) => !shown)}
      aria-label={showPassword ? 'Hide password' : 'Show password'}
      title={showPassword ? 'Hide password' : 'Show password'}
    >
      <Icon name={showPassword ? 'eyeOff' : 'eye'} />
    </button>
  );

  return (
    <div className="auth-shell">
      {/* Brand panel */}
      <aside className="auth-aside">
        <div className="auth-brand">
          <img src="/logo.svg" alt="" className="brand-mark" width="40" height="40" />
          <span className="brand-text">
            <span className="brand-name">Hishabi</span>
            <span className="brand-tag" lang="bn">দোকানের হিসাব</span>
          </span>
        </div>

        <div className="auth-hero">
          <h2>Every sale, due and stock count in one ledger.</h2>
          <p className="auth-lead">
            Hishabi keeps a shop&apos;s daily accounts: record a sale by typing it in Bangla, see
            what each customer owes, and know when stock runs low.
          </p>

          <ul className="auth-features">
            <li>
              <span className="auth-feature-icon">
                <Icon name="ai" />
              </span>
              <div>
                <strong>AI Bangla entry</strong>
                <p className="auth-feature-desc">
                  Type <span lang="bn">&ldquo;রহিম ভাই ৫ কেজি চাল নিলেন&rdquo;</span> and check the
                  sale before it is saved.
                </p>
              </div>
            </li>
            <li>
              <span className="auth-feature-icon">
                <Icon name="dues" />
              </span>
              <div>
                <strong>Customer dues</strong>
                <p className="auth-feature-desc">
                  Credit sales and payments add up to each customer&apos;s balance.
                </p>
              </div>
            </li>
            <li>
              <span className="auth-feature-icon">
                <Icon name="reports" />
              </span>
              <div>
                <strong>Stock and reports</strong>
                <p className="auth-feature-desc">
                  Low-stock alerts, daily reports and PDF or Excel downloads.
                </p>
              </div>
            </li>
          </ul>
        </div>

        <div className="auth-aside-foot">Built with FastAPI, React and PostgreSQL.</div>
      </aside>

      {/* Form panel */}
      <main className="auth-main">
        <div className="auth-theme">
          <ThemeToggle variant="page" />
        </div>
        <div className="auth-panel">
          <div className="auth-panel-head">
            <h1>{mode === 'signin' ? 'Welcome back' : 'Create an owner account'}</h1>
            <p>
              {mode === 'signin'
                ? 'Sign in to manage your shop.'
                : 'Set up an account to manage your own shop.'}
            </p>
          </div>

          <div className="auth-tabs" role="tablist" aria-label="Sign in or create an account">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`auth-tab-btn ${mode === 'signin' ? 'active' : ''}`}
              onClick={() => switchMode('signin')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`auth-tab-btn ${mode === 'signup' ? 'active' : ''}`}
              onClick={() => switchMode('signup')}
            >
              Create account
            </button>
          </div>

          {/* Feedback Banners */}
          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}
          {success && (
            <div className="success-banner" role="status">
              {success}
            </div>
          )}

          {/* MODE: SIGN IN */}
          {mode === 'signin' && (
            <>
              <form className="auth-form" onSubmit={handleLogin}>
                <div className="form-group">
                  <label className="form-label" htmlFor="login-username">
                    Username
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    className="form-input"
                    autoComplete="username"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="e.g. owner"
                    disabled={loading}
                    autoFocus
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="login-password">
                    Password
                  </label>
                  <div className="input-with-action">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      className="form-input"
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Your password"
                      disabled={loading}
                    />
                    {passwordToggle}
                  </div>
                </div>

                <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                  {loading ? 'Signing in...' : 'Sign in'}
                </button>
              </form>

              {/* Quick 1-Click Credentials */}
              <div className="auth-divider">Demo accounts</div>
              <div className="demo-accounts">
                {DEMO_ACCOUNTS.map((account) => {
                  const selected =
                    loginUsername === account.username && loginPassword === account.password;
                  return (
                    <button
                      key={account.username}
                      type="button"
                      className={`demo-account${selected ? ' selected' : ''}`}
                      onClick={() => fillDemo(account)}
                      disabled={loading}
                      aria-pressed={selected}
                      title={`Fill in the ${account.role.toLowerCase()} account`}
                    >
                      <span className="demo-account-role">{account.role}</span>
                      <span className="demo-account-cred">
                        {account.username} / {account.password}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="auth-note">
                The owner sees everything, including the dashboard, reports and audit log. Staff
                work the counter: sales, AI entry, products, customers and suppliers.
              </p>
            </>
          )}

          {/* MODE: SIGN UP */}
          {mode === 'signup' && (
            <form className="auth-form" onSubmit={handleRegister}>
              <div className="form-group">
                <label className="form-label" htmlFor="reg-full-name">
                  Full name <span className="field-required" aria-hidden="true">*</span>
                </label>
                <input
                  id="reg-full-name"
                  type="text"
                  className="form-input"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  disabled={loading}
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-username">
                  Username <span className="field-required" aria-hidden="true">*</span>
                </label>
                <input
                  id="reg-username"
                  type="text"
                  className="form-input"
                  autoComplete="username"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  placeholder="Choose a username"
                  disabled={loading}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-email">
                  Email <span className="field-hint">(optional)</span>
                </label>
                <input
                  id="reg-email"
                  type="email"
                  className="form-input"
                  autoComplete="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="you@example.com"
                  disabled={loading}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-password">
                  Password <span className="field-required" aria-hidden="true">*</span>{' '}
                  <span className="field-hint">(at least 8 characters)</span>
                </label>
                <div className="input-with-action">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    className="form-input"
                    autoComplete="new-password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    disabled={loading}
                  />
                  {passwordToggle}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-confirm-password">
                  Confirm password <span className="field-required" aria-hidden="true">*</span>
                </label>
                <input
                  id="reg-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-input"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Type the password again"
                  disabled={loading}
                />
              </div>

              <div className="auth-info">
                New accounts get the Owner role, with access to the dashboard, reports and audit
                log.
              </div>

              <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                {loading ? 'Creating account...' : 'Create account and sign in'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
