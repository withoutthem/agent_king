import { t } from 'i18next';
import type { CheckState } from '../../shared/types';

/** at 부터 now 까지 걸린 시간(예: 방금 · 42초 · 5분 · 2시간 3분). at 이 없으면 빈 글 */
export const elapsed = (at: number | null, now: number): string => {
  if (at === null) return '';
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 10) return t('time.justNow');
  if (seconds < 60) return t('time.seconds', { count: seconds });
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t('time.minutes', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('time.hoursMinutes', { hours, minutes: minutes % 60 });
  return t('time.days', { count: Math.floor(hours / 24) });
};

/** 걸린 시간 → 「5분 전」. 「방금」은 그대로, 빈 글은 빈 글 */
export const ago = (time: string): string => (!time || time === t('time.justNow') ? time : t('time.ago', { time }));

/** 걸린 시간 → 「5분째」. 「방금」은 그대로, 빈 글은 빈 글 */
export const running = (time: string): string => (!time || time === t('time.justNow') ? time : t('time.running', { time }));

/** /check 결과 — label: 짧은 글(배지), detail: 설명 */
export const checkStatus = (check: CheckState, busy: boolean): { label: string; detail: string; color: 'success' | 'error' | 'info' | 'default' } => {
  if (check.result === 'pass') return { label: t('check.pass'), detail: t('check.passDetail'), color: 'success' };
  if (check.result === 'fail') return { label: t('check.fail'), detail: t('check.failDetail'), color: 'error' };
  if (busy) return { label: t('check.running'), detail: t('check.runningDetail'), color: 'info' };
  return { label: t('check.unknown'), detail: t('check.unknownDetail'), color: 'default' };
};


/** 홈 폴더를 ~ 로 줄인다 */
export const shortPath = (path: string): string => path.replace(/^\/Users\/[^/]+/, '~');

/** 경로의 마지막 조각 */
export const lastSegment = (path: string): string => path.split('/').filter(Boolean).pop() ?? path;
