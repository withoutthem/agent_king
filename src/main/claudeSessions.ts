import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { t } from 'i18next';
import type { AgentSession, SessionState } from '../shared/types';
import { Conversation } from './conversation';
import { arr, num, obj, oneLine, str, time, type Json } from './json';
import { JsonlTail } from './jsonlTail';
import type { ProcessInfo } from './processes';
import { zellijSessionOf } from './zellij';

/*
 * Claude Code 세션 감시.
 * - ~/.claude/sessions/{pid}.json: 떠 있는 세션마다 하나 — 세션 id · 띄운 폴더 · 이름 · 상태(busy · idle).
 *   세션이 끝나도 파일이 남을 수 있어 pid 와 프로세스 시작 시각(procStart)이 지금 프로세스와 맞는 것만 산 것으로 본다.
 * - ~/.claude/projects/{폴더}/{세션 id}.jsonl: 대화 기록 — 마지막 명령 · 지금 도는 도구 · 제목을 여기서 읽는다.
 */

const CLAUDE_DIR = join(homedir(), '.claude');
const SESSIONS_DIR = join(CLAUDE_DIR, 'sessions');
const PROJECTS_DIR = join(CLAUDE_DIR, 'projects');

const SESSION_ID = /^[0-9a-f-]{36}$/i;

interface SessionFile {
  pid: number;
  sessionId: string;
  cwd: string;
  name: string | null;
  status: string | null;
  startedAt: number;
  procStart: string | null;
  statusUpdatedAt: number | null;
}

const readdir = (dir: string): string[] => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};

const readSessionFile = (path: string): SessionFile | null => {
  let data: Json | null;
  try {
    data = obj(JSON.parse(readFileSync(path, 'utf8')));
  } catch {
    return null;
  }
  const pid = num(data?.pid);
  const sessionId = str(data?.sessionId);
  const cwd = str(data?.cwd);
  if (!data || !pid || pid <= 0 || !sessionId || !SESSION_ID.test(sessionId) || !cwd) return null;
  return {
    pid,
    sessionId,
    cwd,
    name: str(data.name),
    status: str(data.status),
    startedAt: num(data.startedAt) ?? 0,
    procStart: str(data.procStart),
    statusUpdatedAt: num(data.statusUpdatedAt),
  };
};

/*
 * Windows: procStart 는 .NET ticks 글로 보고됐고 listProcesses 의 lstart 도 ticks 글이라 그대로 견준다(docs/windows-설계.md §3-2).
 * 확인 필요 W4: 정밀도가 달라(끝자리 반올림 등) 완전 일치가 깨지면 win32 에서만 10ms(100000 ticks) 이내를 같다고 본다 — 실기 결과를 보고 정한다.
 */
const sameStart = (a: string, b: string): boolean => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();

/** 세션 파일의 프로세스가 아직 떠 있다 — pid 가 다른 프로그램에 다시 쓰였으면 시작 시각이 달라 걸러진다 */
const isAlive = (session: SessionFile, processes: Map<number, ProcessInfo>): boolean => {
  const running = processes.get(session.pid);
  if (!running) return false;
  // procStart 없는 옛 판정의 \bclaude\b 는 Windows 의 `C:\…\claude.exe` 에도 맞는다(261210 node 로 확인)
  return session.procStart ? sameStart(running.lstart, session.procStart) : /\bclaude\b/.test(running.args);
};

/** 사람에게 묻는 도구 — 답을 받을 때까지 세션이 멈춰 있다 */
const ASK_TOOL = 'AskUserQuestion';

/** 도구 호출 한 줄 설명(예: Bash · 작업 트리 상태 보기 · Edit · App.tsx) */
const describeTool = (name: string, input: Json): string => {
  if (name === ASK_TOOL) {
    const question = str(obj(arr(input.questions)[0])?.question);
    return question ? `${t('activity.asking')} · ${oneLine(question, 120)}` : t('activity.asking');
  }
  const file = str(input.file_path) ?? str(input.notebook_path);
  if (file) return `${name} · ${basename(file)}`;
  const mcp = /^mcp__(.+?)__(.+)$/.exec(name);
  if (mcp) return `${mcp[1]} · ${mcp[2]}`;
  const detail =
    str(input.description) ?? str(input.command) ?? str(input.pattern) ?? str(input.query) ?? str(input.url) ?? str(input.skill) ?? str(input.prompt);
  return detail ? `${name} · ${oneLine(detail, 120)}` : name;
};

