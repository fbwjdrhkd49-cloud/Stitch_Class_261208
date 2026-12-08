import type {ChatMessage} from '../types.ts';

async function parseJsonError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as {error?: string};
    if (typeof data?.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // Response was not JSON
  }
  return fallback;
}

export interface StreamChatOptions {
  message: string;
  history: Array<{role: 'user' | 'model'; content: string}>;
  userName?: string;
  signal?: AbortSignal;
  onChunk: (delta: string) => void;
  onDone: (payload: {userMessage: ChatMessage; botMessage: ChatMessage}) => void;
}

export async function apiStreamChat(options: StreamChatOptions): Promise<void> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: options.message,
      history: options.history,
      userName: options.userName,
    }),
    signal: options.signal,
  });

  if (!res.ok) {
    throw new Error(await parseJsonError(res, '답변을 불러오지 못했습니다.'));
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('응답 스트림을 읽을 수 없습니다.');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let completed = false;

  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, {stream: true});

    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';

    for (const rawEvent of events) {
      const line = rawEvent.split('\n').find((l) => l.startsWith('data: '));
      if (!line) continue;

      const jsonText = line.slice('data: '.length);
      let parsed:
        | {type: 'chunk'; text: string}
        | {type: 'done'; userMessage: ChatMessage; botMessage: ChatMessage}
        | {type: 'error'; error: string};

      try {
        parsed = JSON.parse(jsonText);
      } catch {
        continue;
      }

      if (parsed.type === 'chunk') {
        options.onChunk(parsed.text);
      } else if (parsed.type === 'error') {
        throw new Error(parsed.error || '답변 생성 중 오류가 발생했습니다.');
      } else if (parsed.type === 'done') {
        completed = true;
        options.onDone({
          userMessage: parsed.userMessage,
          botMessage: parsed.botMessage,
        });
      }
    }
  }

  if (!completed && !options.signal?.aborted) {
    throw new Error('응답 연결이 예기치 않게 종료되었습니다. 다시 시도해 주세요.');
  }
}
