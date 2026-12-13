import { closeSync, openSync, readdirSync, readSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { t } from 'i18next';
import type { AgentSession, WeeklyLimit } from '../shared/types';
import { Conversation, harnessFromPrompt } from './conversation';
import { arr, num, obj, oneLine, str, time, type Json } from './json';
import { JsonlTail } from './jsonlTail';
import { samePath } from './harness';
import { listOpenFiles, programName, type OpenFiles, type ProcessInfo } from './processes';
import { zellijSessionOf } from './zellij';
import { emptyStatus, latestWeekly, weeklyLimit } from './usage';

/*
 * Codex CLI 세션 감시.
 * - 떠 있는 codex 프로세스를 ps 로 찾고, lsof 로 작업 폴더(띄운 폴더)와 열어 둔 대화 기록을 읽는다.
 * - 대화 기록: ~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl. 첫 줄(session_meta)에 폴더 · 만든 시각이 있다.
 *   프로세스가 기록을 열어 두지 않았으면 같은 폴더에서 그 프로세스가 뜬 뒤 만든 기록으로 짝짓는다
 *   (그 기록이 만들어지기 직전에 뜬 프로세스의 것으로 보되 프로세스마다 처음 기록 하나만 — 몇 초 간격으로 띄운 Worker 도, 끝난 Codex 의 기록도 섞이지 않는다).
 *   Windows 는 lsof 가 없어 이 보장이 약하다 — matchRolloutsWindows 주석 참고.
 */

const CODEX_SESSIONS_DIR = join(homedir(), '.codex', 'sessions');
const ROLLOUT_FILE = /^rollout-.*\.jsonl$/;
/** 며칠 전 폴더까지 짝지을 기록을 찾는가 */
const LOOKBACK_DAYS = 7;
/** 첫 줄(session_meta)을 읽는 한도 — 지침이 들어 있어 수십 KB 다 */
const FIRST_LINE_LIMIT = 1024 * 1024;
/** ps 시작 시각은 초 단위라 그만큼 봐준다 */
const START_SLACK_MS = 1000;

interface RolloutMeta {
  path: string;
  cwd: string;
  createdAt: number;
}

/** 사용자가 띄운 codex CLI — ChatGPT 앱 안의 codex 와 app-server 같은 서버 프로세스는 뺀다 */
const isCodexCli = (running: ProcessInfo | undefined): boolean => {
  if (!running) return false;
  // Windows: 첫 낱말이 "C:\…\codex.exe" 꼴 — programName 이 따옴표 · .exe 를 뗀다. .app/ 검사는 macOS 전용이라 뺀다
  // 확인 필요 W7: npm 설치본에서 node 가 띄우는 실제 실행 파일 이름이 codex.exe 인지
  if (process.platform === 'win32') return programName(running.args) === 'codex' && !/\s(app-server|exec-server|mcp-server)\b/.test(running.args);
  const program = running.args.split(' ')[0];
  return (running.command === 'codex' || basename(program) === 'codex') && !program.includes('.app/') && !/\s(app-server|exec-server|mcp-server)\b/.test(running.args);
};

/** 명령줄의 작업 폴더 인자 `-C X` · `--cd X` · `--cd=X`. X 는 큰따옴표 · 작은따옴표로 감쌀 수 있다 */
const CD_ARG = /(?:^|\s)(?:-C\s+|--cd(?:\s+|=))("[^"]*"|'[^']*'|\S+)/;

/** AgentKing이 마지막 인자로 넘긴 Worker 시작 명령입니다. */
const workerPromptOf = (args: string): string | undefined =>
  /(?:^|\s)["']?(\$start [A-Za-z0-9_]+Agent [^\s"']+)["']?\s*$/.exec(args)?.[1];

/**
 * 명령줄에서 작업 폴더를 읽는다(Windows 전용 — lsof 가 없어 cwd 를 여기서 얻는다). 없으면 null.
 * 예: `codex.exe -C "C:\a b"` → `C:\a b`, `codex.exe --cd=C:\a` → `C:\a`
 * 확인 필요 W7: PowerShell · npm(node) 을 거친 뒤 실제 명령줄에 남는 -C 의 따옴표 모양
 */
const cdArgOf = (args: string): string | null => {
  const value = CD_ARG.exec(args)?.[1];
  if (!value) return null;
  const unquoted = /^(["']).*\1$/.test(value) ? value.slice(1, -1) : value;
  return unquoted || null;
};

const readFirstLine = (path: string): Json | null => {
  let fd: number | undefined;
  try {
    fd = openSync(path, 'r');
    const buffer = Buffer.alloc(FIRST_LINE_LIMIT);
    const read = readSync(fd, buffer, 0, FIRST_LINE_LIMIT, 0);
    const newline = buffer.subarray(0, read).indexOf(0x0a);
    if (newline === -1) return null;
    return obj(JSON.parse(buffer.subarray(0, newline).toString('utf8')));
  } catch {
    return null;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
};

/** 날짜 폴더 경로(YYYY/MM/DD) — 폴더 이름은 이 맥의 날짜다 */
const dayFolder = (date: Date): string =>
  join(CODEX_SESSIONS_DIR, String(date.getFullYear()), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0'));

/** 도구 호출 한 줄 설명 — exec 는 JS 코드 안의 cmd, JSON 인자는 알아볼 만한 칸 하나만 */
const describeTool = (name: string, input: string): string => {
  const cmd = /\bcmd\s*:\s*(["'`])((?:\\.|(?!\1).)*)\1/.exec(input)?.[2];
  if (cmd) return `${name} · ${oneLine(cmd, 120)}`;
  try {
    const args = obj(JSON.parse(input));
    const command = args?.command;
    const detail = Array.isArray(command)
      ? command.join(' ')
      : (str(args?.cmd) ?? str(command) ?? str(args?.task_name) ?? str(args?.target) ?? str(args?.title) ?? str(args?.path));
    return detail ? `${name} · ${oneLine(detail, 120)}` : name;
  } catch {
    return name;
  }
};

interface Followed {
  tail: JsonlTail;
  conversation: Conversation;
  busy: boolean;
  weekly: WeeklyLimit | null;
  /** busy · idle 로 바뀐 시각 */
  since: number | null;
}

/** Codex TUI의 context-used는 고정 프롬프트 12,000토큰을 제외한 남은 비율의 보수입니다. */
const BASELINE_TOKENS = 12_000;
const WEEK_MINUTES = 7 * 24 * 60;

function readUsage(entry: Json, followed: Followed): void {
  const payload = obj(entry.payload);
  if (!payload) return;
  const status = followed.conversation.status;
  if (entry.type === 'compacted' || (entry.type === 'event_msg' && payload.type === 'context_compacted')) {
    status.contextPercent = null;
    status.contextTokens = null;
    return;
  }
  if (entry.type === 'turn_context') {
    const model = str(payload.model);
    if (model && model !== status.model) {
      status.contextPercent = null;
      status.contextTokens = null;
    }
    status.model = model ?? status.model;
    status.effort = str(payload.effort) ?? str(obj(obj(payload.collaboration_mode)?.settings)?.reasoning_effort);
    return;
  }
  if (entry.type !== 'event_msg' || payload.type !== 'token_count') return;
  const info = obj(payload.info);
  const used = num(obj(info?.last_token_usage)?.total_tokens);
  const window = num(info?.model_context_window);
  if (used !== null && used >= 0) {
    status.contextTokens = used;
    status.contextPercent = null;
    if (window !== null && window > 0) {
      const available = window - BASELINE_TOKENS;
      const remaining = available <= 0 ? 0 : Math.min(1, Math.max(0, (window - used) / available));
      status.contextPercent = 100 - Math.round(remaining * 100);
    }
  }
  const limits = obj(payload.rate_limits);
  if (!limits || (limits.limit_id != null && limits.limit_id !== 'codex')) return;
  for (const value of [limits.primary, limits.secondary]) {
    const period = obj(value);
    if (period?.window_minutes !== WEEK_MINUTES) continue;
    const reset = num(period.resets_at);
    const sample = weeklyLimit(period.used_percent, time(entry.timestamp), reset === null ? null : reset * 1000);
    if (sample) followed.weekly = latestWeekly([followed.weekly, sample]);
  }
}

const applyEntry = (entry: Json, followed: Followed): void => {
  const at = time(entry.timestamp);
  const payload = obj(entry.payload);
  if (!payload) return;
  const { conversation } = followed;

  if (entry.type === 'event_msg') {
    switch (payload.type) {
      case 'task_started':
        followed.busy = true;
        followed.since = at;
        return;
      case 'task_complete':
      case 'turn_aborted':
        followed.busy = false;
        followed.since = at;
        conversation.endTurn();
        return;
      case 'user_message': {
        const message = str(payload.message);
        if (message) conversation.prompt(message, at, true);
        return;
      }
      case 'item_completed': {
        const item = obj(payload.item);
        const text = arr(item?.content)
          .map((part) => str(obj(part)?.text) ?? '')
          .join(' ')
          .trim();
        if (!text) return;
        if (item?.type === 'UserMessage') conversation.prompt(text, at, true);
        else if (item?.type === 'AgentMessage') conversation.reply(text, at);
        return;
      }
    }
  } else if (entry.type === 'response_item') {
    switch (payload.type) {
      case 'function_call':
      case 'custom_tool_call': {
        const id = str(payload.call_id);
        const name = str(payload.name);
        if (id && name) conversation.toolStarted(id, describeTool(name, str(payload.arguments) ?? str(payload.input) ?? ''), at);
        return;
      }
      case 'function_call_output':
      case 'custom_tool_call_output': {
        const id = str(payload.call_id);
        if (id) conversation.toolFinished(id);
        return;
      }
      case 'reasoning':
        conversation.event(t('activity.thinking'), at);
        return;
    }
  }
};

/** 기록이 커서 끝만 읽을 때 앞머리에서는 맡은 harness(첫 $start)만 찾는다 */
const applyHead = (entry: Json, conversation: Conversation): void => {
  const payload = obj(entry.payload);
  const item = obj(payload?.item);
  if (payload?.type === 'user_message') conversation.detectHarness(str(payload.message) ?? '');
  if (payload?.type === 'item_completed' && item?.type === 'UserMessage') {
    for (const part of arr(item.content)) conversation.detectHarness(str(obj(part)?.text) ?? '');
  }
};

export class CodexWatcher {
  /** 기록 경로 → 이어 읽는 대화 기록 */
  private readonly followed = new Map<string, Followed>();
  /** 기록 경로 → 첫 줄 정보(codex CLI 기록이 아니면 null) */
  private readonly metas = new Map<string, RolloutMeta | null>();

  weekly: WeeklyLimit | null = null;

  async read(processes: Map<number, ProcessInfo>): Promise<AgentSession[]> {
    // codex 가 띄운 codex(자식)는 같은 세션이라 뺀다
    const clis = [...processes.values()].filter((running) => isCodexCli(running) && !isCodexCli(processes.get(running.ppid)));
    if (clis.length === 0) {
      this.followed.clear();
      this.weekly = null;
      return [];
    }

    const openFiles = await listOpenFiles(clis);
    const cwdOf = (pid: number): string | null => openFiles.get(pid)?.cwd ?? null;
    const rollouts = this.matchRollouts(clis, openFiles, cwdOf);
    if (process.platform === 'win32') this.fillCwdWindows(clis, rollouts, openFiles);

    const sessions: AgentSession[] = [];
    for (const running of clis) {
      const cwd = cwdOf(running.pid);
      if (!cwd) continue; // 그사이 끝났다
      const rollout = rollouts.get(running.pid);
      const followed = rollout ? this.follow(rollout) : null;
      const state = followed?.busy ? 'busy' : 'idle';
      // 대화 기록이 아직 없어도 시작 명령으로 카드 이름과 $check를 보낼 칸을 찾습니다.
      const prompt = openFiles.get(running.pid)?.workerPrompt ?? workerPromptOf(running.args);
      const harness = followed?.conversation.harness ?? harnessFromPrompt(prompt ?? '');
      sessions.push({
        id: `codex:${running.pid}`,
        kind: 'codex',
        pid: running.pid,
        name: `codex-${running.pid}`,
        cwd,
        state,
        status: { ...(followed?.conversation.status ?? emptyStatus()) },
        startedAt: running.startedAt,
        title: null,
        activity: followed ? followed.conversation.activity(state, followed.since) : { text: t('activity.waitingInput'), at: running.startedAt },
        lastPrompt: followed?.conversation.lastPrompt ?? null,
        harness,
        task: followed?.conversation.task ?? null,
        check: followed?.conversation.check ?? null,
        waiting: false, // 쉬는 Worker 는 monitor 가 harness 를 읽은 뒤 더한다
        error: null, // Codex 기록에서 네트워크 오류가 어떻게 남는지 아직 못 봤다
        zellij: zellijSessionOf(running.pid, processes),
      });
    }

    const used = new Set(rollouts.values());
    for (const path of this.followed.keys()) {
      if (!used.has(path)) this.followed.delete(path);
    }
    this.weekly = latestWeekly([this.weekly, ...Array.from(this.followed.values(), (item) => item.weekly)]);
    return sessions;
  }

  /** 프로세스마다 대화 기록 경로. 아직 기록이 없으면(첫 명령 전) 빠진다 */
  private matchRollouts(
    clis: ProcessInfo[],
    openFiles: Map<number, OpenFiles>,
    cwdOf: (pid: number) => string | null,
  ): Map<number, string> {
    if (process.platform === 'win32') return this.matchRolloutsWindows(clis);
    const matched = new Map<number, string>();

    // 1) Codex가 본 작업과 권한 검토 기록을 함께 열어 두므로 파일 순서에 의존하지 않습니다.
    for (const running of clis) {
      const file = openFiles.get(running.pid)?.files.find(
        (name) => name.startsWith(CODEX_SESSIONS_DIR) && ROLLOUT_FILE.test(basename(name)) && this.readMeta(name) !== null,
      );
      if (file) matched.set(running.pid, file);
    }

    // 2) 나머지는 기록마다 "같은 폴더에서 그 기록 직전에 뜬 프로세스"의 것으로 본다. 오래된 기록부터 보고, 프로세스마다 처음 짝지은 기록을 지킨다.
    //    그 뒤의 기록은 이미 끝난 다른 Codex 의 것일 수 있다(그 프로세스는 ps 에 없으니 살아 있는 이 프로세스가 "직전에 뜬 프로세스"로 보인다).
    //    남의 기록을 붙이면 일하는 세션이 쉬는 중 · 남의 harness 로 보여 정리 버튼에 끝날 수 있다.
    //    대신 같은 프로세스가 /new 로 새 기록을 만들면 옛 기록을 계속 본다 — lsof 로 기록을 못 찾을 때만 생기는 일이다.
    const unmatched = clis.filter((running) => !matched.has(running.pid));
    if (unmatched.length === 0) return matched;
    const taken = new Set(matched.values());
    const earliest = Math.min(...unmatched.map((running) => running.startedAt));
    const candidates = this.recentRollouts(earliest).filter((meta) => !taken.has(meta.path));
    for (const meta of candidates.sort((a, b) => a.createdAt - b.createdAt)) {
      let owner: ProcessInfo | null = null;
      for (const running of unmatched) {
        const cwd = cwdOf(running.pid);
        if (!cwd || !samePath(cwd, meta.cwd) || running.startedAt > meta.createdAt + START_SLACK_MS) continue;
        const prompt = openFiles.get(running.pid)?.workerPrompt ?? workerPromptOf(running.args);
        if (prompt) {
          if (this.matchesWorker(meta.path, prompt)) {
            owner = running;
            break;
          }
          continue;
        }
        if (!owner || running.startedAt > owner.startedAt) owner = running;
      }
      if (owner && !matched.has(owner.pid)) matched.set(owner.pid, meta.path);
    }
    return matched;
  }

  /** 같은 폴더에서 동시에 뜬 Worker도 첫 명령의 Agent와 차수로 구별합니다. */
  private matchesWorker(path: string, prompt: string): boolean {
    const ref = this.follow(path)?.conversation.harness;
    return !!ref && prompt.normalize('NFC') === `$start ${ref.agent} ${ref.folder}`.normalize('NFC');
  }

  /**
   * Windows 짝짓기 — lsof 가 없어 열어 둔 기록(1번)은 못 찾으므로 2번 규칙만 쓴다.
   * 명령줄에 -C 폴더가 있으면 기록 폴더와 견주고, 없으면 폴더 조건 없이 시작 시각만 본다.
   * 아직 짝이 없는 프로세스 중에서, 폴더가 맞는 프로세스를 먼저 고른다 — -C 없는 Codex 가 나중에 떠도 짝 없는 Worker 의 기록을 가로채지 않게.
   * 한계(설계 §3-3, macOS 와 다르다):
   * - 폴더가 맞는 Worker 가 이미 짝이 있으면 그 폴더의 뒤 기록(/new · 끝난 Codex 의 것)이 -C 없는 Codex 에 붙을 수 있다.
   * - 시작 명령을 알 수 없는 세션끼리는 시작 시각으로만 가릅니다.
   */
  private matchRolloutsWindows(clis: ProcessInfo[]): Map<number, string> {
    const matched = new Map<number, string>();
    const earliest = Math.min(...clis.map((running) => running.startedAt));
    for (const meta of this.recentRollouts(earliest).sort((a, b) => a.createdAt - b.createdAt)) {
      let owner: ProcessInfo | null = null; // -C 폴더가 기록 폴더와 같은 프로세스
      let guess: ProcessInfo | null = null; // -C 가 없어 폴더를 모르는 프로세스
      for (const running of clis) {
        // 이미 짝지은 프로세스는 후보에서 뺀다 — 같은 폴더의 다른 Codex 가 받을 기록을 막지 않게
        if (matched.has(running.pid) || running.startedAt > meta.createdAt + START_SLACK_MS) continue;
        const cd = cdArgOf(running.args);
        if (cd === null) {
          if (!guess || running.startedAt > guess.startedAt) guess = running;
        } else if (samePath(cd, meta.cwd)) {
          const prompt = workerPromptOf(running.args);
          if (prompt) {
            if (!this.matchesWorker(meta.path, prompt)) continue;
            owner = running;
            break;
          }
          if (!owner || running.startedAt > owner.startedAt) owner = running;
        }
      }
      const chosen = owner ?? guess;
      if (chosen) matched.set(chosen.pid, meta.path);
    }
    return matched;
  }

  /**
   * Windows 는 lsof 가 없어 openFiles 가 비어 있다(cwd 를 모른다).
   * 명령줄 -C 폴더 → 짝지은 기록 첫 줄의 폴더 차례로 cwd 를 채워, read 의 다음 줄들이 macOS 와 똑같이 쓰게 한다.
   * 둘 다 없으면(첫 명령 전 · AgentKing 밖에서 띄운 Codex) 비워 두어 세션에서 빠진다 — 설계 §3-3 c 의 한계.
   */
  private fillCwdWindows(clis: ProcessInfo[], rollouts: Map<number, string>, openFiles: Map<number, OpenFiles>): void {
    for (const running of clis) {
      const rollout = rollouts.get(running.pid);
      const cwd = cdArgOf(running.args) ?? (rollout ? this.metas.get(rollout)?.cwd : null) ?? null;
      if (cwd) openFiles.set(running.pid, { cwd, files: [] });
    }
  }

  /** since(ms) 날짜부터 오늘까지 폴더의 codex CLI 기록. 최대 LOOKBACK_DAYS 일 */
  private recentRollouts(since: number): RolloutMeta[] {
    const metas: RolloutMeta[] = [];
    const days = Math.min(LOOKBACK_DAYS, Math.ceil((Date.now() - since) / 86_400_000) + 1);
    for (let day = 0; day < days; day++) {
      const folder = dayFolder(new Date(Date.now() - day * 86_400_000));
      let files: string[];
      try {
        files = readdirSync(folder);
      } catch {
        continue;
      }
      for (const file of files) {
        if (!ROLLOUT_FILE.test(file)) continue;
        const meta = this.readMeta(join(folder, file));
        if (meta && meta.createdAt + START_SLACK_MS >= since) metas.push(meta);
      }
    }
    return metas;
  }

  private readMeta(path: string): RolloutMeta | null {
    if (this.metas.has(path)) return this.metas.get(path) ?? null;
    const payload = obj(readFirstLine(path)?.payload);
    const cwd = str(payload?.cwd);
    const createdAt = time(payload?.timestamp);
    // 권한 검토와 서브에이전트도 originator가 codex-tui입니다. IDE 터미널의 본 작업은 source가 vscode일 수 있습니다.
    const auxiliary =
      obj(payload?.source)?.subagent != null || payload?.thread_source === 'guardian_review' || payload?.thread_source === 'subagent';
    const fromCli = !auxiliary && /^codex[-_]/.test(str(payload?.originator) ?? '');
    const meta = cwd && createdAt && fromCli ? { path, cwd, createdAt } : null;
    // 첫 줄을 쓰는 중이라 못 읽었으면 기억하지 않고 다음에 다시 읽는다
    if (meta || payload) this.metas.set(path, meta);
    return meta;
  }

  private follow(path: string): Followed | null {
    let followed = this.followed.get(path);
    if (!followed) {
      followed = { tail: new JsonlTail(path), conversation: new Conversation(), busy: false, since: null, weekly: null };
      this.followed.set(path, followed);
    }
    try {
      const read = followed.tail.read();
      if (read.reset) Object.assign(followed, { conversation: new Conversation(), busy: false, since: null, weekly: null });
      for (const entry of read.head) {
        readUsage(entry, followed);
        if (entry.type === 'event_msg') applyHead(entry, followed.conversation);
      }
      for (const entry of read.entries) {
        readUsage(entry, followed);
        applyEntry(entry, followed);
      }
    } catch {
      this.followed.delete(path);
      return null;
    }
    return followed;
  }
}
