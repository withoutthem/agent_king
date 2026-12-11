import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, isAbsolute, join, relative } from 'node:path';
import { t } from 'i18next';
import type { AgentSession, HarnessAgent, HarnessRound, ProjectView } from '../shared/types';
import type { ProjectConfig } from './config';
import { oneLine } from './json';

/*
 * harness 차수 읽기 — {저장소}/{harness 폴더}/{YYMMDD-rN}/{이름}Agent.md.
 * Worker 가 끝나면 파일 이름에, /audit 이 끝나면 폴더 이름에 (done) 이 붙는다. /audit 은 차수 폴더에 audit-report.html 도 만든다.
 * 옛 한국어 규약(YYMMDD-N차 · (종료) · 검수보고서.html · ## 작업 요약보고)도 그대로 읽는다 — 이미 만든 harness 기록이 깨지지 않게.
 */

/** 261210-r2 · 261210-r2(done) · 옛 261208-2차 · 261208-2차(종료) · 261019(차수 없는 옛 폴더). 차수 번호는 2번 · 3번 묶음 중 하나에 든다 */
const ROUND_FOLDER = /^(\d{6})(?:-r(\d+)|-(\d+)차)?(\(done\)|\(종료\))?$/;
const AGENT_FILE = /^([A-Za-z0-9_]+Agent)(\(done\)|\(종료\))?\.md$/;
/** 끝 딱지 — 폴더 이름에서 떼어 차수 이름을 만든다 */
const CLOSED_MARK = /\((?:done|종료)\)$/;
/** 검수보고서 파일 — 앞의 것부터 찾는다 */
const REPORT_FILES = ['audit-report.html', '검수보고서.html'];
/** Worker 가 단계마다 한 줄씩 쓰는 절 */
const PROGRESS_HEADINGS = ['## Progress', '## 작업 요약보고'];
/** 오늘을 포함해 며칠 안의 차수가 보이는가 — 3이면 오늘 · 어제 · 그제 */
const RECENT_DAYS = 3;

