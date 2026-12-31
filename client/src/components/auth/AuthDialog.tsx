import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Loader2, LogOut, X } from 'lucide-react';
import {
  changePassword,
  fetchAuthConfig,
  forgotPassword,
  googleSignInUrl,
  login,
  resendVerification,
  resetPassword,
  signup,
  updateProfile,
  verifyEmail,
} from '@/api/auth';
import { ApiError, describeApiError, type ApiErrorContext } from '@/api/client';
import { useAuthStore, type AuthDialogMode, type AuthNoticeTone } from '@/store/useAuthStore';
import {
  changePasswordFormSchema,
  firstNameOf,
  forgotPasswordFormSchema,
  loginFormSchema,
  profileFormSchema,
  resetPasswordFormSchema,
  signupFormSchema,
} from '@/types/auth';
import { useHistoryStore } from '@/store/useHistoryStore';
import { TRACK_IDS, type TrackId } from '@/types/tracks';
import { withFilterTween } from '@/lib/motion';
import { cn } from '@/lib/utils';

const TRACK_LABELS: Record<TrackId, { title: string; hint: string }> = {
  NEET_UG: { title: 'UG', hint: 'MBBS · physiology & core concepts' },
  NEET_PG: { title: 'PG', hint: 'NEET-PG · clinical vault' },
};

const ROLE_LABELS: Record<string, string> = { student: 'Student', mentor: 'Mentor', admin: 'Admin' };

const HEADINGS: Record<AuthDialogMode, { title: string; subtitle: string; label: string }> = {
  signup: { title: 'Create your student account', subtitle: 'Save your progress and pick up where you left off.', label: 'Create your account' },
  login: { title: 'Welcome back', subtitle: 'Sign in to continue your revision.', label: 'Sign in' },
  forgot: { title: 'Reset your password', subtitle: 'Enter your email and we will send you a reset link.', label: 'Reset your password' },
  reset: { title: 'Choose a new password', subtitle: 'This signs you out on every device.', label: 'Choose a new password' },
  verify: { title: 'Verify your email', subtitle: 'Confirming your email address.', label: 'Verify your email' },
  account: { title: 'Your account', subtitle: 'Profile, verification and password.', label: 'Your account' },
};

type FieldName = 'displayName' | 'email' | 'password' | 'confirmPassword' | 'currentPassword' | 'newPassword';
type FieldErrors = Partial<Record<FieldName | 'form', string>>;
const FIELD_NAMES: FieldName[] = ['displayName', 'email', 'password', 'confirmPassword', 'currentPassword', 'newPassword'];

const inputClass =
  'h-11 w-full rounded-xl border border-slate-200/90 bg-white/80 px-3.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-sm transition-colors focus:border-[#4285F4]/50 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/25 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-slate-100 dark:placeholder:text-slate-500';

const labelClass = 'mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300';
const linkClass =
  'font-medium text-[#4285F4] hover:underline focus-visible:outline-none focus-visible:underline disabled:opacity-60';

const friendlyError = (error: unknown, context: ApiErrorContext = 'auth'): string =>
  describeApiError(error, context);

/** Maps server field-level validation details onto the form when present. */
const serverFieldErrors = (error: unknown): FieldErrors | null => {
  if (!(error instanceof ApiError) || error.fieldErrors.length === 0) return null;
  const next: FieldErrors = {};
  for (const detail of error.fieldErrors) {
    const key = detail.path.split('.').pop() ?? '';
    if ((FIELD_NAMES as string[]).includes(key) && !next[key as FieldName]) {
      next[key as FieldName] = detail.message;
    }
  }
  return Object.keys(next).length > 0 ? next : null;
};

function Banner({ tone, children }: { tone: AuthNoticeTone; children: string }): JSX.Element {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-xl px-3 py-2 text-sm',
        tone === 'error' && 'bg-rose-500/10 text-rose-600 dark:text-rose-300',
        tone === 'success' && 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        tone === 'info' && 'bg-[#4285F4]/10 text-slate-700 dark:text-slate-200',
      )}
    >
      {children}
    </p>
  );
}

