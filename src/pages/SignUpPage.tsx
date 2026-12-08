import {useState} from 'react';
import type {FormEvent} from 'react';
import {AppHeader} from '../components/AppHeader.tsx';
import {GoogleIcon} from '../components/GoogleIcon.tsx';
import {
  mapFirebaseAuthError,
  signInWithGooglePopup,
  signUpWithEmail,
} from '../lib/firebaseService.ts';
import {USER_PROFILE_LIMITS} from '../lib/validation.ts';
import type {RoutePath, UserProfile} from '../types.ts';

interface SignUpPageProps {
  user: UserProfile | null;
  onEmailSignUpSuccess: (email: string, verificationSent: boolean) => void;
  onGoogleSignUpSuccess: () => void;
  onNavigate: (path: RoutePath) => void;
}

export function SignUpPage({
  user,
  onEmailSignUpSuccess,
  onGoogleSignUpSuccess,
  onNavigate,
}: SignUpPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isEmailSubmitting, setIsEmailSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);

  const isBusy = isEmailSubmitting || isGoogleSubmitting;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (
      trimmedName.length < USER_PROFILE_LIMITS.NAME_MIN ||
      trimmedName.length > USER_PROFILE_LIMITS.NAME_MAX
    ) {
      setError('이름을 1자 이상 60자 이하로 입력해 주세요.');
      return;
    }
    if (!USER_PROFILE_LIMITS.EMAIL_PATTERN.test(trimmedEmail)) {
      setError('올바른 이메일 형식을 입력해 주세요.');
      return;
    }
    if (password.length < USER_PROFILE_LIMITS.PASSWORD_MIN) {
      setError('비밀번호는 8자 이상 입력해 주세요.');
      return;
    }
    if (password !== passwordConfirm) {
      setError('비밀번호가 서로 일치하지 않습니다.');
      return;
    }

    setIsEmailSubmitting(true);
    try {
      const {verificationSent} = await signUpWithEmail({
        name: trimmedName,
        email: trimmedEmail,
        password,
      });
      onEmailSignUpSuccess(trimmedEmail, verificationSent);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setIsEmailSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setError(null);
    setIsGoogleSubmitting(true);
    try {
      await signInWithGooglePopup();
      onGoogleSignUpSuccess();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      <AppHeader
        currentRoute="/signup"
        onNavigate={onNavigate}
        variant="wide"
        user={user}
      />

      {/* Sign-up Card */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <article className="bg-light-surface-container-lowest rounded-lg p-8 shadow-md border border-light-outline-variant/50 flex flex-col gap-6">
            <header className="flex flex-col gap-1.5 text-center">
              <h1 className="font-headline text-headline-md font-medium text-light-on-surface">
                회원가입
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                새 계정을 만들고 나만의 학습 상담을 시작하세요.
              </p>
            </header>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">이름</span>
                <input
                  type="text"
                  required
                  disabled={isBusy}
                  maxLength={USER_PROFILE_LIMITS.NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="김서연"
                  autoComplete="name"
                  className="w-full px-4 py-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-state-change disabled:opacity-60"
                />
              </label>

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
                <input
                  type="password"
                  required
                  disabled={isBusy}
                  minLength={USER_PROFILE_LIMITS.PASSWORD_MIN}
                  maxLength={USER_PROFILE_LIMITS.PASSWORD_MAX}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="8자 이상 입력하세요"
                  autoComplete="new-password"
                  className="w-full px-4 py-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-state-change disabled:opacity-60"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  비밀번호 확인
                </span>
                <input
                  type="password"
                  required
                  disabled={isBusy}
                  minLength={USER_PROFILE_LIMITS.PASSWORD_MIN}
                  maxLength={USER_PROFILE_LIMITS.PASSWORD_MAX}
                  value={passwordConfirm}
                  onChange={(e) => setPasswordConfirm(e.target.value)}
                  placeholder="비밀번호를 한 번 더 입력하세요"
                  autoComplete="new-password"
                  className="w-full px-4 py-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-state-change disabled:opacity-60"
                />
              </label>

              {error && (
                <p role="alert" className="font-body text-body-sm text-light-error text-pretty">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full inline-flex items-center justify-center px-6 py-3.5 rounded-full bg-light-primary text-light-on-primary shadow-sm hover:bg-light-primary-container hover:text-light-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors duration-state-change disabled:opacity-50 mt-2 cursor-pointer"
              >
                <span className="font-label text-label-lg whitespace-nowrap">
                  {isEmailSubmitting ? '가입 처리 중...' : '회원가입'}
                </span>
              </button>
            </form>

            {/* Divider */}
            <div className="relative flex items-center gap-3" aria-hidden="true">
              <div className="flex-1 h-px bg-light-outline-variant/70" />
              <span className="font-label text-label-sm text-light-on-surface-variant">또는</span>
              <div className="flex-1 h-px bg-light-outline-variant/70" />
            </div>

            {/* Google Sign-Up Button */}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleGoogleSignUp()}
              className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors duration-state-change disabled:opacity-50 cursor-pointer"
            >
              <GoogleIcon className="w-5 h-5 shrink-0" />
              <span className="font-label text-label-lg whitespace-nowrap">
                {isGoogleSubmitting ? 'Google 연결 중...' : 'Google 계정으로 가입하기'}
              </span>
            </button>

            <footer className="pt-4 border-t border-light-outline-variant/40 text-center">
              <p className="font-body text-body-md text-light-on-surface-variant">
                이미 계정이 있으신가요?
                <a
                  href="/login"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/login');
                  }}
                  className="font-label text-label-lg font-medium text-light-primary hover:underline ml-1.5 whitespace-nowrap"
                >
                  로그인
                </a>
              </p>
            </footer>
          </article>
        </div>
      </main>
    </div>
  );
}
