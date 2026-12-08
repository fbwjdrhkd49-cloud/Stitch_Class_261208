import {useEffect, useState} from 'react';
import type {FormEvent} from 'react';
import {AppHeader} from '../components/AppHeader.tsx';
import {GoogleIcon} from '../components/GoogleIcon.tsx';
import {
  mapFirebaseAuthError,
  signInWithEmail,
  signInWithGooglePopup,
} from '../lib/firebaseService.ts';
import {USER_PROFILE_LIMITS} from '../lib/validation.ts';
import type {LoginNotice, RoutePath, UserProfile} from '../types.ts';

interface LoginPageProps {
  user: UserProfile | null;
  notice: LoginNotice | null;
  onClearNotice: () => void;
  onAuthComplete: () => void;
  onNavigate: (path: RoutePath) => void;
}

export function LoginPage({
  user,
  notice,
  onClearNotice,
  onAuthComplete,
  onNavigate,
}: LoginPageProps) {
  const [email, setEmail] = useState(notice?.email ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isEmailSubmitting, setIsEmailSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);

  const isBusy = isEmailSubmitting || isGoogleSubmitting;

  useEffect(() => {
    if (notice?.email) {
      setEmail(notice.email);
    }
  }, [notice]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    onClearNotice();

    const trimmedEmail = email.trim();
    if (!USER_PROFILE_LIMITS.EMAIL_PATTERN.test(trimmedEmail)) {
      setError('올바른 이메일 형식을 입력해 주세요.');
      return;
    }
    if (!password) {
      setError('비밀번호를 입력해 주세요.');
      return;
    }

    setIsEmailSubmitting(true);
    try {
      await signInWithEmail({email: trimmedEmail, password});
      onAuthComplete();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setIsEmailSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    onClearNotice();
    setIsGoogleSubmitting(true);
    try {
      await signInWithGooglePopup();
      onAuthComplete();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      <AppHeader
        currentRoute="/login"
        onNavigate={onNavigate}
        variant="wide"
        user={user}
      />

      {/* Auth Card */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <article className="bg-light-surface-container-lowest rounded-lg p-8 shadow-md border border-light-outline-variant/50 flex flex-col gap-6">
            <header className="flex flex-col gap-1.5 text-center">
              <h1 className="font-headline text-headline-md font-medium text-light-on-surface">
                로그인
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                계정에 로그인하고 학습 상담을 이어가세요.
              </p>
            </header>

            {notice && (
              <div
                role="status"
                className="rounded-md bg-light-surface-variant text-light-primary px-4 py-3 flex items-start gap-2.5 border border-light-outline-variant"
              >
                <span
                  className="material-symbols-outlined text-title-md shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  check_circle
                </span>
                <span className="font-body text-body-sm text-pretty">{notice.message}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">이메일</span>
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined absolute left-3.5 text-light-on-surface-variant text-title-md pointer-events-none"
                  >
                    mail
                  </span>
                  <input
                    type="email"
                    required
                    disabled={isBusy}
                    maxLength={USER_PROFILE_LIMITS.EMAIL_MAX}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@study.kr"
                    inputMode="email"
                    autoComplete="email"
                    className="w-full pl-11 pr-4 py-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-state-change disabled:opacity-60"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">비밀번호</span>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    disabled={isBusy}
                    maxLength={USER_PROFILE_LIMITS.PASSWORD_MAX}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="비밀번호를 입력하세요"
                    autoComplete="current-password"
                    className="w-full pl-4 pr-11 py-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-state-change disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                    className="absolute right-3 p-1 text-light-on-surface-variant hover:text-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded-sm cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </label>

              {error && (
                <p role="alert" className="font-body text-body-sm text-light-error text-pretty">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full inline-flex items-center justify-center px-6 py-3.5 rounded-full bg-light-primary text-light-on-primary shadow-sm hover:bg-light-primary-container hover:text-light-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors duration-state-change disabled:opacity-50 mt-1 cursor-pointer"
              >
                <span className="font-label text-label-lg whitespace-nowrap">
                  {isEmailSubmitting ? '로그인 중...' : '로그인'}
                </span>
              </button>
            </form>

            {/* Divider */}
            <div className="relative flex items-center gap-3" aria-hidden="true">
              <div className="flex-1 h-px bg-light-outline-variant/70" />
              <span className="font-label text-label-sm text-light-on-surface-variant">또는</span>
              <div className="flex-1 h-px bg-light-outline-variant/70" />
            </div>

            {/* Google Sign-In Button */}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleGoogleLogin()}
              className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors duration-state-change disabled:opacity-50 cursor-pointer"
            >
              <GoogleIcon className="w-5 h-5 shrink-0" />
              <span className="font-label text-label-lg whitespace-nowrap">
                {isGoogleSubmitting ? 'Google 연결 중...' : 'Google 계정으로 로그인'}
              </span>
            </button>

            <footer className="pt-4 border-t border-light-outline-variant/40 text-center">
              <p className="font-body text-body-md text-light-on-surface-variant">
                아직 계정이 없으신가요?
                <a
                  href="/signup"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/signup');
                  }}
                  className="font-label text-label-lg font-medium text-light-primary hover:underline ml-1.5 whitespace-nowrap"
                >
                  회원가입
                </a>
              </p>
            </footer>
          </article>
        </div>
      </main>
    </div>
  );
}
