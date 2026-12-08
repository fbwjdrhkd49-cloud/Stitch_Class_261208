import type {ChatMessage} from '../types.ts';

export function formatGivenName(fullName: string): string {
  const trimmed = fullName.trim();
  if (/^[가-힣]{3,4}$/.test(trimmed)) {
    return trimmed.slice(1);
  }
  return trimmed || '서연';
}

export function currentTimeString(): string {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function createStarterMessages(fullName = '김서연'): ChatMessage[] {
  const givenName = formatGivenName(fullName);
  return [
    {
      id: 'welcome-1',
      role: 'model',
      content: `안녕하세요, ${givenName}님! 오늘 어떤 학습 고민을 함께 해결해 볼까요? 시험 준비 일정이나 집중이 잘 안 되는 과목이 있다면 편하게 말씀해 주세요.`,
      timestamp: '18:10',
    },
    {
      id: 'sample-user-1',
      role: 'user',
      content:
        '다음 주 중간고사 대비해서 수학이랑 영어 공부 시간을 어떻게 배분해야 할지 모르겠어요.',
      timestamp: '18:12',
    },
    {
      id: 'sample-model-1',
      role: 'model',
      content: [
        '시험이 일주일 남았다면 두 과목의 성격에 맞춰 시간대를 나누는 것이 효과적입니다.',
        '',
        '- **오전/집중 시간대 (수학 60%):** 개념 오답 노트와 유사 유형 문제 풀이에 집중하세요.',
        '- **오후/마무리 시간대 (영어 40%):** 지문 핵심 어휘와 빈출 문법을 30분 단위로 반복 복습하세요.',
        '',
        '하루에 총 몇 시간 정도 공부할 수 있는지 알려주시면 요일별 시간표를 바로 짜드릴게요.',
      ].join('\n'),
      timestamp: '18:12',
    },
  ];
}

export function createFreshWelcomeMessage(fullName = '김서연'): ChatMessage[] {
  const givenName = formatGivenName(fullName);
  return [
    {
      id: `welcome-${Date.now()}`,
      role: 'model',
      content: `안녕하세요, ${givenName}님! 새로운 학습 상담을 시작합니다. 오늘 함께 세워볼 공부 계획이나 고민되는 과목이 있나요?`,
      timestamp: currentTimeString(),
    },
  ];
}
