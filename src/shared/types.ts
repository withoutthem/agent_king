import type { Language, LanguageSetting } from './i18n';

/** main ↔ 화면 공통 계약. main 이 2초마다 Snapshot 을 만들어 화면에 보낸다. */

export type AgentKind = 'claude' | 'codex';

export interface AgentStatus {
  model: string | null;
  effort: string | null;
  contextPercent: number | null;
  contextTokens: number | null;
}

export interface WeeklyLimit {
  usedPercent: number;
  observedAt: number;
  resetsAt: number | null;
}

export interface ProviderStatus {
  installed: boolean;
  connected: boolean;
  weekly: WeeklyLimit | null;
}

/** busy = 일하는 중(Claude 는 백그라운드 셸 · 서브에이전트를 기다리는 중 포함), idle = 입력을 기다리는 중 */
export type SessionState = 'busy' | 'idle';

/** 글 한 줄과 그 일이 시작된 시각(ms). 시각을 모르면 null */
export interface Stamped {
  text: string;
  at: number | null;
}

/** 세션이 맡은 harness — `/start {agent} {folder}` 로 띄운 Worker 만 있다 */
export interface HarnessRef {
  agent: string;
  /** 저장소 기준 차수 폴더 경로(예: docs/harness/261208-2차). /start 에 폴더를 안 줬으면 null */
  folder: string | null;
}

/** 분배 · 검수 세션 — `/distribute N …` · `/audit {차수}` 명령으로 정한다 */
export interface SessionTask {
  kind: 'distribute' | 'audit';
  /** 명령 뒤에 준 글(예: 3 frontend 위주 · 261208-2차). 없으면 빈 글 */
  args: string;
}

/** 이 세션에서 한 마지막 /check — running: 보고를 기다리는 중, pass: 🎉, fail: 💀(미해결 결함) */
export interface CheckState {
  result: 'running' | 'pass' | 'fail';
  at: number | null;
}

/** 떠 있는 Claude Code · Codex 세션 하나 */
export interface AgentSession {
  /** 화면 key — `{kind}:{pid}` */
  id: string;
  kind: AgentKind;
  pid: number;
  /** Claude 는 세션 이름(예: myapp-7a), Codex 는 codex-{pid} */
  name: string;
  /** 띄운 폴더 */
  cwd: string;
  state: SessionState;
  status: AgentStatus;
  startedAt: number;
  /** Claude 가 붙인 대화 제목. 없으면 null */
  title: string | null;
  /** 지금 하는 일(예: Bash · npm run lint) */
  activity: Stamped;
  /** 마지막으로 보낸 명령. 아직 없으면 null */
  lastPrompt: Stamped | null;
  harness: HarnessRef | null;
  task: SessionTask | null;
  check: CheckState | null;
  /** 사람 입력을 기다린다 — 질문(AskUserQuestion)을 띄웠거나, 아직 (종료) 하지 않은 Worker 가 쉬고 있다 */
  waiting: boolean;
  /**
   * 네트워크 끊김 · 서버 오류로 차례가 멈춰 쉬고 있다 — "계속 진행해" 로 이어 갈 수 있다. 오류 글과 그 시각.
   * 로그인 · 결제 · 사용량 한도 오류는 넣지 않는다(다시 보내도 안 풀린다). Codex 는 기록에서 오류를 못 찾아 늘 null
   */
  error: Stamped | null;
  /** 세션이 도는 zellij 세션 이름. zellij 칸 밖이면 null — /check 를 보낼 수 없다 */
  zellij: string | null;
}

/** 차수 폴더 안 harness 하나 */
export interface HarnessAgent {
  name: string;
  /** harness 파일 절대 경로 */
  file: string;
  /** 파일 이름에 (done) 또는 옛 (종료) 가 붙었다 */
  closed: boolean;
  /** 이 harness 를 맡아 떠 있는 세션의 id. 없으면 null */
  sessionId: string | null;
  /** 「## Progress」(옛 「## 작업 요약보고」) 마지막 줄(예: 17:00:08 검사 — 서버 시험 통과). 아직 없으면 null */
  lastReport: string | null;
}

/** 차수 폴더 하나(예: 261210-r2 · 옛 261208-2차) */
export interface HarnessRound {
  /** 폴더 이름 그대로(예: 261210-r2 · 261210-r1(done) · 옛 261208-1차(종료)) */
  folder: string;
  /** /audit 에 넘기는 차수 이름 — 폴더 이름에서 (done) · (종료) 를 뺀 것 */
  round: string;
  /** 저장소 기준 폴더 경로 — /start 두 번째 인자 */
  path: string;
  /** 폴더 절대 경로 */
  dir: string;
  /** 폴더 이름에 (done) · (종료) 가 붙었다(검수 끝) */
  closed: boolean;
  /** 검수할 차례 — Worker 가 모두 (종료) 했고 차수는 아직 열려 있다 */
  ready: boolean;
  /** /audit 이 만든 audit-report.html(옛 검수보고서.html) 절대 경로. 없으면 null */
  report: string | null;
  /** 이 차수를 검수하는 세션의 id. 없으면 null */
  auditSessionId: string | null;
  agents: HarnessAgent[];
}