/** 시스템이 넣은 글(<local-command-stdout> · <system-reminder> 등) — 사용자가 보낸 명령이 아니다 */
const SYSTEM_TAG = /^<[a-z]+-[a-z-]+[ >]/;

/** 사용자 메시지 글 → 보낸 명령. 명령이 아니면 null */
const promptText = (text: string): string | null => {
  const command = /<command-name>([^<]*)<\/command-name>/.exec(text);
  if (command) {
    const args = /<command-args>([\s\S]*?)<\/command-args>/.exec(text)?.[1] ?? '';
    return `${command[1]} ${args}`.trim();
  }
  const bash = /<bash-input>([\s\S]*?)<\/bash-input>/.exec(text);
  if (bash) return `! ${bash[1]}`;
  if (SYSTEM_TAG.test(text.trimStart())) return null;
  return text.replace(/<\/?pasted_content[^>]*>/g, ' '); // 붙여 넣은 글은 감싼 태그만 뺀다
};

const INTERRUPTED = '[Request interrupted';

const applyUser = (entry: Json, at: number | null, conversation: Conversation): void => {
  // isMeta · promptSource system = 스킬 본문 · 다른 세션이 보낸 알림처럼 시스템이 넣은 메시지
  const fromSystem = entry.isMeta === true || entry.isCompactSummary === true || entry.promptSource === 'system';
  const content = obj(entry.message)?.content;
  const texts = typeof content === 'string' ? [content] : [];
  for (const block of arr(content)) {
    const part = obj(block);
    if (part?.type === 'tool_result') {
      const id = str(part.tool_use_id);
      if (id) conversation.toolFinished(id);
    } else if (part?.type === 'text') {
      texts.push(str(part.text) ?? '');
    }
  }
  if (fromSystem) return;
  for (const text of texts) {
    if (text.startsWith(INTERRUPTED)) {
      conversation.endTurn();
      continue;
    }
    const prompt = promptText(text);
    if (prompt) conversation.prompt(prompt, at, true);
  }
};

/**
 * 다시 시도하면 풀릴 오류 — 연결 실패(ENOTFOUND 등) · 응답 끊김 · 잠자기 · 529 과부하가 모두 server_error 다.
 * authentication_failed · billing_error · rate_limit 은 "계속 진행해" 로 안 풀린다
 */
const RETRYABLE_ERROR = 'server_error';

const applyAssistant = (entry: Json, at: number | null, conversation: Conversation): void => {
  // 오류도 assistant 줄로 남는다(isApiErrorMessage · error · 글 "API Error: …")
  if (entry.isApiErrorMessage === true) {
    const text = arr(obj(entry.message)?.content)
      .map((block) => str(obj(block)?.text) ?? '')
      .join(' ');
    conversation.failed(text || t('activity.apiError'), at, entry.error === RETRYABLE_ERROR);
    return;
  }
  for (const block of arr(obj(entry.message)?.content)) {
    const part = obj(block);
    if (!part) continue;
    if (part.type === 'thinking' || part.type === 'redacted_thinking') {
      conversation.event(t('activity.thinking'), at);
    } else if (part.type === 'text') {
      const text = str(part.text)?.trim();
      if (text) conversation.reply(text, at);
    } else if (part.type === 'tool_use') {
      const id = str(part.id);
      const name = str(part.name);
      if (id && name) conversation.toolStarted(id, describeTool(name, obj(part.input) ?? {}), at, name === ASK_TOOL);
    }
  }
};

const applyEntry = (entry: Json, conversation: Conversation): void => {
  if (entry.isSidechain === true) return; // 서브에이전트의 대화
  const at = time(entry.timestamp);
  switch (entry.type) {
    case 'ai-title': {
      const title = str(entry.aiTitle);
      if (title) conversation.title = oneLine(title, 80);
      return;
    }
    case 'attachment': {
      // 일하는 중에 사람이 보낸 명령 — 차례가 끝나기 전이라 도는 도구는 그대로 둔다.
      // 다른 세션이 보낸 알림도 같은 줄로 들어오므로 보낸 쪽(origin)이 사람인 것만 쓴다
      const attachment = obj(entry.attachment);
      if (attachment?.type !== 'queued_command' || obj(attachment.origin)?.kind !== 'human') return;
      const prompt = promptText(str(attachment.prompt) ?? '');
      if (prompt) conversation.prompt(prompt, at, false);
      return;
    }
    case 'user':
      applyUser(entry, at, conversation);
      return;
    case 'assistant':
      applyAssistant(entry, at, conversation);
      return;
  }
};

