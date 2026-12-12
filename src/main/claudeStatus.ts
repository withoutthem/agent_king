import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { WeeklyLimit } from '../shared/types';
import { num, obj, str, time, type Json } from './json';
import { latestWeekly, weeklyLimit } from './usage';

function readJson(path: string): Json | null {
  try {
    return obj(JSON.parse(readFileSync(path, 'utf8')));
  } catch {
    return null;
  }
}

/** Claude가 /usage로 갱신하는 계정 한도입니다. 설정 파일이 바뀔 때만 다시 읽습니다. */
const configPath = join(homedir(), '.claude.json');
let configMtime = -1;
let accountLimit: WeeklyLimit | null = null;
function cachedAccountLimit(): WeeklyLimit | null {
  let mtime: number;
  try {
    mtime = statSync(configPath).mtimeMs;
  } catch {
    return null;
  }
  if (mtime !== configMtime) {
    const config = readJson(configPath);
    const cache = obj(config?.cachedUsageUtilization);
    const week = obj(obj(cache?.utilization)?.seven_day);
    accountLimit = cache?.accountUuid && cache.accountUuid === obj(config?.oauthAccount)?.accountUuid
      ? weeklyLimit(week?.utilization, num(cache.fetchedAtMs), time(week?.resets_at))
      : null;
    if (config) configMtime = mtime;
  }
  return accountLimit;
}

/** 공유 캐시를 쓰는 터미널 상태줄과 Claude의 계정 캐시 중 최근 표본을 사용합니다. */
export function claudeAccountLimit(): WeeklyLimit | null {
  const cache = readJson(join(homedir(), '.claude', 'usage-sync', 'cache.json'));
  const updated = num(cache?.updated);
  const reset = num(cache?.reset_7d);
  const terminal = updated === null || reset === null ? null : weeklyLimit(cache?.week, updated * 1000, reset * 1000);
  return latestWeekly([cachedAccountLimit(), terminal]);
}

/** 상태줄 연동을 켠 세션의 Claude 원본 값입니다. 같은 대화를 재개해도 옛 프로세스의 값은 쓰지 않습니다. */
export function claudeStatusLine(sessionId: string, startedAt: number) {
  const data = readJson(join(homedir(), '.claude', 'session-env', sessionId, 'agentking-status.json'));
  const at = num(data?.at);
  if (!data || at === null || at < startedAt) return null;
  const percent = num(data.ctx);
  const reset = num(data.resetsAt);
  return {
    at,
    model: str(data.model),
    effort: str(data.effort),
    contextPercent: percent !== null && percent >= 0 && percent <= 100 ? Math.round(percent) : null,
    weekly: weeklyLimit(data.weekUsed, num(data.weekObservedAt), reset === null ? time(data.resetsAt) : reset * 1000),
  };
}
