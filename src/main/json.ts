/** 남이 쓴 JSON(대화 기록 · 세션 파일)을 모양을 확인하며 꺼내는 도구 */

export type Json = Record<string, unknown>;

export const obj = (value: unknown): Json | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : null;

export const str = (value: unknown): string | null => (typeof value === 'string' ? value : null);

export const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

export const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** ISO 시각 글 → ms. 없거나 틀리면 null */
export const time = (value: unknown): number | null => {
  const text = str(value);
  if (!text) return null;
  const ms = Date.parse(text);
  return Number.isNaN(ms) ? null : ms;
};

/** 한 줄로 줄이고 max 글자에서 자른다 */
export const oneLine = (text: string, max = 160): string => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};