interface TextFieldProps {
  id: string;
  label: string;
  type?: 'text' | 'email' | 'password';
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  placeholder?: string;
  maxLength?: number;
  error?: string;
}

function TextField({ id, label, type = 'text', value, onChange, autoComplete, placeholder, maxLength, error }: TextFieldProps): JSX.Element {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        className={inputClass}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-rose-500">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function GoogleMark(): JSX.Element {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.3-2.1 3.7-5.2 3.7-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.8-5l-3.9 3C3.3 21.3 7.3 24 12 24z" />
      <path fill="#FBBC05" d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4l-3.9-3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l3.9-3z" />
      <path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l3.9 3c.9-2.8 3.6-4.9 6.8-4.9z" />
    </svg>
  );
}

function TrackPicker({
  value,
  onChange,
  legend,
}: {
  value: TrackId;
  onChange: (track: TrackId) => void;
  legend: string;
}): JSX.Element {
  return (
    <fieldset>
      <legend className="mb-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">{legend}</legend>
      <div className="grid grid-cols-2 gap-2">
        {TRACK_IDS.map((track) => (
          <button
            key={track}
            type="button"
            onClick={() => onChange(track)}
            aria-pressed={value === track}
            className={cn(
              'rounded-xl border px-3 py-2 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4]/40',
              value === track
                ? 'border-[#4285F4]/60 bg-[#4285F4]/10 text-slate-900 dark:text-white'
                : 'border-slate-200/90 bg-white/60 text-slate-600 hover:border-slate-300 dark:border-white/[0.12] dark:bg-white/[0.05] dark:text-slate-300',
            )}
          >
            <span className="block text-sm font-semibold">{TRACK_LABELS[track].title}</span>
            <span className="block text-[11px] leading-snug opacity-70">{TRACK_LABELS[track].hint}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Cached across opens so the Google button does not flicker in and out. */
let googleEnabledCache: boolean | null = null;

/**
 * AuthDialog — signup, sign-in, password reset, email verification and the
 * signed-in account view, in one premium-minimal modal. Validates with the
 * same rules as the API and surfaces field-level errors, including the
 * server's. The session itself lives in `useAuthStore` (memory only).
 */
export function AuthDialog(): JSX.Element {
  const open = useAuthStore((state) => state.dialogOpen);
  const mode = useAuthStore((state) => state.dialogMode);
  const user = useAuthStore((state) => state.user);
  const pendingToken = useAuthStore((state) => state.pendingToken);
  const notice = useAuthStore((state) => state.notice);
  const noticeTone = useAuthStore((state) => state.noticeTone);
  const openDialog = useAuthStore((state) => state.openDialog);
  const closeDialog = useAuthStore((state) => state.closeDialog);
  const setSession = useAuthStore((state) => state.setSession);
  const updateUser = useAuthStore((state) => state.updateUser);
  const ids = {
    name: useId(),
    email: useId(),
    password: useId(),
    confirm: useId(),
    current: useId(),
    next: useId(),
  };
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const attemptedVerifyRef = useRef<string | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [trackFocus, setTrackFocus] = useState<TrackId>('NEET_PG');
  const [profileName, setProfileName] = useState('');
  const [profileTrack, setProfileTrack] = useState<TrackId>('NEET_PG');
  const [wakingHint, setWakingHint] = useState(false);
  const historyStats = useHistoryStore((state) => state.stats);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [success, setSuccess] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState<boolean>(googleEnabledCache ?? false);
  const [verifyState, setVerifyState] = useState<'idle' | 'verifying' | 'success' | 'error'>('idle');
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const busy = busyAction !== null;
  /* Signed-in students never see login/signup; signed-out never see account. */
  const effectiveMode: AuthDialogMode =
    user && (mode === 'login' || mode === 'signup') ? 'account' : !user && mode === 'account' ? 'login' : mode;
  const heading = HEADINGS[effectiveMode];

  /* Reset transient state each time the dialog opens or the mode flips. */
  useEffect(() => {
    if (open) {
      setErrors({});
      setSuccess(null);
      setPassword('');
      setConfirmPassword('');
      setCurrentPassword('');
      setNewPassword('');
      if (effectiveMode === 'verify') {
        setEmail((current) => current || user?.email || '');
        /* Never flash a previous link's result while the new one verifies. */
        if (attemptedVerifyRef.current !== pendingToken) {
          setVerifyState(pendingToken ? 'verifying' : 'idle');
          setVerifyError(null);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- user is read for prefill only
  }, [open, effectiveMode]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        closeDialog();
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      document.body.style.overflow = previousOverflow;
    };
  }, [open, closeDialog]);

  /* Focus the first field (or the primary action) when the dialog/mode appears. */
  useEffect(() => {
    if (!open) return undefined;
    const timer = window.setTimeout(() => {
      dialogRef.current?.querySelector<HTMLElement>('input, [data-autofocus]')?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, effectiveMode, verifyState]);

  /* Ask the server whether Google sign-in is offered; hide the button on any error. */
  useEffect(() => {
    if (!open || (effectiveMode !== 'login' && effectiveMode !== 'signup')) return undefined;
    let cancelled = false;
    fetchAuthConfig()
      .then((config) => {
        googleEnabledCache = config.googleEnabled;
        if (!cancelled) setGoogleEnabled(config.googleEnabled);
      })
      .catch(() => {
        if (!cancelled) setGoogleEnabled(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, effectiveMode]);

  /* Prefill the editable profile whenever the account view shows a user. */
  useEffect(() => {
    if (open && effectiveMode === 'account' && user) {
      setProfileName(user.displayName);
      setProfileTrack(user.trackFocus);
    }
  }, [open, effectiveMode, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- prefill per account open

  /* Cold-start reassurance: if a request runs long, say why instead of spinning silently. */
  useEffect(() => {
    if (!busyAction) {
      setWakingHint(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setWakingHint(true), 4000);
    return () => window.clearTimeout(timer);
  }, [busyAction]);

  /* Email-link verification runs automatically, exactly once per token. */
  useEffect(() => {
    if (!open || effectiveMode !== 'verify' || !pendingToken) return;
    if (attemptedVerifyRef.current === pendingToken) return;
    attemptedVerifyRef.current = pendingToken;
    setVerifyState('verifying');
    setVerifyError(null);
    void (async (): Promise<void> => {
      try {
        await verifyEmail(pendingToken);
        setVerifyState('success');
        /* Refresh so a signed-in profile picks up the verified flag. */
        if (useAuthStore.getState().user) void useAuthStore.getState().refresh();
      } catch (error) {
        setVerifyState('error');
        setVerifyError(friendlyError(error));
      }
    })();
  }, [open, effectiveMode, pendingToken]);

  const applyFieldErrors = (issues: { path: (string | number)[]; message: string }[]): void => {
    const next: FieldErrors = {};
    for (const issue of issues) {
      const key = issue.path[0];
      if (typeof key === 'string' && (FIELD_NAMES as string[]).includes(key) && !next[key as FieldName]) {
        next[key as FieldName] = issue.message;
      }
    }
    setErrors(next);
  };

  const onAuthSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    setErrors({});
    setSuccess(null);

    if (effectiveMode === 'signup') {
      const parsed = signupFormSchema.safeParse({ displayName, email, password, trackFocus });
      if (!parsed.success) return applyFieldErrors(parsed.error.issues);
      setBusyAction('submit');
      try {
        const session = await signup(parsed.data);
        setDisplayName('');
        setPassword('');
        if (session.user.emailVerified) {
          setSession(session);
        } else {
          setSession(session, { closeDialog: false });
          openDialog('account', {
            notice: `We sent a verification email to ${session.user.email}. Tap the link there to verify your account.`,
          });
        }
      } catch (error) {
        setErrors(serverFieldErrors(error) ?? { form: friendlyError(error, 'signup') });
      } finally {
        setBusyAction(null);
      }
      return;
    }

    const parsed = loginFormSchema.safeParse({ email, password });
    if (!parsed.success) return applyFieldErrors(parsed.error.issues);
    setBusyAction('submit');
    try {
      const session = await login(parsed.data);
      setPassword('');
      setSession(session);
    } catch (error) {
      setErrors(serverFieldErrors(error) ?? { form: friendlyError(error, 'login') });
    } finally {
      setBusyAction(null);
    }
  };

  const onForgotSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    setErrors({});
    setSuccess(null);
    const parsed = forgotPasswordFormSchema.safeParse({ email });
    if (!parsed.success) return applyFieldErrors(parsed.error.issues);
    setBusyAction('submit');
    try {
      await forgotPassword(parsed.data.email);
      /* No account enumeration: the same message either way. */
      setSuccess('If an account exists for that email, a password reset link is on its way. Check your inbox.');
    } catch (error) {
      setErrors({ form: friendlyError(error) });
    } finally {
      setBusyAction(null);
    }
  };

  const onResetSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy || !pendingToken) return;
    setErrors({});
    const parsed = resetPasswordFormSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) return applyFieldErrors(parsed.error.issues);
    setBusyAction('submit');
    try {
      await resetPassword(pendingToken, parsed.data.password);
      /* All sessions were revoked server-side; start clean at sign-in. */
      useAuthStore.getState().clearSession();
      setPassword('');
      setConfirmPassword('');
      openDialog('login', { notice: 'Password reset. Sign in with your new password.', noticeTone: 'success' });
    } catch (error) {
      setErrors(serverFieldErrors(error) ?? { form: friendlyError(error) });
    } finally {
      setBusyAction(null);
    }
  };

  const onResendSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    setErrors({});
    setSuccess(null);
    const parsed = forgotPasswordFormSchema.safeParse({ email });
    if (!parsed.success) return applyFieldErrors(parsed.error.issues);
    setBusyAction('resend');
    try {
      await resendVerification(parsed.data.email);
      setSuccess('If that email needs verification, a new link is on its way. Check your inbox.');
    } catch (error) {
      setErrors({ form: friendlyError(error) });
    } finally {
      setBusyAction(null);
    }
  };

  const onAccountResend = async (): Promise<void> => {
    if (busy || !user) return;
    setErrors({});
    setSuccess(null);
    setBusyAction('resend');
    try {
      await resendVerification(user.email);
      setSuccess(`Verification email sent to ${user.email}.`);
    } catch (error) {
      setErrors({ form: friendlyError(error) });
    } finally {
      setBusyAction(null);
    }
  };

  const onChangePasswordSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    setErrors({});
    setSuccess(null);
    const parsed = changePasswordFormSchema.safeParse({ currentPassword, newPassword, confirmPassword });
    if (!parsed.success) return applyFieldErrors(parsed.error.issues);
    setBusyAction('change');
    try {
      const token = await useAuthStore.getState().ensureFreshToken();
      if (!token) {
        openDialog('login', { notice: 'Your session has expired. Sign in again to change your password.', noticeTone: 'error' });
        return;
      }
      await changePassword(token, parsed.data.currentPassword, parsed.data.newPassword);
      /* Sessions revoked server-side — sign in again with the new password. */
      useAuthStore.getState().clearSession();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      openDialog('login', { notice: 'Password changed. Sign in again with your new password.', noticeTone: 'success' });
    } catch (error) {
      setErrors({ form: friendlyError(error) });
    } finally {
      setBusyAction(null);
    }
  };

  const onProfileSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy || !user) return;
    setErrors({});
    setSuccess(null);
    const parsed = profileFormSchema.safeParse({ displayName: profileName, trackFocus: profileTrack });
    if (!parsed.success) return applyFieldErrors(parsed.error.issues);
    if (parsed.data.displayName === user.displayName && parsed.data.trackFocus === user.trackFocus) {
      setSuccess('Nothing to change — your profile is already saved.');
      return;
    }
    setBusyAction('profile');
    try {
      const token = await useAuthStore.getState().ensureFreshToken();
      if (!token) {
        openDialog('login', { notice: 'Your session has expired. Sign in again to edit your profile.', noticeTone: 'error' });
        return;
      }
      const updated = await updateProfile(token, parsed.data);
      updateUser(updated);
      setProfileName(updated.displayName);
      setProfileTrack(updated.trackFocus);
      setSuccess(`Saved, ${firstNameOf(updated.displayName)}. Your name and track are updated everywhere.`);
    } catch (error) {
      setErrors(serverFieldErrors(error) ?? { form: friendlyError(error) });
    } finally {
      setBusyAction(null);
    }
  };

  const onSignOut = async (): Promise<void> => {
    if (busy) return;
    setBusyAction('signout');
    try {
      await useAuthStore.getState().signOut();
    } finally {
      setBusyAction(null);
    }
  };

  const onSignOutEverywhere = async (): Promise<void> => {
    if (busy) return;
    setErrors({});
    setBusyAction('signout-all');
    try {
      const done = await useAuthStore.getState().signOutEverywhere();
      if (!done) setErrors({ form: 'Could not sign out everywhere. Check your connection and try again.' });
    } finally {
      setBusyAction(null);
    }
  };

  const submitButton = (label: string, action = 'submit'): JSX.Element => (
    <button type="submit" disabled={busy} className="action-primary h-11 w-full justify-center text-sm disabled:opacity-70">
      {busyAction === action ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {label}
    </button>
  );

  const googleButton = googleEnabled ? (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => window.location.assign(googleSignInUrl())}
        className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200/90 bg-white/80 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:border-slate-300 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4]/40 disabled:opacity-70 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-slate-100 dark:hover:bg-white/[0.10]"
      >
        <GoogleMark />
        Continue with Google
      </button>
      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-slate-200/90 dark:bg-white/[0.10]" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">or</span>
        <span className="h-px flex-1 bg-slate-200/90 dark:bg-white/[0.10]" />
      </div>
    </>
  ) : null;

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[8vh] sm:px-4 sm:pt-[12vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-slate-900/25 backdrop-blur-sm dark:bg-black/50"
            onClick={closeDialog}
          />
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={heading.label}
            initial={{ opacity: 0, y: 10, scale: 0.98, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={withFilterTween({ type: 'spring', stiffness: 260, damping: 24 })}
            className="glass-capsule relative w-full max-w-md rounded-3xl p-6 sm:p-7"
          >
            <button
              type="button"
              onClick={closeDialog}
              aria-label="Close"
              className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-slate-400 transition-colors hover:bg-slate-900/[0.06] hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">{heading.title}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{heading.subtitle}</p>

            <div className="mt-5 space-y-4">
              {notice ? <Banner tone={noticeTone}>{notice}</Banner> : null}
              {success ? <Banner tone="success">{success}</Banner> : null}
              {errors.form ? <Banner tone="error">{errors.form}</Banner> : null}
              {wakingHint && busy ? (
                <Banner tone="info">
                  Still working — the server may be waking up from sleep. The first request can take up to ~30
                  seconds; hang tight.
                </Banner>
              ) : null}

              {effectiveMode === 'login' || effectiveMode === 'signup' ? (
                <>
                  {googleButton}
                  <form onSubmit={(event) => void onAuthSubmit(event)} noValidate className="space-y-4">
                    {effectiveMode === 'signup' ? (
                      <TextField
                        id={ids.name}
                        label="Full name"
                        value={displayName}
                        onChange={setDisplayName}
                        autoComplete="name"
                        maxLength={80}
                        placeholder="Dr. Asha Rao"
                        error={errors.displayName}
                      />
                    ) : null}
                    <TextField
                      id={ids.email}
                      label="Email"
                      type="email"
                      value={email}
                      onChange={setEmail}
                      autoComplete="email"
                      maxLength={254}
                      placeholder="you@example.com"
                      error={errors.email}
                    />
                    <div>
                      <TextField
                        id={ids.password}
                        label="Password"
                        type="password"
                        value={password}
                        onChange={setPassword}
                        autoComplete={effectiveMode === 'signup' ? 'new-password' : 'current-password'}
                        maxLength={128}
                        placeholder={effectiveMode === 'signup' ? 'At least 8 characters, with a number' : 'Your password'}
                        error={errors.password}
                      />
                      {effectiveMode === 'login' ? (
                        <p className="mt-1.5 text-right">
                          <button type="button" disabled={busy} onClick={() => openDialog('forgot')} className={cn(linkClass, 'text-xs')}>
                            Forgot password?
                          </button>
                        </p>
                      ) : null}
                    </div>
                    {effectiveMode === 'signup' ? (
                      <TrackPicker value={trackFocus} onChange={setTrackFocus} legend="I am preparing for" />
                    ) : null}
                    {submitButton(effectiveMode === 'signup' ? 'Create account' : 'Sign in')}
                    {effectiveMode === 'signup' ? (
                      <p className="text-center text-xs text-slate-400 dark:text-slate-500">
                        We will email you a link to verify your address.
                      </p>
                    ) : null}
                  </form>
                  <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                    {effectiveMode === 'signup' ? 'Already have an account?' : 'New here?'}{' '}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openDialog(effectiveMode === 'signup' ? 'login' : 'signup')}
                      className={linkClass}
                    >
                      {effectiveMode === 'signup' ? 'Sign in' : 'Create an account'}
                    </button>
                  </p>
                </>
              ) : null}

              {effectiveMode === 'forgot' ? (
                <>
                  <form onSubmit={(event) => void onForgotSubmit(event)} noValidate className="space-y-4">
                    <TextField
                      id={ids.email}
                      label="Email"
                      type="email"
                      value={email}
                      onChange={setEmail}
                      autoComplete="email"
                      maxLength={254}
                      placeholder="you@example.com"
                      error={errors.email}
                    />
                    {submitButton('Send reset link')}
                  </form>
                  <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                    Remembered it?{' '}
                    <button type="button" disabled={busy} onClick={() => openDialog('login')} className={linkClass}>
                      Back to sign in
                    </button>
                  </p>
                </>
              ) : null}

              {effectiveMode === 'reset' ? (
                <>
                  {pendingToken ? (
                    <form onSubmit={(event) => void onResetSubmit(event)} noValidate className="space-y-4">
                      <TextField
                        id={ids.password}
                        label="New password"
                        type="password"
                        value={password}
                        onChange={setPassword}
                        autoComplete="new-password"
                        maxLength={128}
                        placeholder="At least 8 characters, with a number"
                        error={errors.password}
                      />
                      <TextField
                        id={ids.confirm}
                        label="Confirm new password"
                        type="password"
                        value={confirmPassword}
                        onChange={setConfirmPassword}
                        autoComplete="new-password"
                        maxLength={128}
                        placeholder="Repeat your new password"
                        error={errors.confirmPassword}
                      />
                      {submitButton('Reset password')}
                    </form>
                  ) : (
                    <Banner tone="error">This reset link is missing its token. Request a fresh link to continue.</Banner>
                  )}
                  <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                    <button type="button" disabled={busy} onClick={() => openDialog('forgot')} className={linkClass}>
                      Request a new reset link
                    </button>
                    {' · '}
                    <button type="button" disabled={busy} onClick={() => openDialog('login')} className={linkClass}>
                      Back to sign in
                    </button>
                  </p>
                </>
              ) : null}

              {effectiveMode === 'verify' ? (
                <>
                  {verifyState === 'verifying' ? (
                    <p role="status" className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Verifying your email…
                    </p>
                  ) : null}
                  {verifyState === 'success' ? (
                    <>
                      <p role="status" className="flex items-start gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        Your email is verified. You are all set.
                      </p>
                      <button
                        type="button"
                        data-autofocus
                        onClick={() => (user ? closeDialog() : openDialog('login'))}
                        className="action-primary h-11 w-full justify-center text-sm"
                      >
                        {user ? 'Done' : 'Sign in'}
                      </button>
                    </>
                  ) : null}
                  {verifyState === 'error' || (verifyState === 'idle' && !pendingToken) ? (
                    <>
                      <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-600 dark:text-rose-300">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        {verifyError ?? 'This verification link is invalid or has expired.'}
                      </p>
                      <form onSubmit={(event) => void onResendSubmit(event)} noValidate className="space-y-4">
                        <TextField
                          id={ids.email}
                          label="Email"
                          type="email"
                          value={email}
                          onChange={setEmail}
                          autoComplete="email"
                          maxLength={254}
                          placeholder="you@example.com"
                          error={errors.email}
                        />
                        {submitButton('Resend verification email', 'resend')}
                      </form>
                    </>
                  ) : null}
                  {!user ? (
                    <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                      <button type="button" disabled={busy} onClick={() => openDialog('login')} className={linkClass}>
                        Back to sign in
                      </button>
                    </p>
                  ) : null}
                </>
              ) : null}

              {effectiveMode === 'account' && user ? (
                <>
                  <div className="rounded-2xl border border-slate-200/80 bg-white/60 px-4 py-3 dark:border-white/[0.10] dark:bg-white/[0.05]">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{user.displayName}</p>
                    <p className="truncate text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-slate-900/[0.05] px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
                        {ROLE_LABELS[user.role] ?? user.role}
                      </span>
                      <span className="rounded-full bg-slate-900/[0.05] px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
                        {TRACK_LABELS[user.trackFocus].title} track
                      </span>
                      {user.emailVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Email verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          <AlertCircle className="h-3 w-3" aria-hidden="true" />
                          Email not verified
                        </span>
                      )}
                    </div>
                    {!user.emailVerified ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onAccountResend()}
                        className={cn(linkClass, 'mt-2.5 inline-flex items-center gap-1.5 text-xs')}
                      >
                        {busyAction === 'resend' ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                        Resend verification email
                      </button>
                    ) : null}
                  </div>

                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Saved to your account, {firstNameOf(user.displayName)}
                    {historyStats
                      ? ` · ${historyStats.mcqsAnswered} MCQs solved · ${historyStats.cardsRated} flashcards reviewed · ${historyStats.streakDays}-day streak · ${historyStats.modulesOpened} modules opened`
                      : ''}
                  </p>

                  <form onSubmit={(event) => void onProfileSubmit(event)} noValidate className="space-y-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Your name &amp; track
                    </h3>
                    <TextField
                      id={ids.name}
                      label="Full name"
                      value={profileName}
                      onChange={setProfileName}
                      autoComplete="name"
                      maxLength={80}
                      placeholder="Dr. Asha Rao"
                      error={errors.displayName}
                    />
                    <TrackPicker value={profileTrack} onChange={setProfileTrack} legend="I am preparing for" />
                    {submitButton('Save profile', 'profile')}
                  </form>

                  <form onSubmit={(event) => void onChangePasswordSubmit(event)} noValidate className="space-y-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Change password
                    </h3>
                    <TextField
                      id={ids.current}
                      label="Current password"
                      type="password"
                      value={currentPassword}
                      onChange={setCurrentPassword}
                      autoComplete="current-password"
                      maxLength={128}
                      placeholder="Your current password"
                      error={errors.currentPassword}
                    />
                    <TextField
                      id={ids.next}
                      label="New password"
                      type="password"
                      value={newPassword}
                      onChange={setNewPassword}
                      autoComplete="new-password"
                      maxLength={128}
                      placeholder="At least 8 characters, with a number"
                      error={errors.newPassword}
                    />
                    <TextField
                      id={ids.confirm}
                      label="Confirm new password"
                      type="password"
                      value={confirmPassword}
                      onChange={setConfirmPassword}
                      autoComplete="new-password"
                      maxLength={128}
                      placeholder="Repeat your new password"
                      error={errors.confirmPassword}
                    />
                    {submitButton('Change password', 'change')}
                    <p className="text-center text-xs text-slate-400 dark:text-slate-500">
                      Changing your password signs you out everywhere.
                    </p>
                  </form>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-4 dark:border-white/[0.10]">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onSignOut()}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 disabled:opacity-60 dark:text-slate-300 dark:hover:text-white"
                    >
                      {busyAction === 'signout' ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <LogOut className="h-4 w-4" aria-hidden="true" />
                      )}
                      Sign out
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onSignOutEverywhere()}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-rose-500 transition-colors hover:text-rose-600 disabled:opacity-60 dark:text-rose-300 dark:hover:text-rose-200"
                    >
                      {busyAction === 'signout-all' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                      Sign out everywhere
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export default AuthDialog;
