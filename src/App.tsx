/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useState} from 'react';
import {onAuthStateChanged} from 'firebase/auth';
import type {User as FirebaseUser} from 'firebase/auth';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import {auth} from './firebase.ts';
import {
  buildFallbackProfile,
  ensureUserProfile,
  fetchUserMessages,
  reloadFirebaseUser,
  signOutUser,
} from './lib/firebaseService.ts';
import {createStarterMessages} from './lib/starterMessages.ts';
import {AccountManagementPage} from './pages/AccountManagementPage.tsx';
import {ChatbotInputPage} from './pages/ChatbotInputPage.tsx';
import {LoginPage} from './pages/LoginPage.tsx';
import {MainPage} from './pages/MainPage.tsx';
import {SignUpPage} from './pages/SignUpPage.tsx';
import type {ChatMessage, LoginNotice, RoutePath, UserProfile} from './types.ts';

const PAGE_TITLES: Record<RoutePath, string> = {
  '/': '길잡이 AI — 나만의 학습 상담 챗봇',
  '/chat': '학습 상담 — 길잡이 AI',
  '/account': '계정 관리 — 길잡이 AI',
  '/login': '로그인 — 길잡이 AI',
  '/signup': '회원가입 — 길잡이 AI',
};

const DEFAULT_GUEST_PROFILE = {
  name: '김서연',
  email: 'seoyeon.kim@study.kr',
};

function normalizePath(pathname: string): RoutePath {
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  if (
    cleaned === '/' ||
    cleaned === '/chat' ||
    cleaned === '/account' ||
    cleaned === '/login' ||
    cleaned === '/signup'
  ) {
    return cleaned;
  }
  return '/';
}

