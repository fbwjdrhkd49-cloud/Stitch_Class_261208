import {useEffect, useRef, useState} from 'react';
import type {FormEvent} from 'react';
import type {User as FirebaseUser} from 'firebase/auth';
import {AppHeader} from '../components/AppHeader.tsx';
import {
  deleteUserAccount,
  hasPasswordProvider,
  mapFirebaseAuthError,
  resendVerificationEmail,
  updateUserAccount,
} from '../lib/firebaseService.ts';
import {USER_PROFILE_LIMITS} from '../lib/validation.ts';
import type {RoutePath, UserProfile} from '../types.ts';

interface AccountManagementPageProps {
  firebaseUser: FirebaseUser | null;
  user: UserProfile | null;
  guestProfile: {name: string; email: string};
  onUpdateGuestProfile: (profile: {name: string; email: string}) => void;
  onUserUpdated: (user: UserProfile) => void;
  onRefreshVerification: () => Promise<boolean>;
  onLogout: () => void;
  onAccountDeleted: () => void;
  onNavigate: (path: RoutePath) => void;
}

export function AccountManagementPage({
  firebaseUser,
  user,
  guestProfile,
  onUpdateGuestProfile,
  onUserUpdated,
  onRefreshVerification,
  onLogout,
  onAccountDeleted,
  onNavigate,
}: AccountManagementPageProps) {
  const [name, setName] = useState(user?.name ?? guestProfile.name);
  const [email, setEmail] = useState(user?.email ?? guestProfile.email);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [isResending, setIsResending] = useState(false);
  const [isCheckingVerify, setIsCheckingVerify] = useState(false);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [needsReauthPassword, setNeedsReauthPassword] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteModalError, setDeleteModalError] = useState<string | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  const isPasswordAccount = !firebaseUser || hasPasswordProvider(firebaseUser);
  const isGoogleOnly = Boolean(firebaseUser && !hasPasswordProvider(firebaseUser));

  useEffect(() => {
    setName(user?.name ?? guestProfile.name);
    setEmail(user?.email ?? guestProfile.email);
  }, [user, guestProfile.name, guestProfile.email]);

  useEffect(() => {
    if (!isDeleteOpen) return;
    cancelBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        setIsDeleteOpen(false);
        setNeedsReauthPassword(false);
        setDeletePassword('');
        setDeleteModalError(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDeleteOpen, isDeleting]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSaveSuccess(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (
      trimmedName.length < USER_PROFILE_LIMITS.NAME_MIN ||
      trimmedName.length > USER_PROFILE_LIMITS.NAME_MAX
    ) {
      setError('이름은 1자 이상 60자 이하로 입력해 주세요.');
      return;
    }
    if (!USER_PROFILE_LIMITS.EMAIL_PATTERN.test(trimmedEmail)) {
      setError('올바른 이메일 형식을 입력해 주세요.');
      return;
    }

    if (isPasswordAccount && (newPassword || currentPassword)) {
      if (!currentPassword) {
        setError('비밀번호를 변경하려면 현재 비밀번호를 입력해 주세요.');
        return;
      }
      if (newPassword.length < USER_PROFILE_LIMITS.PASSWORD_MIN) {
        setError('새 비밀번호는 8자 이상 입력해 주세요.');
        return;
      }
    }

    if (!firebaseUser || !user) {
      onUpdateGuestProfile({name: trimmedName, email: trimmedEmail});
      setCurrentPassword('');
      setNewPassword('');
      setSaveSuccess('변경사항이 현재 세션에 반영되었습니다. 로그인하면 계정에 안전하게 저장됩니다.');
      return;
    }

    setIsSaving(true);
    try {
      const {profile, emailVerificationSent} = await updateUserAccount(firebaseUser, user, {
        name: trimmedName,
        email: isGoogleOnly ? user.email : trimmedEmail,
        currentPassword: currentPassword || undefined,
        newPassword: newPassword || undefined,
      });
      onUserUpdated(profile);
      setCurrentPassword('');
      setNewPassword('');
      setSaveSuccess(
        emailVerificationSent
          ? '이름이 저장되었으며 새 이메일 주소로 확인 메일을 발송했습니다. 인증 완료 후 이메일이 변경됩니다.'
          : '변경사항이 성공적으로 저장되었습니다.',
      );
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleResendVerification = async () => {
    if (!firebaseUser || isResending) return;
    setError(null);
    setSaveSuccess(null);
    setIsResending(true);
    try {
      await resendVerificationEmail(firebaseUser);
      setSaveSuccess('인증 이메일을 다시 보냈습니다. 받은편지함을 확인해 주세요.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setIsResending(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!firebaseUser || isCheckingVerify) return;
    setError(null);
    setSaveSuccess(null);
    setIsCheckingVerify(true);
    try {
      const verified = await onRefreshVerification();
      if (verified) {
        setSaveSuccess('이메일 인증이 확인되었습니다. 이제 모든 상담 기록이 클라우드에 동기화됩니다.');
      } else {
        setError('아직 이메일 인증이 완료되지 않았습니다. 받은편지함의 링크를 클릭한 뒤 다시 확인해 주세요.');
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setIsCheckingVerify(false);
    }
  };

  const closeDeleteModal = () => {
    if (isDeleting) return;
    setIsDeleteOpen(false);
    setNeedsReauthPassword(false);
    setDeletePassword('');
    setDeleteModalError(null);
  };

  const handleConfirmDelete = async () => {
    setDeleteModalError(null);
    setError(null);

    if (!firebaseUser || !user) {
      closeDeleteModal();
      onAccountDeleted();
      return;
    }

    if (needsReauthPassword && !deletePassword) {
      setDeleteModalError('본인 확인을 위해 현재 비밀번호를 입력해 주세요.');
      return;
    }

    setIsDeleting(true);
    try {
      await deleteUserAccount(firebaseUser, deletePassword || undefined);
      setIsDeleteOpen(false);
      setNeedsReauthPassword(false);
      setDeletePassword('');
      onAccountDeleted();
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as {code?: unknown}).code)
          : '';
      if (code === 'auth/requires-recent-login' && isPasswordAccount) {
        setNeedsReauthPassword(true);
        setDeleteModalError('보안을 위해 현재 비밀번호를 한 번 더 입력해 주세요.');
      } else {
        setDeleteModalError(mapFirebaseAuthError(err));
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      <AppHeader
        currentRoute="/account"
        onNavigate={onNavigate}
        variant="narrow"
        user={user}
      />

      {/* Main Settings Content */}
      <main className="flex-1 max-w-2xl w-full mx-auto px-6 py-10 flex flex-col gap-8">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-light-on-surface">계정 관리</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            개인 정보와 비밀번호를 확인하고 수정할 수 있습니다.
            {user && (
              <>
                <span aria-hidden="true" className="mx-2">
                  ·
                </span>
                <span>{isGoogleOnly ? 'Google 계정 연동' : '이메일 계정'}</span>
              </>
            )}
          </p>
        </div>

        {/* Guest Preview Hint */}
        {!user && (
          <div className="rounded-lg bg-light-surface-container-low px-5 py-3.5 border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
            <p className="font-body text-body-sm text-light-on-surface-variant">
              미리보기 프로필이 표시되고 있습니다. 로그인하면 변경사항과 상담 기록이 안전하게 저장됩니다.
            </p>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="font-label text-label-sm font-medium text-light-primary hover:underline whitespace-nowrap cursor-pointer"
              >
                로그인
              </button>
              <span aria-hidden="true" className="text-light-on-surface-variant/50">
                ·
              </span>
              <button
                type="button"
                onClick={() => onNavigate('/signup')}
                className="font-label text-label-sm font-medium text-light-primary hover:underline whitespace-nowrap cursor-pointer"
              >
                회원가입
              </button>
            </div>
          </div>
        )}

        {/* Unverified Email Notice */}
        {user && !user.emailVerified && (
          <div className="rounded-lg bg-light-surface-container-low px-5 py-4 border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="font-body text-body-sm text-light-on-surface text-pretty">
              이메일 인증을 완료하면 프로필과 상담 기록이 Firebase에 안전하게 저장됩니다.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isResending}
                onClick={() => void handleResendVerification()}
                className="px-3.5 py-1.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container transition-colors duration-state-change disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {isResending ? '발송 중...' : '인증 메일 재발송'}
              </button>
              <button
                type="button"
                disabled={isCheckingVerify}
                onClick={() => void handleCheckVerification()}
                className="px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {isCheckingVerify ? '확인 중...' : '인증 확인'}
              </button>
            </div>
          </div>
        )}

        {/* Save Toast Feedback */}
        {saveSuccess && (
          <div
            role="status"
            className="rounded-lg bg-light-surface-variant text-light-primary px-5 py-3.5 flex items-center gap-2.5 border border-light-primary/20"
          >
            <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
              check_circle
            </span>
            <span className="font-label text-label-md text-pretty">{saveSuccess}</span>
          </div>
        )}

        {/* Validation / API Error */}
        {error && (
          <div
            role="alert"
            className="rounded-lg bg-light-error-container/25 text-light-error px-5 py-3.5 flex items-center gap-2.5 border border-light-error/35"
          >
            <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
              error
            </span>
            <span className="font-label text-label-md text-pretty">{error}</span>
          </div>
        )}

        {/* Account Info & Password Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
          {/* Profile Section */}
          <article className="bg-light-surface-container-lowest rounded-lg p-6 md:p-8 shadow-sm border border-light-outline-variant/50 flex flex-col gap-5">
            <header className="flex flex-col gap-1">
              <h2 className="font-title text-title-lg font-medium text-light-on-surface">
                계정 정보
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                상담 화면에 표시되는 이름과 로그인 이메일입니다.
              </p>
            </header>

            <div className="grid grid-cols-1 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">이름</span>
                <input
                  type="text"
                  maxLength={USER_PROFILE_LIMITS.NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-state-change"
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
                    maxLength={USER_PROFILE_LIMITS.EMAIL_MAX}
                    value={email}
                    readOnly={isGoogleOnly}
                    onChange={(e) => setEmail(e.target.value)}
                    inputMode="email"
                    className={`w-full pl-11 pr-4 py-3 rounded-md border border-light-outline-variant font-body text-body-md focus:outline-none transition-colors duration-state-change ${
                      isGoogleOnly
                        ? 'bg-light-surface-container-low text-light-on-surface-variant cursor-not-allowed'
                        : 'bg-light-surface-container-lowest text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20'
                    }`}
                  />
                </div>
                {isGoogleOnly && (
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Google 계정과 연동된 이메일은 Google 설정에서 변경할 수 있습니다.
                  </span>
                )}
              </label>
            </div>
          </article>

          {/* Password Change Section */}
          <article className="bg-light-surface-container-lowest rounded-lg p-6 md:p-8 shadow-sm border border-light-outline-variant/50 flex flex-col gap-5">
            <header className="flex flex-col gap-1">
              <h2 className="font-title text-title-lg font-medium text-light-on-surface">
                비밀번호 변경
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {isGoogleOnly
                  ? 'Google 계정으로 로그인하셨습니다. 비밀번호는 Google 계정 보안 설정에서 관리됩니다.'
                  : '보안을 위해 주기적으로 비밀번호를 변경해 주세요.'}
              </p>
            </header>

            {isPasswordAccount && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    현재 비밀번호
                  </span>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="현재 비밀번호 입력"
                    autoComplete="current-password"
                    className="w-full px-4 py-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-state-change"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    새 비밀번호
                  </span>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="8자 이상 새 비밀번호"
                    autoComplete="new-password"
                    className="w-full px-4 py-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-state-change"
                  />
                </label>
              </div>
            )}
          </article>

          {/* Primary Actions Row */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change whitespace-nowrap cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                logout
              </span>
              <span className="font-label text-label-lg">로그아웃</span>
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-light-primary text-light-on-primary shadow-sm hover:bg-light-primary-container hover:text-light-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors duration-state-change disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <span className="font-label text-label-lg">
                {isSaving ? '저장 중...' : '변경사항 저장'}
              </span>
            </button>
          </div>
        </form>

        {/* Separated Destructive Section */}
        <article className="bg-light-surface-container-lowest rounded-lg p-6 border border-light-error/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <header className="flex flex-col gap-1">
            <h2 className="font-title text-title-lg font-medium text-light-error">계정 삭제</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              계정을 삭제하면 모든 학습 상담 기록과 계정 정보가 영구적으로 삭제되며 복구할 수
              없습니다.
            </p>
          </header>
          <footer className="shrink-0">
            <button
              type="button"
              onClick={() => setIsDeleteOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-light-error text-light-on-error hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-error focus-visible:ring-offset-2 transition-opacity duration-state-change whitespace-nowrap cursor-pointer"
            >
              <span className="font-label text-label-lg">계정 삭제</span>
            </button>
          </footer>
        </article>
      </main>

      {/* Delete Account Confirmation Modal */}
      {isDeleteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-inverse-surface/40 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              closeDeleteModal();
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            aria-describedby="delete-account-body"
            className="rounded-xl bg-light-surface-container-lowest text-light-on-surface p-6 md:p-8 max-w-md w-full shadow-lg border border-light-outline-variant/40"
          >
            <header className="flex items-start gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-light-error-container text-light-on-error-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  warning
                </span>
              </div>
              <h2
                id="delete-account-title"
                className="font-title text-title-lg font-medium text-light-on-surface pt-1.5"
              >
                정말 계정을 삭제하시겠습니까?
              </h2>
            </header>

            <div id="delete-account-body" className="mb-6 flex flex-col gap-4">
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                삭제된 계정과 학습 상담 기록은 복구할 수 없습니다. 계속 진행하시겠습니까?
              </p>

              {needsReauthPassword && (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-sm text-light-on-surface">
                    현재 비밀번호 확인
                  </span>
                  <input
                    type="password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="현재 비밀번호를 입력하세요"
                    autoComplete="current-password"
                    className="w-full px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-sm focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                  />
                </label>
              )}

              {deleteModalError && (
                <p role="alert" className="font-body text-body-sm text-light-error text-pretty">
                  {deleteModalError}
                </p>
              )}
            </div>

            <footer className="flex items-center justify-end gap-3">
              <button
                ref={cancelBtnRef}
                type="button"
                disabled={isDeleting}
                onClick={closeDeleteModal}
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-lg transition-colors duration-state-change disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-light-error text-light-on-error hover:opacity-90 font-label text-label-lg transition-opacity duration-state-change disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {isDeleting ? '삭제 중...' : '삭제'}
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
