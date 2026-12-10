import { t } from 'i18next';
import type { AgentSession, LaunchResult } from '../shared/types';
import { listProcesses, type ProcessInfo } from './processes';
import { closePane } from './zellij';

/*
 * 세션 종료 — 세션 하나 · 폴더 묶음 · 차수 Worker · 모두 같은 길로 끝낸다.
 * 1. 세션 프로세스에 SIGTERM 을 보낸다(Claude · Codex 가 스스로 정리하고 끝나게). 3초 안에 안 끝나면 SIGKILL 한다.
 * 2. 세션이 띄운 하위 프로세스(MCP 서버 · Bash 도구 · 백그라운드 명령 등)가 남았으면 같은 순서로 끝낸다.
 *    하위 프로세스는 신호를 보내기 전에 적어 둔다 — 세션이 끝나면 부모가 launchd 로 바뀌어 더는 찾을 수 없다.
 * 3. zellij 칸에서 돌던 세션은 그 칸을 닫는다(마지막 칸이면 zellij 세션 · Ghostty 창째). 같은 창의 칸을 차례로 닫게 하나씩 한다.
 * 4. 끝에 다시 보고 그래도 남은 것이 있으면 알린다.
 * pid 가 다른 프로그램에 다시 쓰였을 수 있어 시작 시각까지 같아야 같은 프로세스로 본다.
 * zellij 밖의 터미널(IntelliJ 터미널 등)은 그대로 남는다.
 * 이 앱을 띄운 세션(Claude 세션 안에서 npm run dev 로 띄운 개발 앱)은 끝내지 않는다 — 앱도 같이 끝난다.
 */

const GRACE_MS = 3000;
/** SIGKILL 뒤 프로세스가 사라지기를 기다리는 시간 */
const KILL_WAIT_MS = 1000;
const CHECK_MS = 250;

