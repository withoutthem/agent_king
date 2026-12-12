import { accessSync, chmodSync, constants, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type { WebContents } from 'electron';
import { spawn, type IPty } from 'node-pty';

/*
 * 앱 아래 터미널 — 진짜 셸(PTY) 하나를 띄워 화면(xterm)과 글을 주고받는다.
 * - 셸은 $SHELL(없으면 zsh)을 로그인 셸(-l)로 홈 폴더에서 띄운다 — Finder 에서 켠 앱도 PATH 가 터미널과 같게.
 * - 화면에서 터미널을 숨겨도 셸은 그대로 돈다. 셸이 끝나면(exit) 화면에 알린다.
 * - Windows 는 PowerShell 5.1(powershell.exe — 늘 들어 있다)을 홈 폴더에서 띄운다.
 */

let shell: IPty | null = null;

/**
 * npm 이 node-pty 설치 스크립트를 막으면 미리 빌드한 spawn-helper 에 실행 권한이 빠진다.
 * 권한이 없으면 셸이 "posix_spawnp failed" 로 뜨지 않아, 없을 때만 붙인다.
 */
const ensureSpawnHelper = (): void => {
  // 패키징본은 node-pty 가 app.asar 밖(app.asar.unpacked)에 있다 — electron-builder.yml asarUnpack
  const root = dirname(require.resolve('node-pty/package.json')).replace(/app\.asar(?!\.unpacked)/, 'app.asar.unpacked');
  const helper = join(root, 'prebuilds', `${process.platform}-${process.arch}`, 'spawn-helper');
  if (!existsSync(helper)) return;
  try {
    accessSync(helper, constants.X_OK);
  } catch {
    chmodSync(helper, 0o755);
  }
};

const validSize = (cols: number, rows: number): boolean =>
  Number.isInteger(cols) && Number.isInteger(rows) && cols > 0 && rows > 0;

/** Windows 셸 — LANG 은 넣지 않는다(Windows 는 LANG 으로 글자 인코딩을 정하지 않는다) */
const spawnWindowsShell = (size: { cols: number; rows: number }, cwd: string): IPty =>
  spawn('powershell.exe', ['-NoLogo'], {
    name: 'xterm-256color',
    ...size,
    cwd,
    env: { ...process.env, COLORTERM: 'truecolor' },
  });

/** 셸을 띄운다. 이미 떠 있으면 크기만 맞춘다(화면을 새로 그린 경우). 띄운 폴더를 돌려준다 */
export function openTerminal(screen: WebContents, cols: number, rows: number): string {
  const cwd = homedir();
  if (shell) {
    resizeTerminal(cols, rows);
    return cwd;
  }

  ensureSpawnHelper();
  const size = validSize(cols, rows) ? { cols, rows } : { cols: 80, rows: 24 };
  const loginShell = process.env.SHELL || (process.platform === 'linux' ? '/bin/bash' : '/bin/zsh');
  const current = process.platform === 'win32' ? spawnWindowsShell(size, cwd) : spawn(loginShell, ['-l'], {
    name: 'xterm-256color',
    ...size,
    cwd,
    // Finder 에서 켜면 LANG 이 없어 한글이 깨진다 — 없을 때만 채운다
    env: { ...process.env, COLORTERM: 'truecolor', LANG: process.env.LANG || (process.platform === 'linux' ? 'C.UTF-8' : 'ko_KR.UTF-8') },
  });

  current.onData((data) => {
    if (!screen.isDestroyed()) screen.send('terminal:data', data);
  });
  current.onExit(() => {
    if (shell === current) shell = null;
    if (!screen.isDestroyed()) screen.send('terminal:exit');
  });
  shell = current;
  return cwd;
}

export function writeTerminal(data: string): void {
  if (typeof data === 'string') shell?.write(data);
}

export function resizeTerminal(cols: number, rows: number): void {
  if (validSize(cols, rows)) shell?.resize(cols, rows);
}

/** 창을 닫거나 앱을 끌 때 셸도 끝낸다 */
export function closeTerminal(): void {
  shell?.kill();
  shell = null;
}
