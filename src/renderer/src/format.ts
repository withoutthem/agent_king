import type { CheckState } from '../../shared/types';

/** at 부터 now 까지 걸린 시간(예: 방금 · 42초 · 5분 · 2시간 3분). at 이 없으면 빈 글 */
export const elapsed = (at: number | null, now: number): string => {
  if (at === null) return '';
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 10) return '방금';
  if (seconds < 60) return `${seconds}초`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}분`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 ${minutes % 60}분`;
  return `${Math.floor(hours / 24)}일`;
};

/** /check 결과 — label: 짧은 글(배지), detail: 설명 */
export const checkStatus = (check: CheckState, busy: boolean): { label: string; detail: string; color: 'success' | 'error' | 'info' | 'default' } => {
  if (check.result === 'pass') return { label: '🎉 통과', detail: '/check 통과 — 미해결 결함 없음', color: 'success' };
  if (check.result === 'fail') return { label: '💀 결함', detail: '/check 미해결 결함이 남았습니다', color: 'error' };
  if (busy) return { label: 'check 중', detail: '/check 보고를 기다리는 중', color: 'info' };
  return { label: 'check ?', detail: '/check 보고 없이 멈췄습니다 — 중간에 멈췄거나 묻고 있습니다', color: 'default' };
};

/** 홈 폴더를 ~ 로 줄인다 */
export const shortPath = (path: string): string => path.replace(/^\/Users\/[^/]+/, '~');

/** 경로의 마지막 조각 */
export const lastSegment = (path: string): string => path.split('/').filter(Boolean).pop() ?? path;