const yymmdd = (date: Date): string =>
  `${String(date.getFullYear() % 100).padStart(2, '0')}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;

/** Windows 경로를 견줄 꼴로 — `\` 를 `/` 로, 끝 `/` 를 떼고, 드라이브 글자 · 대소문자 차이를 없앤다 */
const windowsPathKey = (path: string): string => path.normalize('NFC').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

/** 한글 폴더 이름은 NFC · NFD 가 섞일 수 있어 맞춰 견준다 */
export const samePath = (a: string, b: string): boolean => {
  if (process.platform === 'win32') return windowsPathKey(a) === windowsPathKey(b);
  return a.normalize('NFC').replace(/\/+$/, '') === b.normalize('NFC').replace(/\/+$/, '');
};

/**
 * /start 의 폴더 → 저장소 기준 상대 경로(round.path 와 같은 꼴).
 * 사람이 친 절대 경로(`/Users/…/docs/harness/…` · `C:\…\docs\harness\…`)는 저장소 안일 때만 상대 경로로 바꾸고, 밖이면 null(잇지 않는다)
 */
const repoRelative = (folder: string, projectDir: string): string | null => {
  if (!isAbsolute(folder)) return folder;
  const inside = relative(projectDir.normalize('NFC'), folder.normalize('NFC'));
  const outside = inside === '' || isAbsolute(inside) || /^\.\.(?:[\\/]|$)/.test(inside); // 다른 드라이브면 relative 가 절대 경로를 준다
  return outside ? null : inside;
};

/** harness 경로 → 수정 시각 · 「Progress」 마지막 줄. 파일이 바뀌었을 때만 다시 읽는다 */
const reportCache = new Map<string, { mtimeMs: number; line: string | null }>();

/** 「## Progress」(옛 「## 작업 요약보고」) 절의 마지막 `- ` 줄. Worker 가 단계마다 한 줄씩 쓴다 */
const lastReportOf = (file: string): string | null => {
  try {
    const { mtimeMs } = statSync(file);
    const cached = reportCache.get(file);
    if (cached?.mtimeMs === mtimeMs) return cached.line;

    let line: string | null = null;
    let inSection = false;
    for (const text of readFileSync(file, 'utf8').split('\n')) {
      if (text.startsWith('## ')) inSection = PROGRESS_HEADINGS.some((heading) => text.startsWith(heading));
      else if (inSection && text.startsWith('- ')) line = oneLine(text.slice(2), 200);
    }
    reportCache.set(file, { mtimeMs, line });
    return line;
  } catch {
    return null; // 그사이 (done) 으로 이름이 바뀌었다 — 다음 주기에 새 이름으로 읽는다
  }
};

const readAgents = (folderDir: string, roundPath: string, workers: AgentSession[], projectDir: string): HarnessAgent[] => {
  let files: string[];
  try {
    files = readdirSync(folderDir);
  } catch {
    return []; // 폴더가 아닌 같은 이름 파일
  }
  const agents: HarnessAgent[] = [];
  for (const file of files) {
    const match = AGENT_FILE.exec(file);
    if (!match) continue;
    const name = match[1];
    const session = workers.find((candidate) => {
      if (candidate.harness?.agent !== name || candidate.harness.folder === null) return false;
      const folder = repoRelative(candidate.harness.folder, projectDir);
      return folder !== null && samePath(folder, roundPath);
    });
    const path = join(folderDir, file);
    agents.push({ name, file: path, closed: Boolean(match[2]), sessionId: session?.id ?? null, lastReport: lastReportOf(path) });
  }
  return agents.sort((a, b) => a.name.localeCompare(b.name));
};

/** /audit 인자 → 차수 이름(예: docs/harness/261210-r2(done) → 261210-r2). 인자가 없으면 빈 글 */
const auditTarget = (args: string): string => {
  const first = args.split(/\s+/)[0] ?? '';
  return first ? basename(first).normalize('NFC').replace(CLOSED_MARK, '') : '';
};

export function readProject(project: ProjectConfig, sessions: AgentSession[]): ProjectView {
  // 이 저장소 폴더에서 띄운 세션만 짝짓는다
  const local = sessions.filter((session) => samePath(session.cwd, project.dir));
  const view: ProjectView = {
    name: project.name,
    dir: project.dir,
    harness: project.harness,
    distributeSessionIds: local.filter((session) => session.task?.kind === 'distribute').map((session) => session.id),
    rounds: [],
    error: null,
  };
  const harnessDir = join(project.dir, project.harness);

  let folders: string[];
  try {
    folders = readdirSync(harnessDir);
  } catch {
    view.error = existsSync(project.dir) ? t('main.harnessMissing') : t('main.repoMissing');
    return view;
  }

  const today = yymmdd(new Date());
  const oldest = yymmdd(new Date(Date.now() - (RECENT_DAYS - 1) * 86_400_000));
  const sortKeys = new Map<HarnessRound, string>();
  const workers = local.filter((session) => session.harness);

  for (const folder of folders) {
    const name = folder.normalize('NFC');
    const match = ROUND_FOLDER.exec(name);
    if (!match) continue;
    const [, date, englishNumber, koreanNumber, closedMark] = match;
    const number = englishNumber ?? koreanNumber;
    const closed = Boolean(closedMark);
    // 검수가 끝난 차수는 오늘 것만 보인다
    if (date < oldest || (closed && date !== today)) continue;

    const path = `${project.harness}/${folder}`;
    const dir = join(harnessDir, folder);
    const report = REPORT_FILES.map((file) => join(dir, file)).find((file) => existsSync(file));
    const round: HarnessRound = {
      folder,
      round: name.replace(CLOSED_MARK, ''),
      path,
      dir,
      closed,
      ready: false,
      report: report ?? null,
      auditSessionId: null,
      agents: readAgents(dir, path, workers, project.dir),
    };
    view.rounds.push(round);
    sortKeys.set(round, `${date}-${(number ?? '0').padStart(3, '0')}`);
  }

  view.rounds.sort((a, b) => (sortKeys.get(b) ?? '').localeCompare(sortKeys.get(a) ?? ''));

  // /start 에 폴더를 안 준 Worker — start 스킬처럼 오늘 차수 중 그 이름 파일이 있는 가장 늦은 차수(위에서부터)로 본다
  for (const session of workers) {
    if (session.harness?.folder !== null) continue;
    const agent = view.rounds
      .filter((round) => round.round.startsWith(today))
      .flatMap((round) => round.agents)
      .find((candidate) => candidate.name === session.harness?.agent);
    if (agent && !agent.sessionId) agent.sessionId = session.id;
  }

  // /audit 에 차수를 안 줬으면 audit 스킬처럼 가장 오래된 열린 차수를 검수한다
  const oldestOpen = view.rounds.findLast((round) => !round.closed);
  for (const round of view.rounds) {
    round.ready = !round.closed && round.agents.length > 0 && round.agents.every((agent) => agent.closed);
    const auditor = local.find((session) => {
      if (session.task?.kind !== 'audit') return false;
      const target = auditTarget(session.task.args);
      return target ? target === round.round.normalize('NFC') : round === oldestOpen;
    });
    round.auditSessionId = auditor?.id ?? null;
  }
  return view;
}
