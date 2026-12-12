// Claude 상태줄 입력에서 AgentKing이 표시할 값만 세션별로 저장합니다.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const input = readFileSync(0, 'utf8');
const pipe = process.argv.includes('--pipe');
if (pipe) process.stdout.write(input);
try {
  const data = JSON.parse(input);
  const week = data.rate_limits?.seven_day;
  const status = {
    at: Date.now(),
    model: data.model?.display_name ?? data.model?.id,
    effort: data.effort?.level,
    ctx: data.context_window?.used_percentage,
    apiDuration: data.cost?.total_api_duration_ms,
    weekObservedAt: Date.now(),
    weekUsed: week?.used_percentage,
    resetsAt: week?.resets_at,
  };
  if (!pipe) {
    const ctx = status.ctx == null ? null : `ctx ${status.ctx}%`;
    const left = status.weekUsed == null ? null : `7d left ${Math.round(100 - status.weekUsed)}%`;
    console.log([status.model, status.effort, left, ctx].filter(Boolean).join(' · '));
  }
  if (/^[0-9a-f-]{36}$/i.test(data.session_id)) {
    const dir = join(homedir(), '.claude', 'session-env', data.session_id);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const path = join(dir, 'agentking-status.json');
    // 유휴 세션이 상태줄을 다시 그려도 이전 한도 값의 관측 시각은 그대로 둡니다.
    if (existsSync(path)) {
      let previous;
      try { previous = JSON.parse(readFileSync(path, 'utf8')); } catch { /* 다음 표본으로 복구합니다. */ }
      if (previous?.weekObservedAt && previous.apiDuration === status.apiDuration &&
          previous.weekUsed === status.weekUsed && previous.resetsAt === status.resetsAt) {
        status.weekObservedAt = previous.weekObservedAt;
      }
    }
    const temp = `${path}.${process.pid}.tmp`;
    writeFileSync(temp, JSON.stringify(status), { mode: 0o600 });
    renameSync(temp, path);
  }
} catch {
  // 저장할 수 없어도 연결된 터미널 상태줄은 계속 동작합니다.
}