/** 기록이 커서 끝만 읽을 때 앞머리에서는 맡은 harness(첫 /start)만 찾는다 */
const scanHead = (entry: Json, conversation: Conversation): void => {
  if (entry.type !== 'user' || entry.isMeta === true || entry.isSidechain === true) return;
  const content = obj(entry.message)?.content;
  if (typeof content !== 'string') return;
  const prompt = promptText(content);
  if (prompt) conversation.detectHarness(prompt);
};

interface Followed {
  tail: JsonlTail;
  conversation: Conversation;
}

export class ClaudeWatcher {
  /** 세션 id → 이어 읽는 대화 기록 */
  private readonly followed = new Map<string, Followed>();
  private readonly transcriptPaths = new Map<string, string>();

  read(processes: Map<number, ProcessInfo>): AgentSession[] {
    const sessions: AgentSession[] = [];
    const alive = new Set<string>();

    for (const file of readdir(SESSIONS_DIR)) {
      if (!file.endsWith('.json')) continue;
      const session = readSessionFile(join(SESSIONS_DIR, file));
      if (!session || !isAlive(session, processes)) continue;
      alive.add(session.sessionId);

      const state: SessionState = session.status === 'busy' ? 'busy' : 'idle';
      const conversation = this.follow(session.sessionId);
      sessions.push({
        id: `claude:${session.pid}`,
        kind: 'claude',
        pid: session.pid,
        name: session.name ?? `claude-${session.pid}`,
        cwd: session.cwd,
        state,
        startedAt: session.startedAt,
        title: conversation?.title ?? null,
        activity: conversation
          ? conversation.activity(state, session.statusUpdatedAt)
          : { text: state === 'busy' ? t('activity.working') : t('activity.waitingInput'), at: session.statusUpdatedAt },
        lastPrompt: conversation?.lastPrompt ?? null,
        harness: conversation?.harness ?? null,
        task: conversation?.task ?? null,
        check: conversation?.check ?? null,
        waiting: conversation?.asking ?? false, // 쉬는 Worker 는 monitor 가 harness 를 읽은 뒤 더한다
        // 다시 시도하는 동안은 busy 다 — 쉬고 있을 때만 멈춘 것이다
        error: state === 'idle' ? (conversation?.error ?? null) : null,
        zellij: zellijSessionOf(session.pid, processes),
      });
    }

    for (const sessionId of this.followed.keys()) {
      if (!alive.has(sessionId)) this.followed.delete(sessionId);
    }
    return sessions;
  }

  /** 대화 기록을 이어 읽는다. 기록이 아직 없으면(첫 명령 전) null */
  private follow(sessionId: string): Conversation | null {
    const path = this.findTranscript(sessionId);
    if (!path) return null;

    let followed = this.followed.get(sessionId);
    if (!followed || followed.tail.path !== path) {
      followed = { tail: new JsonlTail(path), conversation: new Conversation() };
      this.followed.set(sessionId, followed);
    }
    try {
      const read = followed.tail.read();
      if (read.reset) followed.conversation = new Conversation();
      for (const entry of read.head) scanHead(entry, followed.conversation);
      for (const entry of read.entries) applyEntry(entry, followed.conversation);
    } catch {
      // 기록이 옮겨졌거나 지워졌다 — 다음 주기에 다시 찾는다
      this.followed.delete(sessionId);
      this.transcriptPaths.delete(sessionId);
      return null;
    }
    return followed.conversation;
  }

  private findTranscript(sessionId: string): string | null {
    const cached = this.transcriptPaths.get(sessionId);
    if (cached && existsSync(cached)) return cached;
    for (const folder of readdir(PROJECTS_DIR)) {
      const path = join(PROJECTS_DIR, folder, `${sessionId}.jsonl`);
      if (existsSync(path)) {
        this.transcriptPaths.set(sessionId, path);
        return path;
      }
    }
    return null;
  }
}
