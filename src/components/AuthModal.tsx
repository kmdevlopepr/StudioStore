import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  ExternalLink,
  Fingerprint,
  Lock,
  Mail,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { BOOTSTRAP_ADMIN_EMAIL, type StoreUser } from '../types.ts';
import {
  getHasOwnerAccount,
  registerLocalAccount,
  signInLocalAccount,
  signInWithGoogleAccount,
} from '../services/storeService.ts';
import { getReadableErrorMessage } from '../utils/errors.ts';
import { isCapacitorAndroidShell, type GoogleAuthError } from '../firebase.ts';
import { getNativeSigningSha1, openNativeExternalUrl } from '../utils/nativeInstalledApps.ts';
import { useLanguage } from '../i18n.tsx';

const FIREBASE_CONSOLE_URL =
  'https://console.firebase.google.com/project/gen-lang-client-0433630960/settings/general';
const WEB_STORE_URL =
  'https://ais-pre-xxlwquuwrvf7yhsr6qnh6v-734966080533.europe-west2.run.app';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: StoreUser) => void;
  useNativeSha1?: boolean;
  onToggleNativeSha1?: (enabled: boolean) => void;
}

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
  useNativeSha1 = true,
  onToggleNativeSha1,
}: AuthModalProps) {
  const { lang } = useLanguage();
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [hasOwner, setHasOwner] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sha1FromError, setSha1FromError] = useState<string | null>(null);
  const [isCode10, setIsCode10] = useState(false);
  const [copiedSha1, setCopiedSha1] = useState(false);

  const inAndroidApk = isCapacitorAndroidShell();
  const liveApkSha1 = sha1FromError || (inAndroidApk ? getNativeSigningSha1() : null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSha1FromError(null);
    setIsCode10(false);
    setCopiedSha1(false);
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

  const isBusy = submitting || googleSubmitting;

  const handleCopySha1 = (value: string) => {
    navigator.clipboard?.writeText(value).then(() => {
      setCopiedSha1(true);
      window.setTimeout(() => setCopiedSha1(false), 1800);
    }).catch(() => {});
  };

  const handleOpenExternal = (url: string) => {
    if (inAndroidApk && openNativeExternalUrl(url)) return;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSha1FromError(null);
    setIsCode10(false);

    if (inAndroidApk && !useNativeSha1) {
      handleOpenExternal(WEB_STORE_URL);
      return;
    }

    setGoogleSubmitting(true);
    try {
      const user = await signInWithGoogleAccount({ useNativeSha1 });
      onAuthenticated(user);
      setPassword('');
      onClose();
    } catch (err) {
      const authErr = err as GoogleAuthError;
      if (authErr?.sha1) setSha1FromError(authErr.sha1);
      const rawMsg = getReadableErrorMessage(err, 'Unable to sign in with Google.');
      if (authErr?.code === 10 || rawMsg.includes('code 10') || rawMsg.includes('SHA-1')) {
        setIsCode10(true);
      }
      setError(rawMsg);
    } finally {
      setGoogleSubmitting(false);
    }
  };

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
              {mode === 'signin' ? 'Sign in to Studio Store' : 'Create account'}
            </h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 inline-flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-[var(--md-primary)]" />
              Google Sign-In or local SQLite account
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
          {!hasOwner && (
            <div className="p-3.5 rounded-2xl bg-[var(--md-primary-container)]/50 text-[var(--md-on-primary-container)] text-xs leading-relaxed flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">First-time store owner setup</p>
                <p className="mt-0.5 opacity-90">
                  No owner account exists in this SQLite database yet. The first account you sign in with will receive full admin rights (default owner email:{' '}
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
                : inAndroidApk && !useNativeSha1
                ? lang === 'ar'
                  ? 'فتح تسجيل الدخول بـ Google في المتصفح'
                  : 'Sign in with Google in browser'
                : lang === 'ar'
                ? 'المتابعة باستخدام Google'
                : 'Continue with Google'}
            </span>
          </button>

          {/* Toggle SHA-1 fingerprint check inside Android APK (or always accessible when code 10 occurs) */}
          {(inAndroidApk || isCode10) && (
            <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/35 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex items-center gap-2">
                  <Fingerprint className="w-4 h-4 shrink-0 text-[var(--md-primary)]" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--md-on-surface)]">
                      APK SHA-1 fingerprint check
                    </p>
                    <p className="text-[11px] text-[var(--md-on-surface-variant)] leading-snug">
                      {useNativeSha1
                        ? 'ON: uses native Android Google Sign-In.'
                        : 'OFF: skips native picker to avoid code 10.'}
                    </p>
                  </div>
                </div>
                {onToggleNativeSha1 && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={useNativeSha1}
                    aria-label="Toggle APK SHA-1 fingerprint check"
                    onClick={() => {
                      onToggleNativeSha1(!useNativeSha1);
                      setError('');
                      setIsCode10(false);
                    }}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                      useNativeSha1 ? 'bg-[#D91E18]' : 'bg-slate-400 dark:bg-white/20'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        useNativeSha1 ? 'start-[22px]' : 'start-0.5'
                      }`}
                    />
                  </button>
                )}
              </div>

              {useNativeSha1 && (liveApkSha1 || isCode10) && (
                <div className="space-y-2 pt-2 border-t border-[var(--md-outline-variant)]/25">
                  {liveApkSha1 && (
                    <div className="flex items-center gap-2">
                      <code className="flex-1 min-w-0 truncate rounded-xl bg-[var(--md-surface-container-highest)] px-2.5 py-1.5 font-mono text-[10.5px] text-[var(--md-on-surface)]">
                        {liveApkSha1}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopySha1(liveApkSha1)}
                        className="min-h-[30px] shrink-0 px-2.5 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        {copiedSha1 ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedSha1 ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenExternal(FIREBASE_CONSOLE_URL)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D91E18] dark:text-[#FF8A85] hover:underline"
                    >
                      Register SHA-1 in Firebase Console
                      <ExternalLink className="w-3 h-3" />
                    </button>
                    {isCode10 && onToggleNativeSha1 && (
                      <button
                        type="button"
                        onClick={() => {
                          onToggleNativeSha1(false);
                          setError('');
                          setIsCode10(false);
                        }}
                        className="text-[11px] font-semibold text-[var(--md-on-surface-variant)] underline"
                      >
                        Turn off check
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center gap-3 text-[11px] font-medium text-[var(--md-on-surface-variant)]">
            <span className="h-px flex-1 bg-[var(--md-outline-variant)]/35" />
            <span>or continue with email</span>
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
                Sign in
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
                    disabled={isBusy}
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
                  disabled={isBusy}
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
                  disabled={isBusy}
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
              disabled={isBusy}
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
              Google Sign-In uses Firebase Authentication; local passwords are salted and hashed with PBKDF2-SHA-256 directly in SQLite.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
