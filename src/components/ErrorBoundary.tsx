import {Component} from 'react';
import type {ErrorInfo, ReactNode} from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message ?? '';
    let message = '일시적인 오류가 발생했습니다. 페이지를 새로고침해 주세요.';

    if (raw.includes('Quota exceeded')) {
      message = '오늘의 데이터베이스 무료 사용량을 초과했습니다. 내일 다시 시도해 주세요.';
    } else if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
      message = '데이터 접근 권한이 없습니다. 로그인 상태와 이메일 인증 여부를 확인해 주세요.';
    }

    return {hasError: true, message};
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info.componentStack);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-light-surface text-light-on-surface px-6 py-12">
          <article className="w-full max-w-md bg-light-surface-container-lowest rounded-lg p-8 shadow-md border border-light-outline-variant/50 flex flex-col gap-5 text-center">
            <div className="w-12 h-12 rounded-full bg-light-error-container text-light-on-error-container flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                warning
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <h1 className="font-title text-title-lg font-medium text-light-on-surface">
                화면을 불러오지 못했습니다
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                {this.state.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                this.setState({hasError: false, message: ''});
                window.location.href = '/';
              }}
              className="w-full inline-flex items-center justify-center px-6 py-3 rounded-full bg-light-primary text-light-on-primary shadow-sm hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change font-label text-label-lg cursor-pointer"
            >
              홈으로 돌아가기
            </button>
          </article>
        </div>
      );
    }

    return this.props.children;
  }
}
