import {useState} from 'react';
import {AppHeader} from '../components/AppHeader.tsx';
import type {RoutePath, UserProfile} from '../types.ts';

const STITCH_HERO_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrCcVVgJlq05MgwjqIo2W3rR17W5bYJn0Ghsv4LlVoFVJC9MHbbcfQ0KYLX6RoD6WJKrHgACWAMh7ReGtEZhzOl6qsV0pjdKT4wqRELleGMfVHMZPQ6MFZkfh2KeHE2h6fzua5ixH4a6_2fUs5jhPFyWBnXsrL8j5XBrmqirVfTOgKRG6Nr1qvb_O-7czMUlkFH_znSRcIgKAqxQd8EECQj7BhaVp2xyL8JG3ki3sCAyuBsdOhS1zljSZQ';
const LOCAL_HERO_URL = '/src/assets/images/hero_counseling_1796692024761.jpg';

interface ValueCardItem {
  icon: string;
  title: string;
  description: string;
  starterPrompt: string;
}

const VALUE_CARDS: ValueCardItem[] = [
  {
    icon: 'calendar_month',
    title: '주간 학습 계획 설계',
    description: '시험 일정과 가용 시간에 맞춰 실천 가능한 공부 일정을 함께 정리합니다.',
    starterPrompt: '시험이 2주 남았는데 하루 4시간 기준으로 주간 학습 계획을 짜주세요.',
  },
  {
    icon: 'psychology',
    title: '파이썬 과목별 공부법 조언',
    description: '개념 이해가 막히는 지점을 진단하고 복습 방법을 단계별로 안내합니다.',
    starterPrompt: '개념은 이해한 것 같은데 응용 문제만 나오면 막혀요. 복습 방법을 알려주세요.',
  },
  {
    icon: 'forum',
    title: '언제든 이어지는 상담',
    description: '부담 없는 대화창에서 궁금한 점을 바로 묻고 명확한 답변을 받아보세요.',
    starterPrompt: '공부할 때 집중력이 30분 이상 유지되지 않아요. 집중 루틴을 추천해 주세요.',
  },
];

interface MainPageProps {
  user: UserProfile | null;
  onNavigate: (path: RoutePath) => void;
  onStartChatWithPrompt: (prompt: string) => void;
  onLogout: () => void;
}

