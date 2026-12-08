// Verbatim validation bounds synchronized with firebase-blueprint.json & firestore.rules

export const USER_PROFILE_LIMITS = {
  UID_MAX: 128,
  UID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  NAME_MIN: 1,
  NAME_MAX: 60,
  EMAIL_MIN: 3,
  EMAIL_MAX: 120,
  EMAIL_PATTERN: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
  PHOTO_URL_MIN: 8,
  PHOTO_URL_MAX: 500,
  PHOTO_URL_PATTERN: /^https:\/\/.+$/,
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 128,
} as const;

export const CHAT_MESSAGE_LIMITS = {
  CONTENT_MIN: 1,
  CONTENT_MAX: 12000,
  USER_INPUT_MAX: 4000,
  TIMESTAMP_LENGTH: 5,
  TIMESTAMP_PATTERN: /^([01][0-9]|2[0-3]):[0-5][0-9]$/,
  SEQUENCE_MAX: 1000000000,
  FETCH_LIMIT: 100,
} as const;

export function sanitizeName(raw: string | null | undefined, fallback = '학습자'): string {
  const cleaned = (raw ?? '').trim().slice(0, USER_PROFILE_LIMITS.NAME_MAX);
  return cleaned.length >= USER_PROFILE_LIMITS.NAME_MIN ? cleaned : fallback;
}

export function sanitizePhotoUrl(raw: string | null | undefined): string | undefined {
  const cleaned = (raw ?? '').trim();
  if (
    cleaned.length >= USER_PROFILE_LIMITS.PHOTO_URL_MIN &&
    cleaned.length <= USER_PROFILE_LIMITS.PHOTO_URL_MAX &&
    USER_PROFILE_LIMITS.PHOTO_URL_PATTERN.test(cleaned)
  ) {
    return cleaned;
  }
  return undefined;
}

export function sanitizeTimestampLabel(raw: string): string {
  if (CHAT_MESSAGE_LIMITS.TIMESTAMP_PATTERN.test(raw)) {
    return raw;
  }
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function sanitizeMessageContent(raw: string): string {
  return raw.trim().slice(0, CHAT_MESSAGE_LIMITS.CONTENT_MAX);
}
