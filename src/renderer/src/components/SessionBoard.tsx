import { Box, Button, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { isResting } from '../../../shared/session';
import type { AgentSession } from '../../../shared/types';
import { lastSegment, shortPath } from '../format';
import type { KillTarget } from './KillDialog';
import { SessionCard } from './SessionCard';

/** 머리 줄 칩으로 고르는 카드 거르기 — all: 전부, waiting: 확인 필요 */
export type SessionFilter = 'all' | 'busy' | 'idle' | 'waiting';

const matches = (session: AgentSession, filter: SessionFilter): boolean =>
  filter === 'all' || (filter === 'waiting' ? session.waiting : session.state === filter);

/** 띄운 폴더마다 묶는다. 폴더 · 카드 차례는 띄운 순서 — 상태가 바뀌어도 카드가 자리를 옮기지 않게 */
const groupByFolder = (sessions: AgentSession[]): [string, AgentSession[]][] => {
  const groups = new Map<string, AgentSession[]>();
  for (const session of [...sessions].sort((a, b) => a.startedAt - b.startedAt)) {
    const group = groups.get(session.cwd) ?? [];
    group.push(session);
    groups.set(session.cwd, group);
  }
  return [...groups.entries()];
};

interface Props {
  sessions: AgentSession[];
  filter: SessionFilter;
  now: number;
  onKill: (target: KillTarget) => void;
  onSendCheck: (id: string) => Promise<boolean>;
  /** 카드를 눌렀을 때 — 세션이 도는 zellij 창으로 간다 */
  onFocus: (id: string) => void;
}

export function SessionBoard({ sessions, filter, now, onKill, onSendCheck, onFocus }: Props) {
  const { t } = useTranslation();
  if (sessions.length === 0) {
    return <Typography sx={{ color: 'text.secondary', p: 3 }}>{t('board.empty')}</Typography>;
  }

  // 폴더 버튼(모두 종료 · 쉬는 세션 종료)은 거르기와 상관없이 그 폴더 세션 전부를 본다
  const groups = groupByFolder(sessions)
    .map(([cwd, group]) => ({ cwd, group, shown: group.filter((session) => matches(session, filter)) }))
    .filter(({ shown }) => shown.length > 0);
  if (groups.length === 0) {
    return <Typography sx={{ color: 'text.secondary', p: 3 }}>{t('board.noMatch')}</Typography>;
  }

  return (
    <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {groups.map(({ cwd, group, shown }) => {
        // 확인 필요 · 에러로 멈춤은 사람이 이어 갈 세션이라 뺀다
        const resting = group.filter(isResting);
        return (
          <Box key={cwd}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
              {/* 폴더 이름 — 굵은 색 글로 폴더끼리 한눈에 갈리게 */}
              <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'primary.main' }}>
                {lastSegment(cwd)}
              </Typography>
              <Typography variant="overline" sx={{ color: 'text.secondary' }}>
                {shortPath(cwd)} · {shown.length === group.length ? group.length : `${shown.length}/${group.length}`}
              </Typography>
              <Button
                size="small"
                color="error"
                sx={{ py: 0, minWidth: 0 }}
                onClick={() => onKill({ title: t('board.quitFolderTitle', { folder: shortPath(cwd), count: group.length }), sessions: group })}
              >
                {t('board.quitFolder')}
              </Button>
              <Button
                size="small"
                color="error"
                sx={{ py: 0, minWidth: 0 }}
                disabled={resting.length === 0}
                onClick={() =>
                  onKill({ title: t('board.quitIdleTitle', { folder: shortPath(cwd), count: resting.length }), sessions: resting, restingOnly: true })
                }
              >
                {t('board.quitIdle')}
              </Button>
            </Stack>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 1 }}>
              {shown.map((session) => (
                <SessionCard
                  key={session.id}
                  session={session}
                  now={now}
                  onKill={() => onKill({ title: t('board.quitOneTitle', { name: session.name }), sessions: [session] })}
                  onSendCheck={() => onSendCheck(session.id)}
                  onFocus={() => onFocus(session.id)}
                />
              ))}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}
