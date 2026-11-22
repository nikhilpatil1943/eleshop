import React, { useState } from 'react';
import { X, ShieldCheck, UserPlus, LogIn, Lock } from 'lucide-react';
import { useAuth, useConfig } from '../../contexts/AppContexts';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: 'login' | 'register' | 'claim_owner';
  onSuccess?: (role: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  defaultTab = 'login',
  onSuccess,
}) => {
  const { needsOwnerSetup, login, register, bootstrapOwner } = useAuth();
  const { config } = useConfig();

  const initialTab = needsOwnerSetup && defaultTab !== 'register' ? 'claim_owner' : defaultTab;
  const [tab, setTab] = useState<'login' | 'register' | 'claim_owner'>(initialTab);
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
      let user;
      if (tab === 'claim_owner') {
        user = await bootstrapOwner({ name, email, password, phone: phone || undefined });
      } else if (tab === 'register') {
        user = await register({ name, email, password, phone: phone || undefined });
      } else {
        user = await login(email, password);
      }
      onSuccess?.(user.role);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            {config?.logoMarkUrl && (
              <img src={config.logoMarkUrl} alt={config.businessName} className="w-7 h-7" />
            )}
            <div>
              <h2 className="text-base font-display font-bold text-slate-900">
                {tab === 'claim_owner'
                  ? 'First-Run Owner & Admin Setup'
                  : tab === 'register'
                  ? 'Create Customer Account'
                  : 'Sign In'}
              </h2>
              <p className="text-xs text-slate-500">
                {config?.businessName || 'Sarwadnya Computer'} · Email & Password
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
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
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md transition-colors whitespace-nowrap ${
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
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md transition-colors whitespace-nowrap ${
                tab === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Customer Sign Up
            </button>
            {needsOwnerSetup && (
              <button
                type="button"
                onClick={() => {
                  setTab('claim_owner');
                  setError(null);
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md transition-colors whitespace-nowrap ${
                  tab === 'claim_owner'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Claim Owner
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {tab === 'claim_owner' && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1">
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-blue-800" />
                One-Time Secure Owner Bootstrap
              </p>
              <p>
                No permanent plaintext admin password is stored in this codebase. Choose your email and
                strong password now to claim the Owner &amp; Super-Admin account for Shop Portal and Platform
                settings.
              </p>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          {(tab === 'register' || tab === 'claim_owner') && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tab === 'claim_owner' ? 'e.g. Nikhil Patil (Owner)' : 'e.g. Rajesh Sharma'}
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

          {(tab === 'register' || tab === 'claim_owner') && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone Number (Optional)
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
              Password {tab !== 'login' && '(min 8 characters)'}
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
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors"
          >
            {submitting
              ? 'Verifying...'
              : tab === 'claim_owner'
              ? 'Create Owner & Super-Admin Account'
              : tab === 'register'
              ? 'Create Customer Account'
              : 'Sign In'}
          </button>

          <p className="text-[11px] text-slate-500 text-center">
            Passwords are salted and hashed with scrypt on the server. Sessions use signed JWT tokens and
            HttpOnly cookies.
          </p>
        </form>
      </div>
    </div>
  );
};
