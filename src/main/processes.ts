import { execFile } from 'node:child_process';
import { readdir, readFile, readlink } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

/**
 * 명령줄의 프로그램 이름 — 첫 낱말(큰따옴표로 시작하면 다음 큰따옴표까지)의 파일 이름에서 끝의 .exe 를 뗀다.
 * 예: `"C:\Program Files\x\codex.exe" -m a` → `codex`, `/opt/homebrew/bin/zellij --server /tmp/z/s` → `zellij`
 * path.win32.basename 은 / 와 \ 를 모두 나눔표로 본다 — macOS 경로도 같은 함수로 자른다.
 */
export function programName(args: string): string {
  const line = args.trim();
  let first: string;
  if (line.startsWith('"')) {
    const end = line.indexOf('"', 1);
    first = end === -1 ? line.slice(1) : line.slice(1, end);
  } else {
    first = line.split(/\s+/)[0];
  }
  return path.win32.basename(first).replace(/\.exe$/i, '');
}

export interface ProcessInfo {
  pid: number;
  ppid: number;
  /** ps 의 lstart 를 UTC 로 받은 글(예: "Tue Dec  8 07:42:15 2026") — Claude 세션 파일의 procStart 와 같은 꼴.
   *  Windows 는 생성 시각 FILETIME(1601-01-01 UTC 부터 100ns) 10진 글(예: "134415457242013700") — 역시 procStart 와 같은 꼴 */
  lstart: string;
  startedAt: number;
  /** Linux 커널의 프로그램 이름입니다. 실행 경로에 공백이 있어도 온전히 읽을 수 있습니다. */
  command?: string;
  /** 명령 줄 전체 */
  args: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// 1234 1 S+ Tue Dec  8 07:42:15 2026 /path/to/cmd --flag
const PS_LINE = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(?:(.*?)\s+)?(\w{3} (\w{3})\s+(\d+) (\d\d):(\d\d):(\d\d) (\d{4}))\s+(.*)$/;

/*
 * 끝나는 중(stat 에 E)이거나 좀비(Z)인 프로세스는 없는 것으로 본다.
 * 메모리를 이미 다 놓았고 어떤 신호로도 더 끝낼 수 없다. 그런데 pid · 시작 시각은 그대로라 산 세션으로 잘못 보였다.
 * 실제로 IntelliJ 터미널에서 띄운 Claude 세션이 터미널(zsh)째 E 상태로 며칠씩 남아 있었다(261209).
 */
const DYING = /[EZ]/;

/** 이 맥에서 도는 프로세스(끝나는 중 · 좀비는 뺀다). pid → 정보 */
export async function listProcesses(): Promise<Map<number, ProcessInfo>> {
  if (process.platform === 'win32') return listProcessesWindows();
  // TZ=UTC: Claude 세션 파일의 procStart 가 UTC 로 적혀 있어 같은 꼴로 받는다. -ww: 명령 줄을 자르지 않는다
  const linux = process.platform === 'linux';
  const selection = linux ? ['-u', String(process.getuid!()), '-ww'] : ['-axww'];
  const fields = linux ? 'pid=,ppid=,stat=,comm=,lstart=,args=' : 'pid=,ppid=,stat=,lstart=,args=';
  const { stdout } = await run('/bin/ps', [...selection, '-o', fields], {
    env: { ...process.env, TZ: 'UTC', LC_ALL: linux ? 'C.UTF-8' : 'C' },
    maxBuffer: 32 * 1024 * 1024,
  });
  const processes = new Map<number, ProcessInfo>();
  for (const line of stdout.split('\n')) {
    const match = PS_LINE.exec(line);
    if (!match) continue;
    const [, pid, ppid, stat, command, lstart, month, day, hour, minute, second, year, args] = match;
    if (DYING.test(stat)) continue;
    const startedAt = Date.UTC(Number(year), MONTHS.indexOf(month), Number(day), Number(hour), Number(minute), Number(second));
    processes.set(Number(pid), { pid: Number(pid), ppid: Number(ppid), command, lstart, startedAt, args });
  }
  return processes;
}

/*
 * Windows 프로세스 목록 — PowerShell 한 번으로 Win32_Process 를 JSON 으로 받는다(docs/windows-설계.md §3-1).
 * t 는 생성 시각 FILETIME(ToFileTimeUtc)을 글로 낸다 — JSON 숫자로 내면 2^53 을 넘어 끝자리가 깨진다.
 * Claude Code 가 세션 파일 procStart 에 적는 꼴이 FILETIME(UTC)이다. 전에는 .NET Ticks(0001년 기준)로 내서 기준점이 달라
 * 모든 Claude 세션이 끝난 것으로 판정되고 카드가 하나도 안 떴다(261212 v2.1.345 실측: procStart 134415457242013709 · FILETIME 134415457242013700).
 * 출력은 UTF-8 바이트로 표준 출력에 바로 쓴다. [Console]::OutputEncoding 을 바꾸는 방식은 windowsHide(콘솔 없이 띄움)일 때
 * "핸들이 잘못되었습니다" 오류를 낼 수 있고, 그냥 내보내면 PowerShell 5.1 이 콘솔 코드 페이지로 내 한글 경로가 깨진다.
 * CreationDate 가 빈 프로세스(System Idle Process 등)는 t 를 null 로 낸다 — 빈 값에 메서드를 부르면 오류로 끝 코드가 1 이 되어 목록 전체가 실패한다.
 * 끝나는 중 · 좀비 걸러내기(DYING)는 Windows 에 해당하는 것이 없어 하지 않는다.
 * 확인 필요 W6: 2초마다 PowerShell 을 띄우는 시간 · CPU 부담.
 */
const WINDOWS_PS_SCRIPT =
  '$json = Get-CimInstance Win32_Process | ForEach-Object { [pscustomobject]@{ ' +
  'p=$_.ProcessId; pp=$_.ParentProcessId; ' +
  't=$(if ($_.CreationDate) { $_.CreationDate.ToFileTimeUtc().ToString() } else { $null }); ' +
  'a=$_.CommandLine } } | ' +
  'ConvertTo-Json -Compress; ' +
  '$bytes = [Text.Encoding]::UTF8.GetBytes([string]$json); ' +
  '$out = [Console]::OpenStandardOutput(); $out.Write($bytes, 0, $bytes.Length); $out.Flush()';

/** PowerShell 이 멈추면 감시 주기 전체가 멈춰 카드가 갱신되지 않는다 — 이 시간이 지나면 끊고 오류로 알린다 */
const WINDOWS_PS_TIMEOUT_MS = 15_000;

/** 1601-01-01 부터 1970-01-01 까지의 FILETIME(100ns) */
const UNIX_EPOCH_FILETIME = 116444736000000000n;

async function listProcessesWindows(): Promise<Map<number, ProcessInfo>> {
  // windowsHide — 콘솔 없는 앱(설치본)이 2초마다 PowerShell 을 띄울 때 콘솔 창이 번쩍 뜨지 않게 숨긴다
  const { stdout } = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_PS_SCRIPT], {
    maxBuffer: 32 * 1024 * 1024,
    windowsHide: true,
    timeout: WINDOWS_PS_TIMEOUT_MS,
  });
  return parseWindowsProcesses(stdout);
}