export interface ProjectView {
  name: string;
  dir: string;
  /** 저장소 기준 harness 폴더(예: docs/harness) */
  harness: string;
  /** 이 저장소에서 떠 있는 분배 세션 id */
  distributeSessionIds: string[];
  /** 최근 7일 안의 차수. 검수가 끝난 차수는 오늘 것만 넣는다. 최근 차수가 위 */
  rounds: HarnessRound[];
  /** 폴더를 못 읽었으면 그 까닭 */
  error: string | null;
}

/** 실행 버튼에서 고르는 모델 */
export interface ModelChoice {
  cli: AgentKind;
  id: string;
  label: string;
}

export interface Snapshot {
  at: number;
  /** main 이 설정 · macOS 언어로 정한 화면 언어 — 화면은 이 언어를 따른다 */
  language: Language;
  /** 설정 파일의 language 값 — 언어 버튼이 지금 고른 것을 표시한다 */
  languageSetting: LanguageSetting;
  sessions: AgentSession[];
  providers: Record<AgentKind, ProviderStatus>;
  projects: ProjectView[];
  models: ModelChoice[];
  /** 설정 파일을 못 읽어 기본값을 쓰는 중이면 그 까닭 */
  configError: string | null;
  /** 프로세스 목록 · Codex 를 못 읽어 세션 카드가 빠졌으면 그 까닭 */
  monitorError: string | null;
}

/** Ghostty 새 창에서 돌릴 일 */
export type LaunchRequest =
  /** count = Worker 수 자리에 넣을 글(예: 3 · 추천하는 Agent수). intent = 분배 의도(예: frontend 위주). 없으면 빈 글 */
  | { kind: 'distribute'; project: string; count: string; intent: string; model: string }
  /** agents = 띄울 Worker 이름. 종료했거나 이미 떠 있는 것은 main 이 뺀다 */
  | { kind: 'workers'; project: string; folder: string; agents: string[]; model: string }
  | { kind: 'audit'; project: string; folder: string; model: string };

/** 버튼 결과(띄우기 · 종료) — 화면 아래 알림으로 보인다 */
export interface LaunchResult {
  ok: boolean;
  message: string;
}

/** 앱 아래 터미널 하나(셸 하나)와 주고받는 통로 */
export interface TerminalBridge {
  /** 셸을 띄운다. 이미 떠 있으면 아무 일도 하지 않는다. 띄운 폴더를 돌려준다 */
  open(cols: number, rows: number): Promise<string>;
  /** 키 입력 */
  write(data: string): void;
  resize(cols: number, rows: number): void;
  /** 셸 출력이 올 때마다 부른다. 돌려준 함수를 부르면 그만 듣는다 */
  onData(callback: (data: string) => void): () => void;
  /** 셸이 끝나면 부른다(exit 등) */
  onExit(callback: () => void): () => void;
}

/** preload 가 window.agentKing 으로 내보내는 것 */
export interface AgentKingBridge {
  /** 가장 최근 Snapshot. 아직 없으면 null */
  latest(): Promise<Snapshot | null>;
  /** Snapshot 이 올 때마다 부른다. 돌려준 함수를 부르면 그만 듣는다 */
  onSnapshot(callback: (snapshot: Snapshot) => void): () => void;
  launch(request: LaunchRequest): Promise<LaunchResult>;
  /**
   * 세션 프로세스를 끝낸다. ids 는 AgentSession.id — main 이 방금 읽은 세션 중에서 찾는다.
   * restingOnly 면 방금 상태로 다시 봐서 쉬는 중(isResting)인 것만 끝낸다 — 창을 연 뒤 일을 시작했거나 사람을 기다리게 된 세션은 남긴다
   */
  kill(ids: string[], restingOnly: boolean): Promise<LaunchResult>;
  /** 세션의 zellij 칸에 /check(Codex 는 $check)를 입력한다 */
  sendCheck(id: string): Promise<LaunchResult>;
  /** 오류로 멈춘 세션(AgentSession.error) 모두의 zellij 칸에 "계속 진행해" 를 입력한다 */
  resumeErrored(): Promise<LaunchResult>;
  /** 세션이 도는 zellij 칸에 초점을 주고 그 터미널 창을 맨 앞으로 올린다 */
  focusSession(id: string): Promise<LaunchResult>;
  /** harness 파일 · 차수 폴더 · 검수보고서를 기본 앱으로 연다. 설정한 harness 폴더 안만 열린다 */
  open(path: string): Promise<LaunchResult>;
  openConfig(): Promise<void>;
  /** 화면 언어를 설정 파일(language)에 저장하고 바로 바꾼다 */
  setLanguage(setting: LanguageSetting): Promise<LaunchResult>;
  /** 지금 화면 확대 비율(1 = 100%). ⌘+ · ⌘- · ⌘0 으로 바뀐다 */
  zoomFactor(): number;
  terminal: TerminalBridge;
}
