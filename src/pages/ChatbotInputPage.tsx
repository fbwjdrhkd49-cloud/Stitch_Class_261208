import {useEffect, useRef, useState} from 'react';
import type {Dispatch, FormEvent, SetStateAction} from 'react';
import {AppHeader} from '../components/AppHeader.tsx';
import {FormattedMessage} from '../components/FormattedMessage.tsx';
import {apiStreamChat} from '../lib/api.ts';
import {
  appendChatTurn,
  isQuotaError,
  resetUserMessages,
} from '../lib/firebaseService.ts';
import {createFreshWelcomeMessage, currentTimeString} from '../lib/starterMessages.ts';
import {CHAT_MESSAGE_LIMITS} from '../lib/validation.ts';
import type {ChatMessage, RoutePath, UserProfile} from '../types.ts';

interface ChatbotInputPageProps {
  user: UserProfile | null;
  messages: ChatMessage[];
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  maxSequence: number;
  setMaxSequence: Dispatch<SetStateAction<number>>;
  isLoadingHistory: boolean;
  pendingPrompt: string;
  onClearPendingPrompt: () => void;
  guestName: string;
  onNavigate: (path: RoutePath) => void;
}

export function ChatbotInputPage({
  user,
  messages,
  setMessages,
  maxSequence,
  setMaxSequence,
  isLoadingHistory,
  pendingPrompt,
  onClearPendingPrompt,
  guestName,
  onNavigate,
}: ChatbotInputPageProps) {
  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingTime, setStreamingTime] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const canPersistToFirestore = Boolean(user && user.emailVerified);

  useEffect(() => {
    if (pendingPrompt) {
      setInputValue(pendingPrompt);
      onClearPendingPrompt();
      inputRef.current?.focus();
    }
  }, [pendingPrompt, onClearPendingPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
  }, [messages, streamingText, isStreaming, errorMessage]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isStreaming) return;

    setErrorMessage(null);
    setLastFailedPrompt(null);

    const priorHistory = messages.map((m) => ({role: m.role, content: m.content}));
    const optimisticUserMsg: ChatMessage = {
      id: `local-user-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: currentTimeString(),
    };

    setMessages((prev) => [...prev, optimisticUserMsg]);
    setInputValue('');
    setIsStreaming(true);
    setStreamingText('');
    setStreamingTime(currentTimeString());

    const controller = new AbortController();
    abortRef.current = controller;

    let accumulated = '';
    let completed = false;
    let finishedTurn: {userMessage: ChatMessage; botMessage: ChatMessage} | null = null;

    try {
      await apiStreamChat({
        message: text,
        history: priorHistory,
        userName: user?.name ?? guestName,
        signal: controller.signal,
        onChunk: (delta) => {
          accumulated += delta;
          setStreamingText(accumulated);
        },
        onDone: ({userMessage, botMessage}) => {
          completed = true;
          finishedTurn = {userMessage, botMessage};
          setMessages((prev) => {
            const withoutOptimistic = prev.filter((m) => m.id !== optimisticUserMsg.id);
            return [...withoutOptimistic, userMessage, botMessage];
          });
          setStreamingText('');
        },
      });

      if (finishedTurn && canPersistToFirestore && user) {
        const turn: {userMessage: ChatMessage; botMessage: ChatMessage} = finishedTurn;
        try {
          const saved = await appendChatTurn(
            user.id,
            turn.userMessage,
            turn.botMessage,
            maxSequence + 1,
          );
          setMaxSequence(saved.maxSequence);
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id === turn.userMessage.id) return saved.userMessage;
              if (m.id === turn.botMessage.id) return saved.botMessage;
              return m;
            }),
          );
        } catch (persistErr) {
          setErrorMessage(
            isQuotaError(persistErr)
              ? '오늘의 데이터베이스 무료 사용량을 초과해 대화를 저장하지 못했습니다.'
              : '답변은 생성되었으나 대화 기록 저장에 실패했습니다.',
          );
        }
      }
    } catch (err) {
      if (controller.signal.aborted) {
        if (accumulated.trim().length > 0) {
          setMessages((prev) => [
            ...prev,
            {
              id: `aborted-model-${Date.now()}`,
              role: 'model',
              content: accumulated.trim(),
              timestamp: currentTimeString(),
            },
          ]);
        }
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
        setErrorMessage(
          err instanceof Error ? err.message : '답변을 생성하는 중 오류가 발생했습니다.',
        );
        setLastFailedPrompt(text);
      }
    } finally {
      if (!completed && !controller.signal.aborted) {
        setStreamingText('');
      }
      setIsStreaming(false);
      abortRef.current = null;
      inputRef.current?.focus();
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isStreaming) {
      abortRef.current?.abort();
      return;
    }
    void sendMessage(inputValue);
  };

  const handleReset = async () => {
    if (isStreaming || isResetting) return;
    setErrorMessage(null);
    setLastFailedPrompt(null);

    if (canPersistToFirestore && user) {
      setIsResetting(true);
      try {
        const result = await resetUserMessages(user.id, user.name);
        setMessages(result.messages);
        setMaxSequence(result.maxSequence);
      } catch (err) {
        setErrorMessage(
          isQuotaError(err)
            ? '오늘의 데이터베이스 무료 사용량을 초과했습니다.'
            : '대화를 초기화하지 못했습니다.',
        );
      } finally {
        setIsResetting(false);
      }
    } else {
      setMessages(createFreshWelcomeMessage(user?.name ?? guestName));
      setMaxSequence(1);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      <AppHeader
        currentRoute="/chat"
        onNavigate={onNavigate}
        variant="narrow"
        user={user}
      />

      {/* Chat Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 md:px-6 py-6 flex flex-col gap-6">
        {/* Intro Banner */}
        <div className="bg-light-surface-container-low rounded-lg px-5 py-4 flex items-center justify-between gap-4 border border-light-outline-variant/40">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-light-surface-variant text-light-primary border border-light-outline-variant/50 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                auto_awesome
              </span>
            </span>
            <div className="min-w-0">
              <h1 className="font-title text-title-md font-medium text-light-on-surface">
                학습 상담 대화방
              </h1>
              <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                공부 계획, 과목별 질문, 집중력 관리 등 무엇이든 편하게 이야기해 보세요.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline-flex font-mono text-mono-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
              오늘의 상담
            </span>
            <button
              type="button"
              onClick={() => void handleReset()}
              disabled={isStreaming || isResetting || isLoadingHistory}
              title="새 상담 시작"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md font-label text-label-sm text-light-on-surface-variant hover:text-light-primary hover:bg-light-surface-container transition-colors duration-state-change disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                refresh
              </span>
              <span>새 상담</span>
            </button>
          </div>
        </div>

        {/* Unverified Email Sync Reminder */}
        {user && !user.emailVerified && (
          <div className="rounded-lg bg-light-surface-container-low px-5 py-3 border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-2">
            <p className="font-body text-body-sm text-light-on-surface-variant">
              이메일 인증을 완료하면 상담 기록이 계정에 자동 저장됩니다.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/account')}
              className="font-label text-label-sm font-medium text-light-primary hover:underline whitespace-nowrap cursor-pointer"
            >
              인증 상태 확인
            </button>
          </div>
        )}

        {/* Message Thread */}
        <section
          aria-label="상담 대화 내역"
          aria-live="polite"
          className="flex-1 flex flex-col gap-5"
        >
          {isLoadingHistory ? (
            <div className="flex items-center justify-center py-12 text-light-on-surface-variant font-body text-body-sm">
              이전 상담 내역을 불러오는 중입니다...
            </div>
          ) : (
            messages.map((msg) =>
              msg.role === 'model' ? (
                <div key={msg.id} className="flex items-start gap-3 max-w-2xl">
                  <div className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 mt-0.5">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      smart_toy
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-label text-label-md font-medium text-light-on-surface">
                        길잡이 AI
                      </span>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {msg.timestamp}
                      </span>
                    </div>
                    <div className="bg-light-surface-container-lowest rounded-lg rounded-tl-sm px-5 py-4 shadow-sm border border-light-outline-variant/50">
                      <FormattedMessage content={msg.content} />
                    </div>
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="flex items-start justify-end gap-3 self-end max-w-xl">
                  <div className="flex flex-col items-end gap-1.5">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {msg.timestamp}
                    </span>
                    <div className="bg-light-primary text-light-on-primary rounded-lg rounded-tr-sm px-5 py-3.5 shadow-sm">
                      <p className="font-body text-body-md text-pretty whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                    </div>
                  </div>
                </div>
              ),
            )
          )}

          {/* Active Streaming / Typing Bubble */}
          {isStreaming && (
            <div className="flex items-start gap-3 max-w-2xl">
              <div className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 mt-0.5">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  smart_toy
                </span>
              </div>
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-label text-label-md font-medium text-light-on-surface">
                    길잡이 AI
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                    {streamingTime}
                  </span>
                </div>
                <div className="bg-light-surface-container-lowest rounded-lg rounded-tl-sm px-5 py-4 shadow-sm border border-light-outline-variant/50">
                  {streamingText ? (
                    <FormattedMessage content={streamingText} />
                  ) : (
                    <div
                      className="flex items-center gap-1.5 py-1.5"
                      aria-label="답변을 작성하고 있습니다"
                    >
                      <span className="typing-dot w-2 h-2 rounded-full bg-light-on-surface-variant" />
                      <span className="typing-dot w-2 h-2 rounded-full bg-light-on-surface-variant" />
                      <span className="typing-dot w-2 h-2 rounded-full bg-light-on-surface-variant" />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Error Notice */}
          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg bg-light-error-container/25 border border-light-error/35 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 text-light-error">
                <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                  error
                </span>
                <p className="font-body text-body-sm text-light-on-surface">{errorMessage}</p>
              </div>
              {lastFailedPrompt && (
                <button
                  type="button"
                  onClick={() => void sendMessage(lastFailedPrompt)}
                  className="px-3.5 py-1.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
                >
                  다시 시도
                </button>
              )}
            </div>
          )}

          <div ref={bottomRef} />
        </section>
      </main>

      {/* Bottom Input Dock */}
      <div className="sticky bottom-0 z-20 bg-light-surface/95 backdrop-blur-sm border-t border-light-outline-variant/40">
        <div className="max-w-4xl mx-auto px-4 md:px-6 py-3 sm:py-4">
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-3 bg-light-surface-container-lowest rounded-full p-1.5 sm:p-2 pl-4 sm:pl-5 shadow-md border border-light-outline-variant focus-within:border-light-primary focus-within:ring-2 focus-within:ring-light-primary/20 transition-colors duration-state-change"
          >
            <label htmlFor="chat-input" className="sr-only">
              학습 질문 입력
            </label>
            <input
              ref={inputRef}
              id="chat-input"
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={isStreaming}
              maxLength={CHAT_MESSAGE_LIMITS.USER_INPUT_MAX}
              placeholder="학습과 관련된 궁금한 점을 편하게 물어보세요..."
              autoComplete="off"
              className="flex-1 bg-transparent border-none focus:ring-0 focus:outline-none p-0 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant disabled:opacity-60 min-w-0"
            />
            <button
              type="submit"
              disabled={!isStreaming && inputValue.trim().length === 0}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary shadow-sm hover:bg-light-primary-container hover:text-light-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="font-label text-label-lg">{isStreaming ? '중지' : '전송'}</span>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {isStreaming ? 'stop' : 'send'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