export function MainPage({
  user,
  onNavigate,
  onStartChatWithPrompt,
  onLogout,
}: MainPageProps) {
  const [imageStage, setImageStage] = useState<'stitch' | 'local' | 'fallback'>('stitch');

  const handleImageError = () => {
    setImageStage((prev) => {
      if (prev === 'stitch') return 'local';
      return 'fallback';
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      <AppHeader
        currentRoute="/"
        onNavigate={onNavigate}
        variant="wide"
        showAuthActions
        user={user}
        onLogout={onLogout}
      />

      <main className="flex-1 flex flex-col justify-center">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto w-full px-6 py-12 md:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 flex flex-col items-start gap-6">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-light-surface-variant text-light-primary">
              <span className="font-label text-label-md">1:1 맞춤형 AI 학습 상담</span>
            </span>

            <h1 className="hero-pretendard text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance break-keep">
              막막한 공부 고민,
              <br />
              대화로 가볍게 풀어보세요
            </h1>

            <p className="font-body text-body-lg text-light-on-surface-variant text-pretty max-w-prose break-keep">
              시험 계획 세우기부터 과목별 학습 전략, 집중력 유지 방법까지. 학습 상담 챗봇
              길잡이 AI와 함께 나에게 맞는 공부 루틴을 찾아보세요.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('/chat')}
                data-tooltip="1:1 무료 상담"
                aria-label="상담 시작하기"
                className="uiverse-cta-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
              >
                <div className="uiverse-cta-wrapper">
                  <span className="uiverse-cta-text font-label text-label-lg whitespace-nowrap">
                    상담 시작하기
                  </span>
                  <span className="uiverse-cta-icon" aria-hidden="true">
                    <svg
                      viewBox="0 0 16 16"
                      fill="currentColor"
                      height="16"
                      width="16"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path d="M2.678 11.894a1 1 0 0 1 .287.801 11 11 0 0 1-.398 2c1.395-.323 2.247-.697 2.634-.893a1 1 0 0 1 .71-.074A8 8 0 0 0 8 14c3.996 0 7-2.807 7-6s-3.004-6-7-6-7 2.808-7 6c0 1.468.617 2.83 1.678 3.894m-.493 3.905a22 22 0 0 1-.713.129c-.2.032-.352-.176-.273-.362a10 10 0 0 0 .244-.637l.003-.01c.248-.72.45-1.548.524-2.319C.743 11.37 0 9.76 0 8c0-3.866 3.582-7 8-7s8 3.134 8 7-3.582 7-8 7a9 9 0 0 1-2.347-.306c-.52.263-1.639.742-3.468 1.105" />
                    </svg>
                  </span>
                </div>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="bg-light-surface-container-lowest rounded-xl p-4 shadow-md border border-light-outline-variant/40">
              {imageStage !== 'fallback' ? (
                <img
                  src={imageStage === 'stitch' ? STITCH_HERO_URL : LOCAL_HERO_URL}
                  alt="차분한 책상 위에서 학습 상담 챗봇을 이용하는 모습"
                  referrerPolicy="no-referrer"
                  onError={handleImageError}
                  className="w-full h-auto rounded-lg object-cover aspect-[4/3] bg-light-surface-container-low"
                />
              ) : (
                <div
                  role="img"
                  aria-label="차분한 책상 위에서 학습 상담 챗봇을 이용하는 모습"
                  className="w-full rounded-lg aspect-[4/3] bg-gradient-to-br from-light-surface-container-low via-light-surface to-warm-accent/20 flex flex-col items-center justify-center gap-3 p-8 text-center border border-light-outline-variant/40"
                >
                  <span className="w-14 h-14 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                      school
                    </span>
                  </span>
                  <p className="font-title text-title-lg text-light-on-surface">길잡이 AI 학습 상담</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant max-w-xs">
                    나만의 속도에 맞춘 1:1 시험 계획과 과목별 복습 전략
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Focused Value Summary */}
        <section aria-label="핵심 기능 안내" className="max-w-6xl mx-auto w-full px-6 pb-16">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {VALUE_CARDS.map((card) => (
              <button
                key={card.title}
                type="button"
                onClick={() => onStartChatWithPrompt(card.starterPrompt)}
                className="group text-left h-full bg-light-surface-container-lowest rounded-lg p-6 shadow-sm border border-light-outline-variant/50 hover:border-light-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change flex flex-col gap-3 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-light-surface-variant text-light-primary group-hover:bg-light-primary group-hover:text-light-on-primary transition-colors duration-state-change flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    {card.icon}
                  </span>
                </div>
                <h2 className="font-title text-title-md font-medium text-light-on-surface">
                  {card.title}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty break-keep">
                  {card.description}
                </p>
              </button>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-light-outline-variant/40 bg-light-surface-container-low">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            © 2026 길잡이 AI. 모든 학습자의 성장을 응원합니다.
          </p>
          <div className="flex items-center gap-6">
            {user ? (
              <>
                <a
                  href="/chat"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/chat');
                  }}
                  className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change whitespace-nowrap"
                >
                  챗봇 상담
                </a>
                <a
                  href="/account"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/account');
                  }}
                  className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change whitespace-nowrap"
                >
                  회원정보 관리
                </a>
              </>
            ) : (
              <>
                <a
                  href="/login"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/login');
                  }}
                  className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change whitespace-nowrap"
                >
                  로그인
                </a>
                <a
                  href="/signup"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/signup');
                  }}
                  className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change whitespace-nowrap"
                >
                  회원가입
                </a>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
