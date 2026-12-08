import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import express from 'express';
import type {NextFunction, Request, Response} from 'express';
import {GoogleGenAI, ThinkingLevel} from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Lightweight per-IP sliding-window rate limiter for Gemini endpoint
const rateBuckets = new Map<string, {count: number; resetAt: number}>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, {count: 1, resetAt: now + windowMs});
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'unknown';
}

function formatGivenName(fullName: string): string {
  const trimmed = fullName.trim();
  if (/^[가-힣]{3,4}$/.test(trimmed)) {
    return trimmed.slice(1);
  }
  return trimmed || '학습자';
}

function currentTimeString(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Seoul',
  }).formatToParts(now);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const normalizedHour = hour === '24' ? '00' : hour.padStart(2, '0');
  return `${normalizedHour}:${minute.padStart(2, '0')}`;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildSystemInstruction(userName?: string): string {
  const learnerNote = userName
    ? `현재 상담 중인 학습자의 이름은 "${userName}"입니다. 필요할 때 자연스럽게 "${formatGivenName(userName)}님"이라고 불러주세요.`
    : '학습자에게 따뜻하고 존중하는 말투(해요체)로 응답하세요.';

  return [
    '당신은 "길잡이 AI"입니다. 중·고등학생, 대학생, 수험생의 학습 고민을 함께 해결하는 차분하고 실용적인 1:1 맞춤형 AI 학습 상담 멘토입니다.',
    learnerNote,
    '답변 원칙:',
    '- 항상 자연스러운 한국어 해요체로 공감하며 명확하게 안내하세요.',
    '- 막연한 격려보다는 바로 실천할 수 있는 구체적인 학습 전략, 시간 배분 비율, 체크리스트, 요일별 루틴을 제안하세요.',
    '- 가독성을 위해 짧은 도입 문단 → 핵심 불릿 리스트(`- **핵심 키워드:** 설명`) → 후속 질문 1문장 구조로 3~8문장 내외로 간결하게 정리하세요.',
    '- 사용자가 하루 가용 시간이나 시험 날짜, 취약 단원을 알려주면 구체적인 시간표나 복습 주기를 작성하세요.',
    '- 불필요한 이모지 남발이나 과장된 감탄사는 피하고, 차분하고 신뢰감 있는 어조를 유지하세요.',
  ].join('\n');
}

function mapGeminiError(err: unknown): {status: number; message: string} {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 502,
      message: 'AI 상담 서비스의 API 키를 확인할 수 없습니다. Settings > Secrets에서 GEMINI_API_KEY 설정을 확인해 주세요.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: '현재 요청이 많아 잠시 지연되고 있습니다. 잠시 후 다시 시도해 주세요.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 502,
      message: '요청한 AI 모델을 찾을 수 없습니다. 잠시 후 다시 시도해 주세요.',
    };
  }
  return {
    status: 500,
    message: '답변을 생성하는 중 일시적인 오류가 발생했습니다. 다시 시도해 주세요.',
  };
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({limit: '128kb'}));

// Baseline security headers (omit X-Frame-Options so iframe preview works)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

// Handle malformed JSON bodies cleanly
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (err && typeof err === 'object' && 'type' in err && (err as {type?: string}).type === 'entity.parse.failed') {
    res.status(400).json({error: '잘못된 요청 형식입니다.'});
    return;
  }
  next(err);
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ok: true});
});

// Chat: Stream Gemini 4 Hydrogen response (SSE)
app.post('/api/chat', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (!checkRateLimit(`chat:${ip}`, 40, 5 * 60 * 1000)) {
    res.status(429).json({error: '짧은 시간에 많은 질문을 보내셨습니다. 잠시 후 다시 시도해 주세요.'});
    return;
  }

  const body = req.body as Record<string, unknown>;
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  const userName = typeof body?.userName === 'string' ? body.userName.trim().slice(0, 60) : undefined;

  if (message.length === 0 || message.length > 4000) {
    res.status(400).json({error: '질문은 1자 이상 4,000자 이하로 입력해 주세요.'});
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI 상담 API 키가 설정되지 않았습니다. Settings > Secrets에서 GEMINI_API_KEY를 확인해 주세요.',
    });
    return;
  }

  let priorHistory: Array<{role: 'user' | 'model'; parts: Array<{text: string}>}> = [];
  if (Array.isArray(body?.history)) {
    const rawHistory = body.history as Array<Record<string, unknown>>;
    priorHistory = rawHistory
      .slice(-20)
      .filter(
        (item) =>
          item &&
          (item.role === 'user' || item.role === 'model') &&
          typeof item.content === 'string' &&
          item.content.trim().length > 0,
      )
      .map((item) => ({
        role: item.role as 'user' | 'model',
        parts: [{text: (item.content as string).slice(0, 4000)}],
      }));
  }

  const contents = [...priorHistory, {role: 'user' as const, parts: [{text: message}]}];

  const userMessageRecord = {
    id: crypto.randomUUID(),
    role: 'user' as const,
    content: message,
    timestamp: currentTimeString(),
  };

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let fullReply = '';
  let aborted = false;
  req.on('close', () => {
    aborted = true;
  });

  try {
    const stream = await ai.models.generateContentStream({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction: buildSystemInstruction(userName),
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
      },
    });

    for await (const chunk of stream) {
      if (aborted) break;
      const delta = chunk.text ?? '';
      if (delta) {
        fullReply += delta;
        res.write(`data: ${JSON.stringify({type: 'chunk', text: delta})}\n\n`);
      }
    }

    const finalText = fullReply.trim();
    if (!finalText) {
      res.write(
        `data: ${JSON.stringify({type: 'error', error: '응답을 생성하지 못했습니다. 질문을 조금 다르게 입력해 보세요.'})}\n\n`,
      );
      res.end();
      return;
    }

    const botMessageRecord = {
      id: crypto.randomUUID(),
      role: 'model' as const,
      content: finalText.slice(0, 12000),
      timestamp: currentTimeString(),
    };

    if (!aborted) {
      res.write(
        `data: ${JSON.stringify({
          type: 'done',
          userMessage: userMessageRecord,
          botMessage: botMessageRecord,
        })}\n\n`,
      );
      res.end();
    }
  } catch (err) {
    console.error('Gemini chat stream failed:', err instanceof Error ? err.message : 'unknown error');
    const mapped = mapGeminiError(err);
    if (!aborted) {
      res.write(`data: ${JSON.stringify({type: 'error', error: mapped.message})}\n\n`);
      res.end();
    }
  }
});

// Mount Vite in dev or static dist in production
async function startServer() {
  if (!IS_PROD) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`길잡이 AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
