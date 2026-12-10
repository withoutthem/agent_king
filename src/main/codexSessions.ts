import { closeSync, openSync, readdirSync, readSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { t } from 'i18next';
import type { AgentSession } from '../shared/types';
import { Conversation } from './conversation';
import { arr, obj, oneLine, str, time, type Json } from './json';
import { JsonlTail } from './jsonlTail';
import { listOpenFiles, type ProcessInfo } from './processes';
import { zellijSessionOf } from './zellij';

/*
 * Codex CLI 세션 감시.
 * - 떠 있는 codex 프로세스를 ps 로 찾고, lsof 로 작업 폴더(띄운 폴더)와 열어 둔 대화 기록을 읽는다.
 * - 대화 기록: ~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl. 첫 줄(session_meta)에 폴더 · 만든 시각이 있다.
 *   프로세스가 기록을 열어 두지 않았으면 같은 폴더에서 그 프로세스가 뜬 뒤 만든 기록으로 짝짓는다
 *   (그 기록이 만들어지기 직전에 뜬 프로세스의 것으로 보되 프로세스마다 처음 기록 하나만 — 몇 초 간격으로 띄운 Worker 도, 끝난 Codex 의 기록도 섞이지 않는다).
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
  const program = running.args.split(' ')[0];
  return basename(program) === 'codex' && !program.includes('.app/') && !/\s(app-server|exec-server|mcp-server)\b/.test(running.args);
};

const readFirstLine = (path: string): Json | null => {
  const fd = openSync(path, 'r');
  try {
    const buffer = Buffer.alloc(FIRST_LINE_LIMIT);
    const read = readSync(fd, buffer, 0, FIRST_LINE_LIMIT, 0);
    const newline = buffer.subarray(0, read).indexOf(0x0a);
    if (newline === -1) return null;
    return obj(JSON.parse(buffer.subarray(0, newline).toString('utf8')));
  } catch {
    return null;
  } finally {
    closeSync(fd);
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
  /** busy · idle 로 바뀐 시각 */
  since: number | null;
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

  async read(processes: Map<number, ProcessInfo>): Promise<AgentSession[]> {
    // codex 가 띄운 codex(자식)는 같은 세션이라 뺀다
    const clis = [...processes.values()].filter((running) => isCodexCli(running) && !isCodexCli(processes.get(running.ppid)));
    if (clis.length === 0) {
      this.followed.clear();
      return [];
    }

    const openFiles = await listOpenFiles(clis.map((running) => running.pid));
    const cwdOf = (pid: number): string | null => openFiles.get(pid)?.cwd ?? null;
    const rollouts = this.matchRollouts(clis, openFiles, cwdOf);

    const sessions: AgentSession[] = [];
    for (const running of clis) {
      const cwd = cwdOf(running.pid);
      if (!cwd) continue; // 그사이 끝났다
      const rollout = rollouts.get(running.pid);
      const followed = rollout ? this.follow(rollout) : null;
      const state = followed?.busy ? 'busy' : 'idle';
      sessions.push({
        id: `codex:${running.pid}`,
        kind: 'codex',
        pid: running.pid,
        name: `codex-${running.pid}`,
        cwd,
        state,
        startedAt: running.startedAt,
        title: null,
        activity: followed ? followed.conversation.activity(state, followed.since) : { text: t('activity.waitingInput'), at: running.startedAt },
        lastPrompt: followed?.conversation.lastPrompt ?? null,
        harness: followed?.conversation.harness ?? null,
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
    return sessions;
  }

  /** 프로세스마다 대화 기록 경로. 아직 기록이 없으면(첫 명령 전) 빠진다 */
  private matchRollouts(
    clis: ProcessInfo[],
    openFiles: Map<number, { files: string[] }>,
    cwdOf: (pid: number) => string | null,
  ): Map<number, string> {
    const matched = new Map<number, string>();

    // 1) 열어 둔 기록
    for (const running of clis) {
      const file = openFiles.get(running.pid)?.files.find((name) => name.startsWith(CODEX_SESSIONS_DIR) && name.endsWith('.jsonl'));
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
        if (cwdOf(running.pid) !== meta.cwd || running.startedAt > meta.createdAt + START_SLACK_MS) continue;
        if (!owner || running.startedAt > owner.startedAt) owner = running;
      }
      if (owner && !matched.has(owner.pid)) matched.set(owner.pid, meta.path);
    }
    return matched;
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
    // codex-tui · codex_exec 처럼 CLI 가 만든 것만. 「Codex Desktop」 앱 기록은 뺀다
    const fromCli = /^codex[-_]/.test(str(payload?.originator) ?? '');
    const meta = cwd && createdAt && fromCli ? { path, cwd, createdAt } : null;
    // 첫 줄을 쓰는 중이라 못 읽었으면 기억하지 않고 다음에 다시 읽는다
    if (meta || payload) this.metas.set(path, meta);
    return meta;
  }

  private follow(path: string): Followed | null {
    let followed = this.followed.get(path);
    if (!followed) {
      followed = { tail: new JsonlTail(path), conversation: new Conversation(), busy: false, since: null };
      this.followed.set(path, followed);
    }
    try {
      const read = followed.tail.read();
      if (read.reset) Object.assign(followed, { conversation: new Conversation(), busy: false, since: null });
      for (const entry of read.head) {
        if (entry.type === 'event_msg') applyHead(entry, followed.conversation);
      }
      for (const entry of read.entries) applyEntry(entry, followed);
    } catch {
      this.followed.delete(path);
      return null;
    }
    return followed;
  }
}
