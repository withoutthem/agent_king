import { useEffect, useRef } from 'react';
import type { AgentSession, HarnessRound, Snapshot } from '../../shared/types';

/*
 * macOS 알림 — 2초마다 오는 상태를 지난 상태와 견줘, 사람이 움직여야 하는 때만 알린다.
 * - Worker 종료 · 차수 전체 종료(검수 차례) · 검수 끝
 * - 확인 필요(질문을 띄웠거나 아직 (종료) 하지 않은 Worker 가 쉰다) · 분배 / 검수 세션이 멈춤
 * - /check 결과(통과 · 미해결 결함)
 */

interface Note {
  title: string;
  body: string;
}

/** Worker 면 맡은 Agent 이름, 아니면 세션 이름 */
const labelOf = (session: AgentSession): string => session.harness?.agent ?? session.name;

/** `{저장소}/{차수}` → 차수. 검수가 끝나 폴더 이름에 (종료) 가 붙어도 같은 열쇠다 */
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
      const asking = session.activity.text.startsWith('질문');
      notes.push({ title: `${labelOf(session)} — 확인 필요`, body: asking ? session.activity.text : '입력을 기다립니다 — 질문 · 확인 요청이 있는지 보세요' });
    }
    if (session.task && prev.state === 'busy' && session.state === 'idle') {
      notes.push({ title: `${session.task.kind === 'distribute' ? '분배' : '검수'} 세션 멈춤 — ${session.name}`, body: '끝났거나 묻고 있습니다' });
    }
    if (prev.check?.result === 'running' && session.check && session.check.result !== 'running') {
      const passed = session.check.result === 'pass';
      notes.push({ title: `${labelOf(session)} — /check ${passed ? '통과 🎉' : '미해결 결함 💀'}`, body: session.cwd });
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
        notes.push({ title: `${agent.name} 종료`, body: `${project} · ${round.round} — ${closedCount}/${round.agents.length} 종료` });
      }
    }
    if (round.ready && !prev.ready) notes.push({ title: `${round.round} 전체 종료`, body: `${project} — 검수할 차례입니다` });
    if (round.closed && !prev.closed) notes.push({ title: `${round.round} 검수 끝`, body: `${project} — 검수보고서를 확인하세요` });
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
