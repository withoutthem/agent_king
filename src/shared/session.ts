import type { AgentSession } from './types';

/**
 * 쉬는 중 — 입력을 기다리지만 사람이 볼 일은 없는 세션. 「쉬는 세션 종료」가 끄는 대상이다.
 * 확인 필요(질문 · 아직 (종료) 하지 않은 Worker)와 에러로 멈춤은 사람이 이어 갈 세션이라 뺀다.
 */
export const isResting = (session: AgentSession): boolean => session.state === 'idle' && !session.waiting && session.error === null;
