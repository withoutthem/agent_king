import { useEffect, useRef } from 'react';
import { t } from 'i18next';
import type { AgentSession, HarnessRound, Snapshot } from '../../shared/types';

/*
 * macOS 알림 — 2초마다 오는 상태를 지난 상태와 견줘, 사람이 움직여야 하는 때만 알린다.
 * - Worker 종료 · 차수 전체 종료(검수 차례) · 검수 끝
 * - 확인 필요(질문을 띄웠거나 아직 (done) 하지 않은 Worker 가 쉰다) · 분배 / 검수 세션이 멈춤
 * - /check 결과(통과 · 미해결 결함)
 */

interface Note {
  title: string;
  body: string;
}

/** Worker 면 맡은 Agent 이름, 아니면 세션 이름 */
const labelOf = (session: AgentSession): string => session.harness?.agent ?? session.name;

/** `{저장소}/{차수}` → 차수. 검수가 끝나 폴더 이름에 (done) 이 붙어도 같은 열쇠다 */
const roundsOf = (snapshot: Snapshot): Map<string, { project: string; round: HarnessRound }> => {
  const rounds = new Map<string, { project: string; round: HarnessRound }>();
  for (const project of snapshot.projects) {
    for (const round of project.rounds) rounds.set(`${project.name}/${round.round}`, { project: project.name, round });
  }
  return rounds;
};

const sessionNotes = (before: Snapshot, after: Snapshot): Note[] => {
  const notes: Note[] = [];
  const previous = new Map(before.sessions.map((session) => [session.id, session]));
  for (const session of after.sessions) {
    const prev = previous.get(session.id);
    if (!prev) continue;
    if (session.waiting && !prev.waiting) {
      // main 이 질문 도구를 「질문 · …」(영어 화면은 「Question · …」)으로 적는다
      const asking = session.activity.text.startsWith(t('activity.asking'));
      notes.push({ title: t('notify.waitingTitle', { name: labelOf(session) }), body: asking ? session.activity.text : t('notify.waitingBody') });
    }
    if (session.task && prev.state === 'busy' && session.state === 'idle') {
      const title = session.task.kind === 'distribute' ? 'notify.distributeStopped' : 'notify.auditStopped';
      notes.push({ title: t(title, { name: session.name }), body: t('notify.stoppedBody') });
    }
    if (prev.check?.result === 'running' && session.check && session.check.result !== 'running') {
      const title = session.check.result === 'pass' ? 'notify.checkPass' : 'notify.checkFail';
      notes.push({ title: t(title, { name: labelOf(session) }), body: session.cwd });
    }
  }
  return notes;
};

const roundNotes = (before: Snapshot, after: Snapshot): Note[] => {
  const notes: Note[] = [];
  const previous = roundsOf(before);
  for (const [key, { project, round }] of roundsOf(after)) {
    const prev = previous.get(key)?.round;
    if (!prev) continue;
    const wasClosed = new Map(prev.agents.map((agent) => [agent.name, agent.closed]));
    const closedCount = round.agents.filter((agent) => agent.closed).length;
    for (const agent of round.agents) {
      if (agent.closed && wasClosed.get(agent.name) === false) {
        notes.push({
          title: t('notify.agentDone', { agent: agent.name }),
          body: t('notify.agentDoneBody', { project, round: round.round, done: closedCount, total: round.agents.length }),
        });
      }
    }
    if (round.ready && !prev.ready) notes.push({ title: t('notify.roundReady', { round: round.round }), body: t('notify.roundReadyBody', { project }) });
    if (round.closed && !prev.closed) notes.push({ title: t('notify.roundAudited', { round: round.round }), body: t('notify.roundAuditedBody', { project }) });
  }
  return notes;
};

/** 상태가 바뀔 때마다 알린다. enabled 가 false 면 알리지 않는다(지난 상태는 계속 기억한다) */
export function useNotifications(snapshot: Snapshot | null, enabled: boolean): void {
  const previous = useRef<Snapshot | null>(null);

  useEffect(() => {
    if (!snapshot) return;
    const before = previous.current;
    previous.current = snapshot;
    if (!before || before === snapshot || !enabled) return;
    for (const note of [...sessionNotes(before, snapshot), ...roundNotes(before, snapshot)]) {
      new Notification(note.title, { body: note.body });
    }
  }, [snapshot, enabled]);
}
