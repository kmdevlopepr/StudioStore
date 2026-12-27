import { useEffect, useState } from 'react';
import { Database, Lock, Mail, ShieldCheck, User, X } from 'lucide-react';
import { BOOTSTRAP_ADMIN_EMAIL, type StoreUser } from '../types.ts';
import {
  getHasOwnerAccount,
  registerLocalAccount,
  signInLocalAccount,
} from '../services/storeService.ts';
import { getReadableErrorMessage } from '../utils/errors.ts';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: StoreUser) => void;
}

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [hasOwner, setHasOwner] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    getHasOwnerAccount()
      .then((exists) => {
        setHasOwner(exists);
        if (!exists) {
          setMode('register');
        }
      })
      .catch(() => setHasOwner(true));
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user =
        mode === 'signin'
          ? await signInLocalAccount(email, password)
          : await registerLocalAccount(email, password, displayName);
      onAuthenticated(user);
      setPassword('');
      onClose();
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Unable to complete sign-in.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[28px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/35 shadow-2xl overflow-hidden animate-modal-reveal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--md-outline-variant)]/25 flex items-center justify-between">
          <div>
            <h2
              id="auth-modal-title"
              className="font-display text-lg font-bold text-[var(--md-on-surface)]"
            >
              {mode === 'signin' ? 'Sign in to Studio Store' : 'Create local account'}
            </h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 inline-flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-[var(--md-primary)]" />
              Stored privately in your SQLite database
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {!hasOwner && (
            <div className="p-3.5 rounded-2xl bg-[var(--md-primary-container)]/50 text-[var(--md-on-primary-container)] text-xs leading-relaxed flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">First-time store owner setup</p>
                <p className="mt-0.5 opacity-90">
                  No owner account exists in this SQLite database yet. The first account you create will receive full admin rights (default owner email:{' '}
                  <button
                    type="button"
                    onClick={() => setEmail(BOOTSTRAP_ADMIN_EMAIL)}
                    className="underline font-semibold"
                  >
                    {BOOTSTRAP_ADMIN_EMAIL}
                  </button>
                  ).
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 p-1 rounded-full bg-[var(--md-surface-container)]">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError('');
              }}
              className={`min-h-[36px] rounded-full text-xs font-semibold transition-colors ${
                mode === 'signin'
                  ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                  : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`min-h-[36px] rounded-full text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                  : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              Create account
            </button>
          </div>

          {mode === 'register' && (
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--md-on-surface)]">Display name</span>
              <div className="relative">
                <User className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name or studio"
                  required
                  className="w-full min-h-[44px] ps-10 pe-4 rounded-2xl bg-[var(--md-surface-container)] text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 outline-none focus:ring-2 focus:ring-[var(--md-primary)]"
                />
              </div>
            </label>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--md-on-surface)]">Email address</span>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute start-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
                className="w-full min-h-[44px] ps-10 pe-4 rounded-2xl bg-[var(--md-surface-container)] text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 outline-none focus:ring-2 focus:ring-[var(--md-primary)]"
              />
            </div>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--md-on-surface)]">Password</span>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute start-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter your password'}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                minLength={mode === 'register' ? 6 : 1}
                required
                className="w-full min-h-[44px] ps-10 pe-4 rounded-2xl bg-[var(--md-surface-container)] text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 outline-none focus:ring-2 focus:ring-[var(--md-primary)]"
              />
            </div>
          </label>

          {error && (
            <p className="px-3.5 py-2.5 rounded-2xl bg-red-500/12 text-red-700 dark:text-red-300 text-xs font-medium">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] rounded-full bg-[var(--md-primary)] hover:opacity-92 text-[var(--md-on-primary)] text-sm font-semibold transition-all disabled:opacity-60"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'signin'
              ? 'Sign in'
              : hasOwner
              ? 'Create account'
              : 'Create owner account'}
          </button>

          <p className="text-[11px] text-center text-[var(--md-on-surface-variant)] leading-relaxed">
            Passwords are salted and hashed with PBKDF2-SHA-256 directly in your browser. Zero external servers or API keys required.
          </p>
        </form>
      </div>
    </div>
  );
}
