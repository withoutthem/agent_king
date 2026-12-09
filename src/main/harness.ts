import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { AgentSession, HarnessAgent, HarnessRound, ProjectView } from '../shared/types';
import type { ProjectConfig } from './config';
import { oneLine } from './json';

/*
 * harness 차수 읽기 — {저장소}/{harness 폴더}/{YYMMDD-N차}/{이름}Agent.md.
 * Worker 가 끝나면 파일 이름에, /audit 이 끝나면 폴더 이름에 (종료) 가 붙는다. /audit 은 차수 폴더에 검수보고서.html 도 만든다.
 */

/** 261208-2차 · 261208-2차(종료) · 261019(차수 없는 옛 폴더) */
const ROUND_FOLDER = /^(\d{6})(?:-(\d+)차)?(\(종료\))?$/;
const AGENT_FILE = /^([A-Za-z0-9_]+Agent)(\(종료\))?\.md$/;
const REPORT_FILE = '검수보고서.html';
/** 오늘을 포함해 며칠 안의 차수가 보이는가 — 3이면 오늘 · 어제 · 그제 */
const RECENT_DAYS = 3;

const yymmdd = (date: Date): string =>
  `${String(date.getFullYear() % 100).padStart(2, '0')}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;

/** 한글 폴더 이름은 NFC · NFD 가 섞일 수 있어 맞춰 견준다 */
const samePath = (a: string, b: string): boolean => a.normalize('NFC').replace(/\/+$/, '') === b.normalize('NFC').replace(/\/+$/, '');

/** harness 경로 → 수정 시각 · 「작업 요약보고」 마지막 줄. 파일이 바뀌었을 때만 다시 읽는다 */
const reportCache = new Map<string, { mtimeMs: number; line: string | null }>();

/** 「작업 요약보고」 절의 마지막 `- ` 줄. Worker 가 단계마다 한 줄씩 쓴다 */
const lastReportOf = (file: string): string | null => {
  try {
    const { mtimeMs } = statSync(file);
    const cached = reportCache.get(file);
    if (cached?.mtimeMs === mtimeMs) return cached.line;

    let line: string | null = null;
    let inSection = false;
    for (const text of readFileSync(file, 'utf8').split('\n')) {
      if (text.startsWith('## ')) inSection = text.startsWith('## 작업 요약보고');
      else if (inSection && text.startsWith('- ')) line = oneLine(text.slice(2), 200);
    }
    reportCache.set(file, { mtimeMs, line });
    return line;
  } catch {
    return null; // 그사이 (종료) 로 이름이 바뀌었다 — 다음 주기에 새 이름으로 읽는다
  }
};

const readAgents = (folderDir: string, roundPath: string, workers: AgentSession[]): HarnessAgent[] => {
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
    const session = workers.find(
      (candidate) => candidate.harness?.agent === name && candidate.harness.folder !== null && samePath(candidate.harness.folder, roundPath),
    );
    const path = join(folderDir, file);
    agents.push({ name, file: path, closed: Boolean(match[2]), sessionId: session?.id ?? null, lastReport: lastReportOf(path) });
  }
  return agents.sort((a, b) => a.name.localeCompare(b.name));
};

/** /audit 인자 → 차수 이름(예: docs/harness/261208-2차(종료) → 261208-2차). 인자가 없으면 빈 글 */
const auditTarget = (args: string): string => {
  const first = args.split(/\s+/)[0] ?? '';
  return first ? basename(first).replace(/\(종료\)$/, '').normalize('NFC') : '';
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
    view.error = existsSync(project.dir) ? 'harness 폴더가 없습니다' : '저장소 폴더가 없습니다';
    return view;
  }

  const today = yymmdd(new Date());
  const oldest = yymmdd(new Date(Date.now() - (RECENT_DAYS - 1) * 86_400_000));
  const sortKeys = new Map<HarnessRound, string>();
  const workers = local.filter((session) => session.harness);

  for (const folder of folders) {
    const match = ROUND_FOLDER.exec(folder.normalize('NFC'));
    if (!match) continue;
    const [, date, number, closedMark] = match;
    const closed = Boolean(closedMark);
    // 검수가 끝난 차수는 오늘 것만 보인다
    if (date < oldest || (closed && date !== today)) continue;

    const path = `${project.harness}/${folder}`;
    const dir = join(harnessDir, folder);
    const round: HarnessRound = {
      folder,
      round: number ? `${date}-${number}차` : date,
      path,
      dir,
      closed,
      ready: false,
      report: existsSync(join(dir, REPORT_FILE)) ? join(dir, REPORT_FILE) : null,
      auditSessionId: null,
      agents: readAgents(dir, path, workers),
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
