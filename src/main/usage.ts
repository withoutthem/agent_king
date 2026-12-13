import type { AgentStatus, WeeklyLimit } from '../shared/types';
import { num } from './json';

export const emptyStatus = (): AgentStatus => ({ model: null, effort: null, contextPercent: null, contextTokens: null });

export function weeklyLimit(used: unknown, observedAt: number | null, resetsAt: number | null): WeeklyLimit | null {
  const percent = num(used);
  if (percent === null || percent < 0 || percent > 100 || observedAt === null || observedAt <= 0) return null;
  // 한도를 모두 쓴 경우에만 100%로 표시합니다.
  return { usedPercent: Math.floor(percent), observedAt, resetsAt };
}

/** 같은 공급자의 여러 세션이 본 계정 한도 중 최신 관측값만 고릅니다. */
export function latestWeekly(samples: Iterable<WeeklyLimit | null>, now = Date.now()): WeeklyLimit | null {
  let latest: WeeklyLimit | null = null;
  for (const sample of samples) {
    if (!sample || (sample.resetsAt ?? sample.observedAt + 7 * 86_400_000) <= now) continue;
    if (!latest || sample.observedAt > latest.observedAt) latest = sample;
  }
  return latest;
}