interface Target {
  pid: number;
  lstart: string;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** 신호를 보낸다. 그사이 끝났으면 false */
const signal = (pid: number, name: NodeJS.Signals): boolean => {
  try {
    process.kill(pid, name);
    return true;
  } catch {
    return false;
  }
};

/** 아직 도는 것(끝나는 중 · 좀비는 listProcesses 가 이미 뺐다) */
const stillRunning = async (targets: Target[]): Promise<Target[]> => {
  if (targets.length === 0) return [];
  const now = await listProcesses();
  return targets.filter((target) => now.get(target.pid)?.lstart === target.lstart);
};

/** 모두 끝나거나 ms 가 지날 때까지 기다린다. 남은 것을 돌려준다 */
const waitExit = async (targets: Target[], ms: number): Promise<Target[]> => {
  let running = targets;
  for (let waited = 0; waited < ms && running.length > 0; waited += CHECK_MS) {
    await sleep(CHECK_MS);
    running = await stillRunning(running);
  }
  return running;
};

/*
 * Windows 의 kill 은 정상 종료 신호가 아니다 — 어느 신호든 즉시 강제 종료(TerminateProcess)라 기다림이 뜻이 없다(docs/windows-설계.md §3-7, D3).
 * 바로 끝내고 사라졌는지만 본다. forced 는 0 으로 둔다(알림의 "강제 종료 N" 이 늘 뜨지 않게).
 * 확인 필요 W6: waitExit 는 250ms 쉬고 listProcesses(PowerShell 한 번)를 부르기를 최대 4번 한다 — PowerShell 이 느리면 기다림이 1초보다 길어진다.
 */
const terminateWindows = async (targets: Target[]): Promise<{ forced: number; alive: Target[] }> => {
  const signaled = targets.filter((target) => signal(target.pid, 'SIGKILL'));
  return { forced: 0, alive: await waitExit(signaled, KILL_WAIT_MS) };
};

/** SIGTERM → 3초 기다림 → 남은 것 SIGKILL. 강제 종료한 수와 그래도 남은 것을 돌려준다 */
const terminate = async (targets: Target[]): Promise<{ forced: number; alive: Target[] }> => {
  if (process.platform === 'win32') return terminateWindows(targets);
  const signaled = targets.filter((target) => signal(target.pid, 'SIGTERM'));
  const stubborn = await waitExit(signaled, GRACE_MS);
  for (const target of stubborn) signal(target.pid, 'SIGKILL');
  return { forced: stubborn.length, alive: await waitExit(stubborn, KILL_WAIT_MS) };
};

/**
 * Windows 는 부모가 끝나도 자식의 ppid 를 그대로 두고, 그 pid 를 다른 프로세스에 다시 준다.
 * 그래서 부모보다 먼저 뜬 '자식'은 예전 부모의 고아다 — 하위로 보면 관계없는 프로그램까지 끝낸다.
 */
const isStaleChild = (child: ProcessInfo, parent: ProcessInfo | undefined): boolean =>
  process.platform === 'win32' && (!parent || child.startedAt < parent.startedAt);

/** roots 아래 모든 하위 프로세스(roots 자신은 빼고, 겹치지 않게) */
const descendantsOf = (roots: number[], processes: Map<number, ProcessInfo>): Target[] => {
  const all = [...processes.values()];
  const seen = new Set(roots);
  const queue = [...roots];
  const found: Target[] = [];
  while (queue.length > 0) {
    const parent = queue.shift();
    for (const child of all) {
      if (child.ppid !== parent || seen.has(child.pid)) continue;
      if (parent !== undefined && isStaleChild(child, processes.get(parent))) continue;
      seen.add(child.pid);
      queue.push(child.pid);
      found.push({ pid: child.pid, lstart: child.lstart });
    }
  }
  return found;
};

/** 이 앱의 조상 pid — 이 안의 세션을 끝내면 앱도 같이 끝난다 */
const appAncestors = (processes: Map<number, ProcessInfo>): Set<number> => {
  const pids = new Set<number>();
  for (let pid = process.ppid; pid > 1 && !pids.has(pid); pid = processes.get(pid)?.ppid ?? 0) pids.add(pid);
  return pids;
};

export async function killSessions(sessions: AgentSession[], zellij: string): Promise<LaunchResult> {
  const before = await listProcesses();
  const host = appAncestors(before);
  const kept = sessions.filter((session) => host.has(session.pid));
  const roots = sessions.flatMap((session) => {
    const running = before.get(session.pid);
    return running && !host.has(session.pid) ? [{ session, name: session.name, pid: session.pid, lstart: running.lstart }] : [];
  });
  const keptNote = kept.length > 0 ? t('main.killKept', { names: kept.map((session) => session.name).join(', ') }) : null;
  if (roots.length === 0) {
    return { ok: false, message: [t('main.killNone'), keptNote].filter(Boolean).join(' · ') };
  }

  const children = descendantsOf(roots.map((root) => root.pid), before);
  const sessionResult = await terminate(roots);
  // 세션이 스스로 정리하고 끝났으면 하위 프로세스도 이미 없다. 남은 것만 끝낸다
  const childResult = await terminate(await stillRunning(children));

  let closed = 0;
  const inZellij = roots.filter((root) => root.session.zellij);
  for (const root of inZellij) {
    if (await closePane(root.session, zellij)) closed++;
  }

  const forced = sessionResult.forced + childResult.forced;
  const alive = [...sessionResult.alive, ...childResult.alive];
  const childrenDone = children.length - childResult.alive.length;
  const notes = [
    t('main.killDone', { count: roots.length, names: roots.map((root) => root.name).join(', ') }),
    childrenDone > 0 ? t('main.killChildren', { count: childrenDone }) : null,
    closed > 0 ? t('main.killPanesClosed', { count: closed }) : null,
    inZellij.length > closed ? t('main.killPanesMissing', { count: inZellij.length - closed }) : null,
    forced > 0 ? t('main.killForced', { count: forced }) : null,
    alive.length > 0 ? t('main.killAlive', { count: alive.length, pids: alive.map((target) => target.pid).join(', ') }) : null,
    keptNote,
  ];
  return { ok: alive.length === 0, message: notes.filter(Boolean).join(' · ') };
}
