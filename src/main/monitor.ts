import type { Snapshot } from '../shared/types';
import { ClaudeWatcher } from './claudeSessions';
import { CodexWatcher } from './codexSessions';
import { loadConfig } from './config';
import { readProject } from './harness';
import { syncLanguage } from './i18n';
import { listProcesses } from './processes';

/** 세션 · harness 상태를 한 번에 읽어 Snapshot 을 만든다 */
export class Monitor {
  private readonly claude = new ClaudeWatcher();
  private readonly codex = new CodexWatcher();
  private inFlight: Promise<Snapshot> | null = null;

  /** 읽는 중에 또 부르면 같은 결과를 기다린다 — 대화 기록을 두 곳에서 동시에 이어 읽지 않게 */
  take(): Promise<Snapshot> {
    this.inFlight ??= this.build().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async build(): Promise<Snapshot> {
    const { config, error } = loadConfig();
    // 글을 만들기 전에 언어부터 맞춘다
    const language = syncLanguage(config.language);
    const processes = await listProcesses();
    const sessions = [...this.claude.read(processes), ...(await this.codex.read(processes))];
    const projects = config.projects.map((project) => readProject(project, sessions));

    // 아직 (done) 하지 않은 Worker 가 쉬고 있으면 사람을 기다리는 것이다(질문 · 확인 요청 · 막힘)
    const openWorkers = new Set(
      projects.flatMap((project) => project.rounds.flatMap((round) => round.agents.filter((agent) => !agent.closed).map((agent) => agent.sessionId))),
    );
    for (const session of sessions) {
      if (session.state === 'idle' && openWorkers.has(session.id)) session.waiting = true;
    }
    return { at: Date.now(), language, languageSetting: config.language, sessions, projects, models: config.models, configError: error };
  }
}
