import type {RoutePath, UserProfile} from '../types.ts';

interface AppHeaderProps {
  currentRoute: RoutePath;
  onNavigate: (path: RoutePath) => void;
  variant?: 'wide' | 'narrow';
  showAuthActions?: boolean;
  user: UserProfile | null;
  onLogout?: () => void;
}

export function AppHeader({
  currentRoute,
  onNavigate,
  variant = 'wide',
  showAuthActions = false,
  user,
  onLogout,
}: AppHeaderProps) {
  const containerWidth = variant === 'narrow' ? 'max-w-4xl' : 'max-w-6xl';
  const surfaceClass =
    variant === 'narrow'
      ? 'bg-light-surface-container-lowest/95'
      : 'bg-light-surface/95';

  const navLinkClass = (path: RoutePath) => {
    const isActive = currentRoute === path;
    return [
      'px-2.5 sm:px-3 py-1.5 rounded-md font-label text-label-sm sm:text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer',
      isActive
        ? 'text-light-primary bg-light-surface-container-low font-medium'
        : 'text-light-on-surface-variant hover:text-light-primary hover:bg-light-surface-container-low',
    ].join(' ');
  };

  return (
    <header
      className={`sticky top-0 z-20 ${surfaceClass} backdrop-blur-sm border-b border-light-outline-variant/40`}
    >
      <div
        className={`${containerWidth} mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4`}
      >
        {/* Brand */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="inline-flex items-center gap-2.5 text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded-full pr-2 shrink-0 whitespace-nowrap"
        >
          <span className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shadow-sm shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              school
            </span>
          </span>
          <span className="font-headline text-title-lg text-light-on-surface font-medium whitespace-nowrap">
            길잡이 AI
          </span>
        </a>

        {/* Primary Navigation & Optional Auth Actions */}
        <nav aria-label="주요 메뉴" className="flex items-center gap-1 sm:gap-3 min-w-0">
          <a
            href="/"
            aria-current={currentRoute === '/' ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className={navLinkClass('/')}
          >
            홈
          </a>
          <a
            href="/chat"
            aria-current={currentRoute === '/chat' ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/chat');
            }}
            className={navLinkClass('/chat')}
          >
            챗봇 상담
          </a>
          <a
            href="/account"
            aria-current={currentRoute === '/account' ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/account');
            }}
            className={navLinkClass('/account')}
          >
            회원정보 관리
          </a>

          {showAuthActions && !user && (
            <div className="hidden sm:flex items-center gap-2.5 pl-1 shrink-0">
              <a
                href="/login"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/login');
                }}
                className="inline-flex items-center justify-center px-5 py-2 rounded-full bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change whitespace-nowrap shrink-0 font-label text-label-md"
              >
                로그인
              </a>
              <a
                href="/signup"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/signup');
                }}
                className="inline-flex items-center justify-center px-5 py-2 rounded-full bg-light-primary text-light-on-primary shadow-sm hover:bg-light-primary-container hover:text-light-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change whitespace-nowrap shrink-0 font-label text-label-md"
              >
                회원가입
              </a>
            </div>
          )}

          {showAuthActions && user && onLogout && (
            <div className="hidden sm:flex items-center gap-2.5 pl-1 shrink-0">
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center justify-center px-4 py-2 rounded-full bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change whitespace-nowrap shrink-0 font-label text-label-md cursor-pointer"
              >
                로그아웃
              </button>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