function AppContent() {
  const [route, setRoute] = useState<RoutePath>(() => normalizePath(window.location.pathname));

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [guestProfile, setGuestProfile] = useState(DEFAULT_GUEST_PROFILE);

  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    createStarterMessages(DEFAULT_GUEST_PROFILE.name),
  );
  const [maxSequence, setMaxSequence] = useState(3);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState('');
  const [loginNotice, setLoginNotice] = useState<LoginNotice | null>(null);

  useEffect(() => {
    document.title = PAGE_TITLES[route];
  }, [route]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const syncVerifiedUserData = useCallback(async (fbUser: FirebaseUser) => {
    setIsLoadingHistory(true);
    try {
      const profile = await ensureUserProfile(fbUser);
      setUser(profile);
      const {messages: storedMessages, maxSequence: seq} = await fetchUserMessages(fbUser.uid);
      if (storedMessages.length > 0) {
        setMessages(storedMessages);
        setMaxSequence(seq);
      } else {
        setMessages(createStarterMessages(profile.name));
        setMaxSequence(3);
      }
    } catch (error) {
      console.error('Failed to sync user data from Firestore:', error);
      const fallback = buildFallbackProfile(fbUser);
      setUser(fallback);
      setMessages(createStarterMessages(fallback.name));
      setMaxSequence(3);
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);

      if (!fbUser) {
        setUser(null);
        setMessages(createStarterMessages(DEFAULT_GUEST_PROFILE.name));
        setMaxSequence(3);
        setIsLoadingHistory(false);
        return;
      }

      if (fbUser.emailVerified) {
        void syncVerifiedUserData(fbUser);
      } else {
        const fallback = buildFallbackProfile(fbUser);
        setUser(fallback);
        setMessages(createStarterMessages(fallback.name));
        setMaxSequence(3);
        setIsLoadingHistory(false);
      }
    });

    return unsubscribe;
  }, [syncVerifiedUserData]);

  const navigate = useCallback((next: RoutePath) => {
    setRoute((current) => {
      if (current !== next) {
        window.history.pushState({}, '', next);
        window.scrollTo({top: 0, behavior: 'auto'});
      }
      return next;
    });
  }, []);

  const handleStartChatWithPrompt = useCallback(
    (prompt: string) => {
      setPendingPrompt(prompt);
      navigate('/chat');
    },
    [navigate],
  );

  const handleClearPendingPrompt = useCallback(() => {
    setPendingPrompt('');
  }, []);

  const handleClearLoginNotice = useCallback(() => {
    setLoginNotice(null);
  }, []);

  const handleEmailSignUpSuccess = useCallback(
    (email: string, verificationSent: boolean) => {
      setLoginNotice({
        message: verificationSent
          ? '회원가입이 완료되었습니다. 입력하신 이메일로 인증 메일을 보냈으니 확인 후 로그인해 주세요.'
          : '회원가입이 완료되었습니다. 방금 만든 계정으로 로그인해 주세요.',
        email,
      });
      navigate('/login');
    },
    [navigate],
  );

  const handleAuthComplete = useCallback(() => {
    setLoginNotice(null);
    navigate('/chat');
  }, [navigate]);

  const handleRefreshVerification = useCallback(async (): Promise<boolean> => {
    if (!firebaseUser) return false;
    const reloaded = await reloadFirebaseUser(firebaseUser);
    setFirebaseUser(reloaded);
    if (reloaded.emailVerified) {
      await syncVerifiedUserData(reloaded);
      return true;
    }
    return false;
  }, [firebaseUser, syncVerifiedUserData]);

  const handleLogout = useCallback(() => {
    void signOutUser().finally(() => {
      setUser(null);
      setFirebaseUser(null);
      setMessages(createStarterMessages(guestProfile.name));
      setMaxSequence(3);
      navigate('/');
    });
  }, [guestProfile.name, navigate]);

  const handleAccountDeleted = useCallback(() => {
    setUser(null);
    setFirebaseUser(null);
    setGuestProfile(DEFAULT_GUEST_PROFILE);
    setMessages(createStarterMessages(DEFAULT_GUEST_PROFILE.name));
    setMaxSequence(3);
    navigate('/');
  }, [navigate]);

  const handleUpdateGuestProfile = useCallback((next: {name: string; email: string}) => {
    setGuestProfile(next);
    setMessages((prev) => {
      if (prev.length === 3 && prev[0]?.id === 'welcome-1') {
        return createStarterMessages(next.name);
      }
      return prev;
    });
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface text-light-on-surface">
        <div className="flex items-center gap-3 text-light-on-surface-variant font-body text-body-md">
          <span className="w-8 h-8 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              school
            </span>
          </span>
          <span>불러오는 중...</span>
        </div>
      </div>
    );
  }

  if (route === '/chat') {
    return (
      <ChatbotInputPage
        user={user}
        messages={messages}
        setMessages={setMessages}
        maxSequence={maxSequence}
        setMaxSequence={setMaxSequence}
        isLoadingHistory={isLoadingHistory}
        pendingPrompt={pendingPrompt}
        onClearPendingPrompt={handleClearPendingPrompt}
        guestName={guestProfile.name}
        onNavigate={navigate}
      />
    );
  }

  if (route === '/account') {
    return (
      <AccountManagementPage
        firebaseUser={firebaseUser}
        user={user}
        guestProfile={guestProfile}
        onUpdateGuestProfile={handleUpdateGuestProfile}
        onUserUpdated={setUser}
        onRefreshVerification={handleRefreshVerification}
        onLogout={handleLogout}
        onAccountDeleted={handleAccountDeleted}
        onNavigate={navigate}
      />
    );
  }

  if (route === '/login') {
    return (
      <LoginPage
        user={user}
        notice={loginNotice}
        onClearNotice={handleClearLoginNotice}
        onAuthComplete={handleAuthComplete}
        onNavigate={navigate}
      />
    );
  }

  if (route === '/signup') {
    return (
      <SignUpPage
        user={user}
        onEmailSignUpSuccess={handleEmailSignUpSuccess}
        onGoogleSignUpSuccess={handleAuthComplete}
        onNavigate={navigate}
      />
    );
  }

  return (
    <MainPage
      user={user}
      onNavigate={navigate}
      onStartChatWithPrompt={handleStartChatWithPrompt}
      onLogout={handleLogout}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
