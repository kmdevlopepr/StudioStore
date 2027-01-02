import { useEffect, useState } from 'react';
import { Lock, Mail, User, X } from 'lucide-react';
import { type StoreUser } from '../types.ts';
import {
  registerLocalAccount,
  signInLocalAccount,
  signInWithGoogleAccount,
} from '../services/storeService.ts';
import { sendPasswordReset } from '../firebase.ts';
import { getReadableErrorMessage } from '../utils/errors.ts';
import { useLanguage } from '../i18n.tsx';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: StoreUser) => void;
}

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const { lang } = useLanguage();
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [infoNotice, setInfoNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setInfoNotice('');
  }, [open]);

  if (!open) return null;

  const isBusy = submitting || googleSubmitting;

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleSubmitting(true);
    try {
      const user = await signInWithGoogleAccount();
      onAuthenticated(user);
      setPassword('');
      onClose();
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Unable to sign in with Google.'));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim() || !email.includes('@')) {
      setError(
        lang === 'ar'
          ? 'أدخل بريدك الإلكتروني أولاً لإرسال رابط إعادة تعيين كلمة المرور.'
          : 'Enter your email address first to receive a password reset link.'
      );
      return;
    }
    setError('');
    setInfoNotice('');
    setResetLoading(true);
    try {
      await sendPasswordReset(email.trim());
      setInfoNotice(
        lang === 'ar'
          ? 'تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني. تحقق من صندوق الوارد.'
          : 'Password reset link sent! Check your email inbox.'
      );
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Could not send password reset email.'));
    } finally {
      setResetLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');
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
              {mode === 'signin'
                ? lang === 'ar'
                  ? 'تسجيل الدخول إلى ستوديو ستور'
                  : 'Sign in to Studio Store'
                : lang === 'ar'
                ? 'إنشاء حساب جديد'
                : 'Create account'}
            </h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              {lang === 'ar'
                ? 'استخدم حساب Google أو البريد الإلكتروني'
                : 'Sign in with Google or email'}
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

        <div className="p-6 space-y-4">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isBusy}
            className="w-full min-h-[46px] px-4 rounded-full bg-[var(--md-surface-container-high)] hover:bg-[var(--md-surface-container-highest)] border border-[var(--md-outline-variant)]/45 text-[var(--md-on-surface)] text-sm font-semibold flex items-center justify-center gap-3 transition-colors disabled:opacity-60"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>
              {googleSubmitting
                ? lang === 'ar'
                  ? 'جارٍ الاتصال بـ Google...'
                  : 'Connecting to Google...'
                : lang === 'ar'
                ? 'المتابعة باستخدام Google'
                : 'Continue with Google'}
            </span>
          </button>

          <div className="flex items-center gap-3 text-[11px] font-medium text-[var(--md-on-surface-variant)]">
            <span className="h-px flex-1 bg-[var(--md-outline-variant)]/35" />
            <span>
              {lang === 'ar' ? 'أو المتابعة بالبريد الإلكتروني' : 'or continue with email'}
            </span>
            <span className="h-px flex-1 bg-[var(--md-outline-variant)]/35" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 p-1 rounded-full bg-[var(--md-surface-container)]">
              <button
                type="button"
                disabled={isBusy}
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
                {lang === 'ar' ? 'تسجيل الدخول' : 'Sign in'}
              </button>
              <button
                type="button"
                disabled={isBusy}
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
                {lang === 'ar' ? 'إنشاء حساب' : 'Create account'}
              </button>
            </div>

            {mode === 'register' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--md-on-surface)]">
                  {lang === 'ar' ? 'الاسم المعروض' : 'Display name'}
                </span>
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute start-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={lang === 'ar' ? 'اسمك أو الاستوديو' : 'Your name or studio'}
                    disabled={isBusy}
                    required
                    className="w-full min-h-[44px] ps-10 pe-4 rounded-2xl bg-[var(--md-surface-container)] text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 outline-none focus:ring-2 focus:ring-[var(--md-primary)]"
                  />
                </div>
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--md-on-surface)]">
                {lang === 'ar' ? 'البريد الإلكتروني' : 'Email address'}
              </span>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  disabled={isBusy}
                  required
                  className="w-full min-h-[44px] ps-10 pe-4 rounded-2xl bg-[var(--md-surface-container)] text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 outline-none focus:ring-2 focus:ring-[var(--md-primary)]"
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--md-on-surface)]">
                {lang === 'ar' ? 'كلمة المرور' : 'Password'}
              </span>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'register'
                      ? lang === 'ar'
                        ? '6 أحرف على الأقل'
                        : 'Minimum 6 characters'
                      : lang === 'ar'
                      ? 'أدخل كلمة المرور'
                      : 'Enter your password'
                  }
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  minLength={mode === 'register' ? 6 : 1}
                  disabled={isBusy}
                  required
                  className="w-full min-h-[44px] ps-10 pe-4 rounded-2xl bg-[var(--md-surface-container)] text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 outline-none focus:ring-2 focus:ring-[var(--md-primary)]"
                />
              </div>
              {mode === 'signin' && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={isBusy || resetLoading}
                    onClick={handleForgotPassword}
                    className="text-xs font-medium text-[var(--md-primary)] hover:underline disabled:opacity-50"
                  >
                    {resetLoading
                      ? lang === 'ar'
                        ? 'جارٍ الإرسال...'
                        : 'Sending...'
                      : lang === 'ar'
                      ? 'هل نسيت كلمة المرور؟'
                      : 'Forgot password?'}
                  </button>
                </div>
              )}
            </label>

            {infoNotice && (
              <p className="px-3.5 py-2.5 rounded-2xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                {infoNotice}
              </p>
            )}

            {error && (
              <p className="px-3.5 py-2.5 rounded-2xl bg-red-500/12 text-red-700 dark:text-red-300 text-xs font-medium">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full min-h-[46px] rounded-full bg-[var(--md-primary)] hover:opacity-92 text-[var(--md-on-primary)] text-sm font-semibold transition-all disabled:opacity-60"
            >
              {submitting
                ? lang === 'ar'
                  ? 'يرجى الانتظار...'
                  : 'Please wait...'
                : mode === 'signin'
                ? lang === 'ar'
                  ? 'تسجيل الدخول'
                  : 'Sign in'
                : lang === 'ar'
                ? 'إنشاء حساب'
                : 'Create account'}
            </button>

            <p className="text-[11px] text-center text-[var(--md-on-surface-variant)] leading-relaxed">
              {lang === 'ar'
                ? 'سجّل الدخول باستخدام Google أو بالبريد الإلكتروني لحفظ مكتبتك ومكافآت الألماس.'
                : 'Sign in with Google or email to sync your library and Diamonds rewards.'}
            </p>
            <div className="flex items-center justify-center gap-3 text-[11px] text-[var(--md-on-surface-variant)]">
              <a
                href="./privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-[var(--md-primary)]"
              >
                {lang === 'ar' ? 'سياسة الخصوصية' : 'Privacy Policy'}
              </a>
              <span aria-hidden="true">·</span>
              <a
                href="./terms.html"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-[var(--md-primary)]"
              >
                {lang === 'ar' ? 'شروط الخدمة' : 'Terms of Service'}
              </a>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