interface WindowsProcessRow {
  p: number;
  pp: number;
  t: string | null;
  a: string | null;
}

/** listProcessesWindows 의 JSON 출력 → pid → 정보. 명령줄이 없는(권한 없는 시스템) 프로세스는 뺀다 */
export function parseWindowsProcesses(json: string): Map<number, ProcessInfo> {
  const processes = new Map<number, ProcessInfo>();
  // 맨 앞에 BOM 이 붙어 오면 뗀다
  const text = json.replace(/^﻿/, '').trim();
  if (text === '') return processes;
  const parsed = JSON.parse(text) as WindowsProcessRow | WindowsProcessRow[];
  // 결과가 하나면 ConvertTo-Json 이 배열이 아닌 객체를 낸다
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  for (const row of rows) {
    if (row.a == null || row.t == null) continue;
    const startedAt = Number((BigInt(row.t) - UNIX_EPOCH_FILETIME) / 10000n);
    processes.set(row.p, { pid: row.p, ppid: row.pp, lstart: row.t, startedAt, args: row.a });
  }
  return processes;
}

export interface OpenFiles {
  cwd: string | null;
  files: string[];
  /** AgentKing가 Linux에서 Codex에 하나의 인자로 전달한 Worker 시작 명령입니다. */
  workerPrompt?: string;
}

