import { accessSync, constants, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, extname, isAbsolute, join } from 'node:path';
import type { AgentKind } from '../shared/types';

const recent = new Map<AgentKind, { path: string; installed: boolean; until: number }>();
const WINDOWS_EXTENSIONS = ['.exe', '.cmd', '.bat', '.com'];

export function cliInstalled(kind: AgentKind, configured: string): boolean {
  const cached = recent.get(kind);
  if (cached?.path === configured && cached.until > Date.now()) return cached.installed;
  const installed = findExecutable(kind, configured);
  recent.set(kind, { path: configured, installed, until: Date.now() + 30_000 });
  return installed;
}

/** GUI로 시작한 macOS 앱은 터미널의 PATH를 상속하지 않을 수 있습니다. */
function findExecutable(kind: AgentKind, configured: string): boolean {
  const windows = process.platform === 'win32';
  const dirs = (process.env.PATH ?? '').split(delimiter).map((dir) => dir.replace(/^"|"$/g, '')).filter(isAbsolute);
  dirs.push(join(homedir(), '.local', 'bin'));
  if (windows) {
    if (process.env.APPDATA) dirs.push(join(process.env.APPDATA, 'npm'));
    if (process.env.LOCALAPPDATA) dirs.push(join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links'));
  } else {
    dirs.push('/opt/homebrew/bin', '/usr/local/bin');
  }
  const candidates = new Set<string>();
  for (const name of new Set([configured, kind])) {
    if (!name) continue;
    const paths = isAbsolute(name) ? [name] : dirs.map((dir) => join(dir, name));
    for (const path of paths) {
      const extension = extname(path).toLowerCase();
      if (!windows || WINDOWS_EXTENSIONS.includes(extension)) {
        candidates.add(path);
      } else if (!extension) {
        for (const ext of WINDOWS_EXTENSIONS) candidates.add(path + ext);
      }
    }
  }
  for (const path of candidates) {
    try {
      if (!statSync(path, { throwIfNoEntry: false })?.isFile()) continue;
      accessSync(path, windows ? constants.F_OK : constants.X_OK);
      return true;
    } catch {
      // 다음 설치 경로를 확인합니다.
    }
  }
  return false;
}
