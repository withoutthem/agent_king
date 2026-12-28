import { execFile, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { t } from 'i18next';
import type { LaunchRequest, LaunchResult, ModelChoice, Snapshot } from '../shared/types';
import type { Config } from './config';
import { executablePath } from './cliInstalled';

/*
 * Ghostty 새 창에서 zellij 레이아웃으로 에이전트를 띄운다.
 * - pane 마다 저장소 폴더에서 `sleep {간격}; {명령}; exec zsh` 를 돌린다(끝나도 셸로 남는다).
 * - 창 하나 = 최대 10칸(5열 × 2행). 2칸이면 좌우로 나눈다.
 * - 레이아웃 파일은 임시 폴더에 띄울 때마다 새 이름으로 쓴다(이미 떠 있는 창의 레이아웃 파일과 겹치지 않게).
 * - Windows 는 Ghostty 대신 Windows Terminal 창, zsh 대신 powershell.exe 칸이다(…Windows 함수).
 */

const run = promisify(execFile);

const LAYOUT_DIR = join(tmpdir(), 'agentking');
let linuxLayoutDir: string | undefined;
const PANES_PER_WINDOW = 10;

const AGENT_NAME = /^[A-Za-z0-9_]+Agent$/;
/** 분배 의도 글자 수 한도 — 명령 한 줄에 들어간다 */
const MAX_INTENT = 200;

interface Pane {
  name: string;
  command: string;
  delay: number;
}

/** 셸 작은따옴표 글 */
const shellQuote = (value: string): string => `'${value.replaceAll("'", `'\\''`)}'`;

/** KDL 큰따옴표 글 */
const kdlString = (value: string): string => `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

/**
 * PowerShell 작은따옴표 글 — 안의 작은따옴표는 두 번 쓴다. 작은따옴표 안에서는 `$` 가 풀리지 않아 Codex 의 `$start` 가 그대로 간다.
 * PowerShell 은 ‘ ’ ‚ ‛ 도 작은따옴표로 읽으므로 같이 두 번 쓴다.
 */
export const psQuote = (value: string): string => `'${value.replace(/['‘’‚‛]/g, (quote) => quote + quote)}'`;

/**
 * PowerShell 5.1 은 exe · cmd 에 인자를 넘길 때 안의 `"` 를 이스케이프하지 않아 인자가 갈라진다(분배 의도 글에 `"` 가 들어올 때).
 * 받는 쪽(CommandLineToArgvW)이 읽도록 `\"` 로 미리 바꾼다 — `"` 앞의 `\` 는 두 배로.
 * exe 용이다 — .cmd 는 cmd.exe 가 먼저 줄을 읽어 맞지 않는다(아래 CMD_SPECIAL).
 */
const nativeArg = (value: string): string => value.replace(/(\\*)"/g, '$1$1\\"');

/** cmd.exe 가 따옴표 · 명령 구분 · 변수로 읽는 글자. codex.cmd 로 띄울 때 프롬프트에 있으면 명령이 갈라진다 */
const CMD_SPECIAL = /["&|<>^%]/g;

/** Windows 칸 명령 — `& '{경로}' …` 꼴. Codex 는 폴더를 `-C` 로 넘긴다(codexSessions.ts 가 명령줄에서 읽는다). 확인 필요 W7 */
export const agentCommandWindows = (config: Config, model: ModelChoice, prompt: string, cwd: string): string => {
  if (model.cli === 'codex') {
    const dollarPrompt = prompt.replace(/^\//, '$');
    // 기본값 codex.cmd 는 cmd.exe 를 거친다 — 위험한 글자를 빈칸으로 바꿔 넘긴다
    const codexPrompt = /\.cmd$/i.test(config.programs.codex) ? dollarPrompt.replace(CMD_SPECIAL, ' ') : dollarPrompt;
    return ['&', psQuote(config.programs.codex), '-C', psQuote(cwd), '-m', psQuote(model.id), config.codexFlags, psQuote(nativeArg(codexPrompt))].filter(Boolean).join(' ');
  }
  return ['&', psQuote(config.programs.claude), '--model', psQuote(model.id), psQuote(nativeArg(prompt))].join(' ');
};

/** 에이전트 하나를 띄우는 명령. prompt 는 `/명령 …` 꼴 — Codex 는 같은 스킬을 `$명령` 으로 부른다 */
const agentCommand = (config: Config, model: ModelChoice, prompt: string, cwd: string): string => {
  if (process.platform === 'win32') return agentCommandWindows(config, model, prompt, cwd);
  if (model.cli === 'codex') {
    const codexPrompt = prompt.replace(/^\//, '$');
    const dir = process.platform === 'linux' ? ['-C', shellQuote(cwd)] : [];
    return [shellQuote(config.programs.codex), ...dir, '-m', shellQuote(model.id), config.codexFlags, shellQuote(codexPrompt)].filter(Boolean).join(' ');
  }
  return [shellQuote(config.programs.claude), '--model', shellQuote(model.id), shellQuote(prompt)].join(' ');
};

/** Windows 칸 — powershell.exe 가 기다렸다가 명령을 돌린다. -NoExit 이 `exec zsh` 처럼 끝나도 셸로 남긴다. 확인 필요 W1 */
export const paneKdlWindows = (pane: Pane, cwd: string): string => {
  const script = `Start-Sleep -Seconds ${pane.delay}; ${pane.command}`;
  return [
    `            pane command="powershell.exe" name=${kdlString(pane.name)} cwd=${kdlString(cwd)} {`,
    `                args "-NoLogo" "-NoExit" "-Command" ${kdlString(script)}`,
    '            }',
  ].join('\n');
};

const paneKdl = (pane: Pane, cwd: string): string => {
  if (process.platform === 'win32') return paneKdlWindows(pane, cwd);
  const program = process.platform === 'linux' ? '/bin/bash' : '/bin/zsh';
  const shell = `sleep ${pane.delay}; ${pane.command}; exec ${program}`;
  return [
    `            pane command=${kdlString(program)} name=${kdlString(pane.name)} cwd=${kdlString(cwd)} {`,
    `                args "-lic" ${kdlString(shell)}`,
    '            }',
  ].join('\n');
};

/** 열마다 2칸씩 위아래로. 2칸뿐이면 좌우로 1칸씩 */
const layoutKdl = (panes: Pane[], cwd: string): string => {
  const rows = panes.length === 2 ? 1 : 2;
  const columns: string[] = [];
  for (let first = 0; first < panes.length; first += rows) {
    const column = panes.slice(first, first + rows).map((pane) => paneKdl(pane, cwd));
    columns.push(['        pane split_direction="horizontal" {', ...column, '        }'].join('\n'));
  }
  return [
    '// AgentKing 이 띄울 때마다 새로 쓰는 파일',
    'layout {',
    '    tab name="agents" {',
    '        pane split_direction="vertical" {',
    ...columns,
    '        }',
    '    }',
    '}',
    '',
  ].join('\n');
};

const timestamp = (): string => {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, '0');
  return `${two(now.getMonth() + 1)}${two(now.getDate())}${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
};

/** 연 창 수 — 같은 초에 두 번 띄워도 zellij 세션 · 레이아웃 이름이 겹치지 않게 이름에 붙인다 */
let windowCount = 0;

/**
 * Windows Terminal 새 창 인자 — 창 이름 = zellij 세션 이름. zellij.ts 가 `wt -w {세션} focus-tab` 으로 이 창을 올린다.
 * wt.exe 는 인자 속 `;` 를 명령 구분자로 읽어 막는다. 빈칸 있는 경로가 되는지는 확인 필요 W1.
 */
export const wtNewTabArgs = (zellij: string, cwd: string, session: string, layout: string): string[] => {
  if ([zellij, cwd, session, layout].some((value) => value.includes(';'))) throw new Error("Path contains ';' which Windows Terminal cannot pass");
  return ['-w', session, 'new-tab', '--title', session, '-d', cwd, zellij, '-s', session, '-n', layout];
};

/** Windows: 창마다 Windows Terminal 을 연다. 인자를 다 만든 뒤에 연다 — `;` 로 막혀 창이 반만 뜨지 않게 */
const openWindowsTerminals = async (config: Config, cwd: string, windows: { session: string; layout: string }[]): Promise<number> => {
  const argsList = windows.map(({ session, layout }) => wtNewTabArgs(config.programs.zellij, cwd, session, layout));
  for (const args of argsList) await run('wt.exe', args);
  return windows.length;
};

/** Ptyxis는 창을 닫을 때까지 실행될 수 있어 zellij 세션이 준비되는 시점에 반환합니다. */
async function openLinuxTerminal(zellij: string, cwd: string, session: string, layout: string): Promise<void> {
  const ptyxis = executablePath('ptyxis');
  const terminal = ptyxis ?? executablePath('gnome-terminal');
  if (!terminal) throw new Error(t('main.linuxTerminalMissing'));
  const child = spawn(terminal, [
    ptyxis ? '--new-window' : '--window', `--working-directory=${cwd}`, '--', zellij, '-s', session, '-n', layout,
  ], { detached: true, stdio: 'ignore' });
  await new Promise<void>((resolve, reject) => {
    child.once('error', reject);
    child.once('spawn', resolve);
  });
  child.unref();
  const until = Date.now() + 10_000;
  while (Date.now() < until && !child.exitCode && !child.signalCode) {
    const list = await run(zellij, ['list-sessions', '--short', '--no-formatting'], { timeout: 1500 }).catch(() => null);
    if (list?.stdout.split(/\r?\n/).includes(session)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(t('main.linuxSessionFailed', { session }));
}

/**
 * pane 들을 10칸씩 나눠 창마다 레이아웃을 쓰고 Ghostty 창을 연다. 연 창 수를 돌려준다.
 * 세션 이름은 짧아야 한다 — macOS 는 zellij 소켓 경로(소켓 폴더 + 세션 이름)를 104바이트 미만으로 막는다.
 * 이 Mac 은 소켓 폴더가 79자라 이름은 24자까지다. 예: ak-start-1209132524-1 (21자)
 */
const openPanes = async (config: Config, cwd: string, panes: Pane[], label: string): Promise<number> => {
  const layoutDir = process.platform === 'linux'
    ? (linuxLayoutDir ??= mkdtempSync(join(tmpdir(), 'agentking-')))
    : LAYOUT_DIR;
  mkdirSync(layoutDir, { recursive: true });
  const stamp = timestamp();
  const windows: { session: string; layout: string }[] = [];

  // 파일을 다 쓴 뒤에 창을 연다 — 중간에 실패해 창이 반만 뜨지 않게
  for (let first = 0; first < panes.length; first += PANES_PER_WINDOW) {
    windowCount += 1;
    const session = `ak-${label}-${stamp}-${windowCount}`;
    const layout = join(layoutDir, `${session}.kdl`);
    writeFileSync(layout, layoutKdl(panes.slice(first, first + PANES_PER_WINDOW), cwd));
    windows.push({ session, layout });
  }

  // 빈칸 검사는 Ghostty --initial-command 때문이라 Windows 에서는 하지 않는다 — 확인 필요 W1
  if (process.platform === 'win32') return openWindowsTerminals(config, cwd, windows);
  for (const { session, layout } of windows) {
    if (process.platform === 'linux') {
      await openLinuxTerminal(config.programs.zellij, cwd, session, layout);
      continue;
    }
    // --initial-command 는 첫 창에만 쓰인다. --command 로 주면 New Window 도 같은 세션을 또 만들려다 실패한다
    // Ghostty 가 셸로 돌린다 — 경로에 빈칸이 없어야 한다(임시 폴더 · zellij 경로)
    if (/\s/.test(layout) || /\s/.test(config.programs.zellij)) throw new Error(t('main.pathHasSpace'));
    await run('/usr/bin/open', ['-na', 'Ghostty.app', '--args', `--working-directory=${cwd}`, `--initial-command=${config.programs.zellij} -s ${session} -n ${layout}`]);
  }
  return windows.length;
};

const fail = (message: string): LaunchResult => ({ ok: false, message });

/**
 * 방금 띄워 아직 감시에 잡히지 않은 Worker · 검수 — 열쇠 → 이 시각(ms)까지 다시 띄우지 않는다.
 * 칸마다 `sleep {순번 × 간격}` 뒤에 뜨고(8기면 21초+), 뜬 뒤에도 첫 기록을 남겨야 세션으로 잡힌다. 그동안 버튼이 켜져 있어 또 누를 수 있다.
 * 세션이 잡히면 지운다 — 그 세션을 끝낸 뒤 바로 다시 띄울 수 있게. 끝내 잡히지 않으면(창을 닫는 등) 시각이 지나 풀린다.
 */
const launching = new Map<string, number>();
/** 칸이 뜬 뒤 세션으로 잡히기까지 봐주는 시간 */
const LAUNCH_GRACE_MS = 60_000;

const workerKey = (project: string, round: string, agent: string): string => `start:${project}:${round}:${agent}`;
const auditKey = (project: string, round: string): string => `audit:${project}:${round}`;
const isLaunching = (key: string): boolean => (launching.get(key) ?? 0) > Date.now();

/** 실행 버튼 하나. snapshot 은 방금 읽은 상태(어느 Worker · 검수 세션이 이미 떠 있는지) */
export async function launch(request: LaunchRequest, config: Config, snapshot: Snapshot): Promise<LaunchResult> {
  const project = config.projects.find((candidate) => candidate.name === request.project);
  const view = snapshot.projects.find((candidate) => candidate.name === request.project);
  if (!project || !view) return fail(t('main.projectNotFound', { name: request.project }));
  const model = config.models.find((candidate) => candidate.id === request.model);
  if (!model) return fail(t('main.modelNotFound', { id: request.model }));

  try {
    if (process.platform === 'linux') {
      for (const name of [model.cli, 'zellij'] as const) {
        if (!executablePath(config.programs[name])) throw new Error(t('main.linuxProgramMissing', { program: config.programs[name] }));
      }
    }
    if (request.kind === 'distribute') {
      // Worker 수 자리는 숫자가 아니어도 된다(예: 추천하는 Agent수)
      const count = request.count.replace(/\s+/g, ' ').trim().slice(0, MAX_INTENT);
      if (!count) return fail(t('main.countRequired'));
      const intent = request.intent.replace(/\s+/g, ' ').trim().slice(0, MAX_INTENT);
      const prompt = intent ? `/distribute ${count} ${intent}` : `/distribute ${count}`;
      await openPanes(config, project.dir, [{ name: 'distribute', command: agentCommand(config, model, prompt, project.dir), delay: 0 }], 'dist');
      return { ok: true, message: t('main.launched', { project: project.name, model: model.label, prompt }) };
    }

    // 세션을 못 읽은 상태면 떠 있는 Worker · 검수 세션도 안 보여 또 띄우게 된다 — 띄우지 않고 까닭을 알린다
    if (snapshot.monitorError) return fail(snapshot.monitorError);

    const round = view.rounds.find((candidate) => candidate.folder === request.folder);
    if (!round) return fail(t('main.roundNotFound', { folder: request.folder }));

    if (request.kind === 'audit') {
      // 한 차수를 두 세션이 같이 검수하면 같은 파일을 고치다 부딪친다
      const key = auditKey(project.name, round.round);
      const auditor = snapshot.sessions.find((session) => session.id === round.auditSessionId);
      if (auditor) {
        launching.delete(key);
        return fail(t('main.auditRunning', { folder: round.folder, name: auditor.name }));
      }
      if (isLaunching(key)) return fail(t('main.auditLaunching', { folder: round.folder }));
      const prompt = `/audit ${round.round}`;
      // 창을 여는 동안 또 눌러도 막히게 먼저 적는다. 못 띄웠으면 지운다
      launching.set(key, Date.now() + LAUNCH_GRACE_MS);
      try {
        await openPanes(config, project.dir, [{ name: 'audit', command: agentCommand(config, model, prompt, project.dir), delay: 0 }], 'audit');
      } catch (error) {
        launching.delete(key);
        throw error;
      }
      return { ok: true, message: t('main.launched', { project: project.name, model: model.label, prompt }) };
    }

    // 세션이 잡힌 Worker 는 기다림을 푼다 — 그 세션을 끝낸 뒤 다시 띄울 수 있게
    for (const agent of round.agents) {
      if (agent.sessionId) launching.delete(workerKey(project.name, round.round, agent.name));
    }

    // Worker: 고른 것 중 종료되지 않았고, 떠 있지 않고, 방금 띄우지도 않은 harness 만
    const wanted = new Set(request.agents);
    const agents = round.agents.filter(
      (agent) =>
        wanted.has(agent.name) &&
        !agent.closed &&
        !agent.sessionId &&
        !isLaunching(workerKey(project.name, round.round, agent.name)) &&
        AGENT_NAME.test(agent.name),
    );
    if (agents.length === 0) return fail(t('main.noWorkers', { folder: round.folder }));
    const panes = agents.map((agent, index) => ({
      name: agent.name,
      command: agentCommand(config, model, `/start ${agent.name} ${round.path}`, project.dir),
      delay: index * config.staggerSeconds,
    }));
    const keys = agents.map((agent) => workerKey(project.name, round.round, agent.name));
    // 창을 여는 동안 또 눌러도 막히게 먼저 적는다. 칸마다 sleep 만큼 늦게 뜨니 그만큼 더 기다린다. 못 띄웠으면 지운다
    panes.forEach((pane, index) => launching.set(keys[index], Date.now() + pane.delay * 1000 + LAUNCH_GRACE_MS));
    let windows: number;
    try {
      windows = await openPanes(config, project.dir, panes, 'start');
    } catch (error) {
      for (const key of keys) launching.delete(key);
      throw error;
    }
    return {
      ok: true,
      message: t('main.workersLaunched', { project: project.name, folder: round.folder, model: model.label, count: agents.length, windows }),
    };
  } catch (error) {
    return fail(t('main.launchFailed', { reason: (error as Error).message }));
  }
}
