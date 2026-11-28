import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Lock, LogIn, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useAuth, useConfig } from '../../contexts/AppContexts';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: 'login' | 'register';
  onSuccess?: (role: string) => void;
}

/**
 * Customer-only Sign In / Sign Up modal for the public storefront (/).
 * Intentionally contains ZERO staff, admin, or owner-claim options.
 */
export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  defaultTab = 'login',
  onSuccess,
}) => {
  const { login, register } = useAuth();
  const { config } = useConfig();

  const [tab, setTab] = useState<'login' | 'register'>(defaultTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user =
        tab === 'register'
          ? await register({ name, email, password, phone: phone || undefined })
          : await login(email, password);
      onSuccess?.(user.role);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            {config?.logoMarkUrl && (
              <img src={config.logoMarkUrl} alt={config.businessName} className="w-7 h-7" />
            )}
            <div>
              <h2 className="text-base font-display font-bold text-slate-900">
                {tab === 'register' ? 'Create Customer Account' : 'Customer Sign In'}
              </h2>
              <p className="text-xs text-slate-500">
                {config?.businessName || 'Sarwadnya Computer'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 sc-touch-target flex items-center justify-center"
            aria-label="Close sign in dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-md transition-colors whitespace-nowrap ${
                tab === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-md transition-colors whitespace-nowrap ${
                tab === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Create Account
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          {tab === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rajesh Deshmukh"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:border-blue-700 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:border-blue-700 focus:outline-none"
            />
          </div>

          {tab === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mobile Number (Optional)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:border-blue-700 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Password {tab === 'register' && '(min 8 characters)'}
            </label>
            <input
              type="password"
              required
              minLength={tab === 'login' ? 1 : 8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:border-blue-700 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 text-sm font-semibold sc-btn-primary disabled:opacity-60"
          >
            {submitting ? 'Verifying...' : tab === 'register' ? 'Create Account' : 'Sign In'}
          </button>

          <p className="text-[11px] text-slate-500 text-center">
            Secure password sign-in with encrypted session cookies.
          </p>
        </form>
      </div>
    </div>
  );
};

interface PortalLoginScreenProps {
  portalType: 'shop' | 'admin';
  onBackToStorefront: () => void;
}

/**
 * Dedicated private sign-in screen rendered exclusively at /shop and /admin.
 * Supports email or username + password, and one-time first-run Super Admin setup when no owner exists.
 */
export const PortalLoginScreen: React.FC<PortalLoginScreenProps> = ({
  portalType,
  onBackToStorefront,
}) => {
  const { user, needsOwnerSetup, login, bootstrapOwner, logout } = useAuth();
  const { config } = useConfig();

  const [mode, setMode] = useState<'login' | 'claim'>(needsOwnerSetup ? 'claim' : 'login');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isInsufficientRole = Boolean(
    user &&
      ((portalType === 'admin' && user.role !== 'super_admin') ||
        (portalType === 'shop' && user.role === 'customer'))
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'claim' && needsOwnerSetup) {
        await bootstrapOwner({
          name,
          username: username.trim() || undefined,
          email: identifier,
          password,
        });
      } else {
        await login(identifier, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="bg-[#102A43] text-white px-6 py-5 space-y-1">
          <div className="flex items-center gap-2.5">
            {config?.logoMarkUrl && (
              <img src={config.logoMarkUrl} alt={config.businessName} className="w-7 h-7" />
            )}
            <span className="text-xs font-mono uppercase tracking-wider text-sky-300">
              {portalType === 'admin' ? 'Restricted · /admin' : 'Restricted · /shop'}
            </span>
          </div>
          <h1 className="text-lg font-display font-bold">
            {portalType === 'admin' ? 'Super Admin Configuration Console' : 'Shop Operations Portal'}
          </h1>
          <p className="text-xs text-slate-300">
            {config?.businessName || 'Sarwadnya Computer'} · Authorized personnel only
          </p>
        </div>

        <div className="p-6 space-y-4">
          {isInsufficientRole && user && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
              <p className="font-semibold">
                Signed in as {user.name} ({user.role}), which does not have access to this portal.
              </p>
              <button
                type="button"
                onClick={logout}
                className="px-3 py-1.5 bg-slate-900 text-white rounded-md font-semibold"
              >
                Sign Out &amp; Switch Account
              </button>
            </div>
          )}

          {needsOwnerSetup && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setMode('claim');
                  setError(null);
                }}
                className={`flex-1 py-2 rounded-md flex items-center justify-center gap-1.5 ${
                  mode === 'claim' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                First-Run Setup
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 py-2 rounded-md flex items-center justify-center gap-1.5 ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                Existing Account
              </button>
            </div>
          )}

          {mode === 'claim' && needsOwnerSetup && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1">
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#1B4F9C]" />
                One-Time Super Admin Claim
              </p>
              <p>
                No Super Admin exists yet. Create your initial administrator account now (or set
                ADMIN_EMAIL / ADMIN_PASSWORD in .env). This option locks permanently once claimed.
              </p>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'claim' && needsOwnerSetup && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Store Owner"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Username (Optional)
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. superadmin"
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {mode === 'claim' ? 'Admin Email Address' : 'Email Address or Username'}
              </label>
              <input
                type={mode === 'claim' ? 'email' : 'text'}
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={mode === 'claim' ? 'admin@sarwadnyacomputer.in' : 'admin or email@example.com'}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password {mode === 'claim' && '(min 8 characters)'}
              </label>
              <input
                type="password"
                required
                minLength={mode === 'claim' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#102A43] hover:bg-[#1B4F9C] rounded-lg transition-colors disabled:opacity-60"
            >
              {submitting
                ? 'Authenticating...'
                : mode === 'claim' && needsOwnerSetup
                ? 'Create Super Admin Account'
                : 'Sign In to Portal'}
            </button>
          </form>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={onBackToStorefront}
              className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Storefront
            </button>
            <span className="text-slate-400 font-mono">RBAC Protected</span>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Mandatory password rotation screen shown whenever a staff member logs in
 * with a temporary password (mustChangePassword === true).
 */
export const ForcePasswordChangeScreen: React.FC = () => {
  const { user, changePassword, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="bg-[#102A43] text-white px-6 py-5 space-y-1">
          <p className="text-xs font-mono text-amber-300 flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5" />
            Password Update Required
          </p>
          <h1 className="text-lg font-display font-bold">Set Your Permanent Password</h1>
          <p className="text-xs text-slate-300">
            Signed in as {user?.name} ({user?.email}). You must replace your temporary password before
            continuing.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Temporary / Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              New Password (min 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#102A43] hover:bg-[#1B4F9C] rounded-lg disabled:opacity-60"
          >
            {submitting ? 'Updating Password...' : 'Save New Password & Continue'}
          </button>

          <button
            type="button"
            onClick={logout}
            className="w-full py-2 text-xs text-slate-500 hover:text-slate-800"
          >
            Sign Out
          </button>
        </form>
      </div>
    </div>
  );
};
