import { t } from 'i18next';
import type { CheckState, HarnessRef, SessionState, SessionTask, Stamped } from '../shared/types';
import { oneLine } from './json';
import { emptyStatus } from './usage';

/**
 * Worker 의 첫 명령 — Claude 는 `/start {Agent} {폴더}`, Codex 는 `$start {Agent} {폴더}`.
 * 폴더는 `/` 나 `\`(Windows) 가 든 낱말만 — `$start StatusAgent 하다 말았는데 …` 처럼 뒤에 말을 붙인 경우를 폴더로 읽지 않게
 */
const START_COMMAND = /^[/$]start\s+([A-Za-z0-9_]+Agent)(?:\s+(\S*[\\/]\S*))?/;

export function harnessFromPrompt(text: string): HarnessRef | null {
  const match = START_COMMAND.exec(text.trim());
  return match ? { agent: match[1], folder: match[2]?.replace(/\/+$/, '') ?? null } : null;
}

/** 분배 · 검수 명령 — `/distribute 3 frontend 위주` · `/audit 261208-2차` */
const TASK_COMMAND = /^[/$](distribute|audit)(?:\s+(.*))?$/;
const CHECK_COMMAND = /^[/$]check\b/;

/** 결과를 기다리는 도구 호출 */
interface PendingTool extends Stamped {
  /** 사람에게 묻는 도구(AskUserQuestion) */
  asks: boolean;
}

/** 대화 기록에서 읽어 낸 상태 — Claude · Codex 공용 */
export class Conversation {
  status = emptyStatus();
  statusAt = 0;
  contextAt = 0;
  title: string | null = null;
  lastPrompt: Stamped | null = null;
  harness: HarnessRef | null = null;
  task: SessionTask | null = null;
  check: CheckState | null = null;
  /** 차례가 오류로 끝났다 — 다시 시도하면 풀릴 오류만. 다음 명령이나 움직임이 오면 지운다 */
  error: Stamped | null = null;
  /** 결과가 아직 안 온 도구 호출. 호출 id → 설명 */
  private readonly pending = new Map<string, PendingTool>();
  /** 가장 최근 움직임(생각 · 말 · 도구) */
  private lastEvent: Stamped | null = null;

  /**
   * 사용자가 보낸 명령.
   * newTurn = 새 차례를 여는 명령이다 — 끝나지 않은 도구 호출을 비운다. 일하는 중에 줄을 서 둔 명령은 false.
   */
  prompt(text: string, at: number | null, newTurn: boolean): void {
    const line = oneLine(text, 300);
    if (!line) return;
    this.lastPrompt = { text: line, at };
    this.error = null;
    if (newTurn) this.pending.clear();
    this.detectHarness(line);
    const task = TASK_COMMAND.exec(line);
    if (task) this.task = { kind: task[1] as SessionTask['kind'], args: task[2]?.trim() ?? '' };
    if (CHECK_COMMAND.test(line)) this.check = { result: 'running', at };
  }

  /** 첫 `/start` 명령에서 맡은 harness 를 읽는다. 한 번 정해지면 바꾸지 않는다 */
  detectHarness(text: string): void {
    this.harness ??= harnessFromPrompt(text);
  }

  toolStarted(id: string, text: string, at: number | null, asks = false): void {
    const call = { text, at, asks };
    this.pending.set(id, call);
    this.lastEvent = call;
    this.error = null;
  }

  toolFinished(id: string): void {
    this.pending.delete(id);
  }

  event(text: string, at: number | null): void {
    this.lastEvent = { text, at };
    this.error = null;
  }

  /** 차례가 오류로 끝났다. retryable = 다시 시도하면 풀릴 오류(네트워크 · 서버) */
  failed(text: string, at: number | null, retryable: boolean): void {
    this.pending.clear();
    this.error = retryable ? { text: oneLine(text, 200), at } : null;
  }

  /** 에이전트가 한 말. /check 보고는 끝에 이모지 줄을 쏜다 — 💀 면 미해결 결함, 🎉 면 통과 */
  reply(text: string, at: number | null): void {
    this.event(`${t('activity.speaking')} · ${oneLine(text, 100)}`, at);
    if (this.check?.result !== 'running') return;
    if (text.includes('💀')) this.check = { result: 'fail', at };
    else if (text.includes('🎉')) this.check = { result: 'pass', at };
  }

  /** 차례가 끝났다(답을 마쳤거나 사용자가 멈췄다) */
  endTurn(): void {
    this.pending.clear();
  }

  /** 사람에게 물어 놓고 답을 기다린다 */
  get asking(): boolean {
    return [...this.pending.values()].some((call) => call.asks);
  }

  /** 지금 하는 일 — 결과를 기다리는 도구 중 가장 최근 것, 없으면 마지막 움직임 */
  activity(state: SessionState, idleSince: number | null): Stamped {
    if (state === 'idle') return { text: t('activity.waitingInput'), at: idleSince };
    let latest: Stamped | null = null;
    for (const call of this.pending.values()) {
      if (!latest || (call.at ?? 0) >= (latest.at ?? 0)) latest = call;
    }
    const current = latest ?? this.lastEvent ?? { text: t('activity.working'), at: null };
    return { text: current.text, at: current.at };
  }
}