/** Codex가 자기 cwd와 fd 읽기를 제한하면 실행 인자와 부모 셸의 작업 폴더로 복원합니다. */
async function linuxOpenFiles({ pid, ppid }: ProcessInfo): Promise<OpenFiles> {
  const proc = `/proc/${pid}`;
  const argv = await readFile(`${proc}/cmdline`, 'utf8').catch(() => '');
  if (!argv) return { cwd: null, files: [] };
  const args = argv.split('\0').filter(Boolean);
  const prompt = args.at(-1);
  const option = args.findIndex((arg) => arg === '-C' || arg === '--cd' || arg.startsWith('--cd='));
  const cd = option < 0 ? null : args[option].startsWith('--cd=') ? args[option].slice(5) : args[option + 1];
  const cwd = await readlink(`${proc}/cwd`).catch(() => null);
  let project = cwd;
  if (cd && path.isAbsolute(cd)) project = cd;
  else if (!cwd || cd) {
    const parent = await readlink(`/proc/${ppid}/cwd`).catch(() => null);
    if (parent) project = path.resolve(parent, cd || '.');
  }
  const fds = await readdir(`${proc}/fd`).catch(() => []);
  const files = await Promise.all(fds.map((fd) => readlink(`${proc}/fd/${fd}`).catch(() => '')));
  return { cwd: project, files: files.filter(Boolean), workerPrompt: prompt?.startsWith('$start ') ? prompt : undefined };
}

/** 프로세스마다 작업 폴더와 열어 둔 파일. 한 번의 lsof 로 읽는다 */
export async function listOpenFiles(processes: ProcessInfo[]): Promise<Map<number, OpenFiles>> {
  // Windows 는 lsof 대체가 없다 — 빈 결과를 받는 쪽(docs/windows-설계.md §3-3)이 따로 짝짓는다
  if (process.platform === 'win32') return new Map();
  if (process.platform === 'linux') {
    return new Map(await Promise.all(processes.map(async (proc) => [proc.pid, await linuxOpenFiles(proc)] as const)));
  }
  const pids = processes.map((proc) => proc.pid);
  const result = new Map<number, OpenFiles>();
  if (pids.length === 0) return result;

  let stdout: string;
  try {
    ({ stdout } = await run('/usr/sbin/lsof', ['-n', '-P', '-p', pids.join(','), '-F', 'fn'], { maxBuffer: 32 * 1024 * 1024 }));
  } catch (error) {
    // 그사이 끝난 pid 가 있으면 lsof 가 1 로 끝난다 — 나머지 출력은 쓸 수 있다
    stdout = (error as { stdout?: string }).stdout ?? '';
  }

  // -F 출력: p{pid} 다음에 파일마다 f{fd} · n{이름} 이 이어진다
  let current: OpenFiles | null = null;
  let fd = '';
  for (const line of stdout.split('\n')) {
    const value = line.slice(1);
    if (line.startsWith('p')) {
      current = { cwd: null, files: [] };
      result.set(Number(value), current);
    } else if (line.startsWith('f')) {
      fd = value;
    } else if (line.startsWith('n') && current) {
      if (fd === 'cwd') current.cwd = value;
      else current.files.push(value);
    }
  }
  return result;
}
