import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export interface ProcessInfo {
  pid: number;
  ppid: number;
  /** ps 의 lstart 를 UTC 로 받은 글(예: "Tue Dec  8 07:42:15 2026") — Claude 세션 파일의 procStart 와 같은 꼴 */
  lstart: string;
  startedAt: number;
  /** 명령 줄 전체 */
  args: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// 1234 1 S+ Tue Dec  8 07:42:15 2026 /path/to/cmd --flag
const PS_LINE = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\w{3} (\w{3})\s+(\d+) (\d\d):(\d\d):(\d\d) (\d{4}))\s+(.*)$/;

/*
 * 끝나는 중(stat 에 E)이거나 좀비(Z)인 프로세스는 없는 것으로 본다.
 * 메모리를 이미 다 놓았고 어떤 신호로도 더 끝낼 수 없다. 그런데 pid · 시작 시각은 그대로라 산 세션으로 잘못 보였다.
 * 실제로 IntelliJ 터미널에서 띄운 Claude 세션이 터미널(zsh)째 E 상태로 며칠씩 남아 있었다(261209).
 */
const DYING = /[EZ]/;

/** 이 맥에서 도는 프로세스(끝나는 중 · 좀비는 뺀다). pid → 정보 */
export async function listProcesses(): Promise<Map<number, ProcessInfo>> {
  // TZ=UTC: Claude 세션 파일의 procStart 가 UTC 로 적혀 있어 같은 꼴로 받는다. -ww: 명령 줄을 자르지 않는다
  const { stdout } = await run('/bin/ps', ['-axww', '-o', 'pid=,ppid=,stat=,lstart=,args='], {
    env: { ...process.env, TZ: 'UTC', LC_ALL: 'C' },
    maxBuffer: 32 * 1024 * 1024,
  });
  const processes = new Map<number, ProcessInfo>();
  for (const line of stdout.split('\n')) {
    const match = PS_LINE.exec(line);
    if (!match) continue;
    const [, pid, ppid, stat, lstart, month, day, hour, minute, second, year, args] = match;
    if (DYING.test(stat)) continue;
    const startedAt = Date.UTC(Number(year), MONTHS.indexOf(month), Number(day), Number(hour), Number(minute), Number(second));
    processes.set(Number(pid), { pid: Number(pid), ppid: Number(ppid), lstart, startedAt, args });
  }
  return processes;
}

export interface OpenFiles {
  cwd: string | null;
  files: string[];
}

/** 프로세스마다 작업 폴더와 열어 둔 파일. 한 번의 lsof 로 읽는다 */
export async function listOpenFiles(pids: number[]): Promise<Map<number, OpenFiles>> {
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
