import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, win32 } from 'node:path';
import { promisify } from 'node:util';
import { t } from 'i18next';
import type { AgentSession, LaunchResult } from '../shared/types';
import { arr, num, obj, str } from './json';
import { listProcesses, programName, type ProcessInfo } from './processes';

/*
 * zellij 칸 다루기 — Worker 세션에 /check 를 보내고, 끝낸 세션의 칸을 닫고, 카드를 누르면 그 칸으로 간다.
 * - AgentKing 으로 띄운 세션은 zellij 칸 안에서 돈다. 칸의 프로세스는 zellij 서버(`zellij --server {소켓 폴더}/{세션 이름}`)의 자손이다.
 * - 칸은 띄운 명령(terminal_command)으로 찾는다 — Worker 칸에는 `/start {Agent} …` 가 들어 있다. 칸 제목은 Claude 가 바꿔 버려 쓰지 않는다.
 */

const run = promisify(execFile);

/** zellij 명령 — Windows 에서 콘솔 창이 번쩍 뜨지 않게 숨긴다(macOS 는 이 옵션을 무시한다). wt.exe 는 창을 띄우는 것이라 run 으로 부른다 */
const runZellij = (zellij: string, args: string[]) => run(zellij, args, { windowsHide: true });

/** Windows 는 `"C:\…\zellij.exe" --server {경로}` 꼴로 본다 — 확인 필요 W2. 세션 이름은 경로 마지막 조각(win32.basename 은 / · \ 둘 다 가른다) */
const SERVER = /\bzellij(?:\.exe)?"?\s+--server\s+"?([^"\s]+)/;
/** 조상을 몇 대까지 거슬러 오르는가 — 보통 세션 → 칸 셸(zsh) → 서버로 2대면 닿는다 */
const MAX_DEPTH = 8;
/** 글을 쓴 뒤 Enter 까지 기다리는 시간 — 명령 자동완성 목록이 뜰 틈 */
const ENTER_DELAY_MS = 300;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** zellij 클라이언트 명령줄의 세션 이름 — `zellij -s {이름} …` · `zellij --session {이름}` · `zellij attach {이름}` */
const CLIENT_SESSION = /\s(?:-s|--session)\s+"?([^"\s]+)|\sattach\s+(?:-\S+\s+)*"?([^"\s-][^"\s]*)/;

/**
 * Windows 서버 소켓 파일 이름(예: f6eec61fe8b5) → 세션 이름. 소켓 이름은 세션 이름의 해시라 서버 명령줄로는 이름을 알 수 없다.
 * 서버를 띄운 zellij 클라이언트(launcher.ts 의 `zellij.exe -s {세션} -n {레이아웃}`)가 서버의 부모라 그 명령줄에서 읽는다.
 * 창을 닫아 클라이언트가 끝나도 서버가 살아 있는 동안은 이름이 같으므로 기억해 둔다. 키는 서버 pid · 시작 시각까지 넣는다(pid 재사용).
 * 261212 zellij 0.46.1 실측: 서버 `zellij.exe --server …\zellij\contract_version_1\6ae28f445d3a` 의 부모가 `zellij.exe -s ak-probe-1 -n …`
 */
const windowsServerNames = new Map<string, string>();

const windowsSessionName = (server: ProcessInfo, socketName: string, processes: Map<number, ProcessInfo>): string | null => {
  const key = `${socketName}:${server.pid}:${server.lstart}`;
  const known = windowsServerNames.get(key);
  if (known) return known;
  const client = processes.get(server.ppid);
  // Windows 는 부모가 끝나면 그 pid 를 다른 프로세스에 다시 준다 — 서버보다 늦게 뜬 '부모'는 클라이언트가 아니다
  const name = client && client.startedAt <= server.startedAt && programName(client.args) === 'zellij' ? CLIENT_SESSION.exec(client.args) : null;
  const session = name?.[1] ?? name?.[2];
  // 클라이언트 없이 뜬 서버(attach -b 등)이거나 클라이언트가 이미 끝났다 — 해시로는 zellij 명령을 보낼 수 없으니 칸 밖으로 본다
  if (!session) return null;
  windowsServerNames.set(key, session);
  return session;
};

/** 프로세스가 도는 zellij 세션 이름. zellij 칸 밖이면 null */
export function zellijSessionOf(pid: number, processes: Map<number, ProcessInfo>): string | null {
  let current = processes.get(pid);
  for (let depth = 0; current && depth < MAX_DEPTH; depth++) {
    const parent = processes.get(current.ppid);
    const server = parent && SERVER.exec(parent.args);
    if (server) {
      const socketName = win32.basename(server[1]);
      if (process.platform === 'linux') {
        // zellij 0.46은 소켓 이름을 해시로 만듭니다. 칸의 셸에는 실제 세션 이름이 있습니다.
        try {
          const env = readFileSync(`/proc/${current.pid}/environ`, 'utf8').split('\0');
          const name = env.find((value) => value.startsWith('ZELLIJ_SESSION_NAME='))?.slice('ZELLIJ_SESSION_NAME='.length);
          if (name) return name;
        } catch {
          // 칸이 이미 닫혔거나 셸을 거치지 않고 실행된 프로세스가 접근을 제한합니다.
        }
        if (/^[0-9a-f]{12}$/.test(socketName)) return null;
      }
      return process.platform === 'win32' ? windowsSessionName(parent, socketName, processes) : socketName;
    }
    current = parent;
  }
  return null;
}

interface Pane {
  id: number;
  /** 칸을 띄운 명령. 기본 셸 칸이면 빈 글 */
  command: string;
  focused: boolean;
}

/** zellij 세션의 터미널 칸(플러그인 · 끝난 칸은 뺀다) */
const listPanes = async (zellij: string, session: string): Promise<Pane[]> => {
  const { stdout } = await runZellij(zellij, ['-s', session, 'action', 'list-panes', '--all', '--json']);
  return arr(JSON.parse(stdout)).flatMap((value) => {
    const pane = obj(value);
    const id = num(pane?.id);
    if (!pane || id === null || pane.is_plugin !== false || pane.exited === true) return [];
    return [{ id, command: str(pane.terminal_command) ?? '', focused: pane.is_focused === true }];
  });
};

/** 세션이 도는 칸 — Worker 는 띄운 명령의 `/start {Agent}` 로 찾고, 그 밖은 칸이 하나뿐일 때만 */
const findPane = (panes: Pane[], session: AgentSession): Pane | null => {
  if (session.harness) {
    const start = new RegExp(`[/$]start\\s+${session.harness.agent}(?![A-Za-z0-9_])`);
    const matched = panes.filter((pane) => start.test(pane.command));
    return matched.length === 1 ? matched[0] : null;
  }
  return panes.length === 1 ? panes[0] : null;
};

/**
 * 세션이 돌던 칸을 닫는다. 닫았으면 true.
 * 마지막 칸이면 zellij 세션째 끝낸다 — 숨은 plugin 칸(zellij:link) 때문에 마지막 칸만 닫으면 빈 탭과 서버가 남는다.
 * zellij 가 끝나면 그 Ghostty 창도 닫힌다.
 */
export async function closePane(session: AgentSession, zellij: string): Promise<boolean> {
  if (!session.zellij) return false;
  try {
    const panes = await listPanes(zellij, session.zellij);
    const pane = findPane(panes, session);
    if (!pane) return false;
    if (panes.length === 1) await runZellij(zellij, ['kill-session', session.zellij]);
    else await runZellij(zellij, ['-s', session.zellij, 'action', 'close-pane', '--pane-id', `terminal_${pane.id}`]);
    return true;
  } catch {
    return false; // 그사이 zellij 세션이 끝났다
  }
}

const fail = (message: string): LaunchResult => ({ ok: false, message });

/**
 * zellij 세션을 보여 주는 터미널 앱의 pid(예: `open -na` 로 연 Ghostty 하나). 붙은 창이 없으면 null.
 * zellij 클라이언트(`zellij -s {세션}` · `zellij attach {세션}`)에서 조상으로 올라가 .app 안의 실행 파일을 찾는다.
 */
function terminalAppOf(zellijSession: string, processes: Map<number, ProcessInfo>): number | null {
  for (const candidate of processes.values()) {
    const words = candidate.args.split(/\s+/);
    // 로그인 셸로 띄우면 이름 앞에 '-' 가 붙는다. 서버(`zellij --server …`)는 창이 없다
    const isClient = basename(words[0].replace(/^-/, '')) === 'zellij' && !words.includes('--server') && words.includes(zellijSession);
    if (!isClient) continue;
    let current = processes.get(candidate.ppid);
    for (let depth = 0; current && depth < MAX_DEPTH; depth++) {
      if (current.args.includes('.app/Contents/MacOS/')) return current.pid;
      current = processes.get(current.ppid);
    }
  }
  return null;
}

/** zellij 세션에 붙은 클라이언트(`zellij -s {세션}`, 서버가 아닌 것)가 살아 있는가. 명령줄 첫 낱말은 따옴표 경로 · .exe 일 수 있다 */
const hasZellijClient = (zellijSession: string, processes: Map<number, ProcessInfo>): boolean =>
  [...processes.values()].some((candidate) => {
    const words = candidate.args.split(/\s+/);
    return programName(candidate.args) === 'zellij' && !words.includes('--server') && words.includes(zellijSession);
  });

/**
 * Windows: launcher.ts 가 창 이름 = zellij 세션 이름으로 열었으니 `wt -w {세션} focus-tab` 으로 그 창을 올린다.
 * wt 는 그 이름의 창이 없으면 빈 새 창을 만들 수 있어(확인 필요 W5) 먼저 zellij 클라이언트가 살아 있는지 본다.
 */
async function focusSessionWindows(session: AgentSession, zellijSession: string, zellij: string): Promise<LaunchResult> {
  try {
    if (!hasZellijClient(zellijSession, await listProcesses())) {
      return fail(t('main.focusNoWindow', { name: session.name, zellij: zellijSession }));
    }
    // 칸 목록 읽기 · 칸 초점이 안 돼도 창은 올린다 — 확인 필요 W3
    const panes = await listPanes(zellij, zellijSession).catch(() => []);
    const pane = findPane(panes, session);
    if (pane) await runZellij(zellij, ['-s', zellijSession, 'action', 'focus-pane-id', `terminal_${pane.id}`]).catch(() => undefined);
    await run('wt.exe', ['-w', zellijSession, 'focus-tab', '-t', '0']);
    return { ok: true, message: t('main.focused', { name: session.name }) };
  } catch (error) {
    return fail(t('main.focusFailed', { name: session.name, reason: (error as Error).message }));
  }
}

/**
 * 세션이 도는 칸으로 간다 — 칸에 초점을 주고, 그 창의 터미널 앱을 맨 앞으로 올린다.
 * 칸을 못 찾아도(같은 창에 Worker 가 아닌 칸이 여럿) 창은 올린다.
 * 앞으로 올리기는 System Events 에 부탁한다 — 처음 한 번 macOS 가 자동화 권한을 묻는다.
 */
export async function focusSession(session: AgentSession, zellij: string): Promise<LaunchResult> {
  if (!session.zellij) return fail(t('main.focusOutside', { name: session.name }));
  if (process.platform === 'win32') return focusSessionWindows(session, session.zellij, zellij);
  try {
    if (process.platform === 'linux') {
      const pane = findPane(await listPanes(zellij, session.zellij), session);
      if (!pane) return fail(t('main.checkNoPane', { name: session.name, zellij: session.zellij }));
      if (!pane.focused) await runZellij(zellij, ['-s', session.zellij, 'action', 'focus-pane-id', `terminal_${pane.id}`]);
      return { ok: true, message: t('main.focusedLinuxPane', { zellij: session.zellij }) };
    }
    const app = terminalAppOf(session.zellij, await listProcesses());
    if (app === null) return fail(t('main.focusNoWindow', { name: session.name, zellij: session.zellij }));

    const pane = findPane(await listPanes(zellij, session.zellij), session);
    // 이미 초점인 칸이면 zellij 가 오류(2)로 끝난다 — 칸 초점이 안 돼도 창은 올린다
    if (pane) await runZellij(zellij, ['-s', session.zellij, 'action', 'focus-pane-id', `terminal_${pane.id}`]).catch(() => undefined);
    await run('/usr/bin/osascript', ['-e', `tell application "System Events" to set frontmost of (first process whose unix id is ${app}) to true`]);
    return { ok: true, message: t('main.focused', { name: session.name }) };
  } catch (error) {
    return fail(t('main.focusFailed', { name: session.name, reason: (error as Error).message }));
  }
}

/** 칸에 글을 쓰고 Enter 를 누른다 */
const typeInto = async (zellij: string, zellijSession: string, pane: Pane, text: string): Promise<void> => {
  const action = ['-s', zellijSession, 'action'];
  const paneId = `terminal_${pane.id}`;
  await runZellij(zellij, [...action, 'write-chars', '--pane-id', paneId, text]);
  await sleep(ENTER_DELAY_MS);
  await runZellij(zellij, [...action, 'write', '--pane-id', paneId, '13']);
};

/** 세션의 칸에 /check(Codex 는 $check)를 쓰고 Enter 를 누른다. 일하는 중이면 Claude 가 줄 세워 뒀다가 처리한다 */
export async function sendCheck(session: AgentSession, zellij: string): Promise<LaunchResult> {
  if (!session.zellij) return fail(t('main.checkOutside', { name: session.name }));
  try {
    const pane = findPane(await listPanes(zellij, session.zellij), session);
    if (!pane) return fail(t('main.checkNoPane', { name: session.name, zellij: session.zellij }));

    const command = session.kind === 'codex' ? '$check' : '/check';
    // Codex에서 $check 뒤에 공백을 넣어야 Enter가 스킬 자동완성 대신 명령을 제출합니다.
    const input = session.kind === 'codex' ? `${command} ` : command;
    await typeInto(zellij, session.zellij, pane, input);
    return { ok: true, message: t('main.checkSent', { name: session.harness?.agent ?? session.name, command }) };
  } catch (error) {
    return fail(t('main.checkFailed', { reason: (error as Error).message }));
  }
}

/**
 * 오류로 멈춘 세션들의 칸에 "계속 진행해"(영어 화면이면 "Please continue")를 입력한다. 하나씩 차례로 보낸다.
 * zellij 칸 밖(IntelliJ 터미널 등)이거나 칸을 못 찾은 세션은 건너뛰고 이름을 알린다.
 */
export async function resumeSessions(sessions: AgentSession[], zellij: string): Promise<LaunchResult> {
  if (sessions.length === 0) return fail(t('main.resumeNone'));
  // 오류로 멈춘 세션에 보내는 말 — 화면 언어를 따른다
  const resumeText = t('main.resumeText');
  const sent: string[] = [];
  const skipped: string[] = [];
  for (const session of sessions) {
    if (!session.zellij) {
      skipped.push(session.name);
      continue;
    }
    try {
      const pane = findPane(await listPanes(zellij, session.zellij), session);
      if (!pane) {
        skipped.push(session.name);
        continue;
      }
      await typeInto(zellij, session.zellij, pane, resumeText);
      sent.push(session.name);
    } catch {
      skipped.push(session.name); // 그사이 zellij 세션이 끝났다
    }
  }
  const notes = [
    sent.length > 0 ? t('main.resumeSent', { count: sent.length, text: resumeText, names: sent.join(', ') }) : null,
    skipped.length > 0 ? t('main.resumeSkipped', { count: skipped.length, names: skipped.join(', ') }) : null,
  ];
  return { ok: skipped.length === 0, message: notes.filter(Boolean).join(' · ') };
}
