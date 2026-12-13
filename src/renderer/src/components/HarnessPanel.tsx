import type { ReactNode } from 'react';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import FolderOpenOutlined from '@mui/icons-material/FolderOpenOutlined';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import PowerSettingsNew from '@mui/icons-material/PowerSettingsNew';
import { Box, Button, IconButton, LinearProgress, Paper, Stack, Tooltip, Typography } from '@mui/material';
import { t } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { AgentSession, HarnessAgent, HarnessRound, ProjectView } from '../../../shared/types';
import { CheckBadge } from './CheckBadge';
import type { KillTarget } from './KillDialog';
import type { LaunchTarget } from './LaunchDialog';
import { SendCheckButton } from './SessionCard';

/*
 * harness 흐름 — 저장소마다 최근 차수와 Worker 상태를 보여 주고, 분배 · Worker 실행 · /check · 검수를 띄운다.
 * Worker 상태: 종료(파일에 (done) · (종료)) · 일하는 중 / 확인 필요 / 쉬는 중(그 harness 를 /start 로 맡은 세션이 떠 있다) · 미실행.
 */

/** 오늘을 포함해 며칠 안의 차수가 보이는가 — main harness.ts 의 RECENT_DAYS 와 같다 */
const RECENT_DAYS = 3;

/** Worker 상태마다 점 색과 글(문구 열쇠) */
const STATUS = {
  closed: { color: '#6e7681', label: 'state.done' },
  busy: { color: '#3fb950', label: 'state.working' },
  waiting: { color: '#d29922', label: 'state.waiting' },
  idle: { color: '#8b949e', label: 'state.idle' },
  none: { color: '#484f58', label: 'state.notStarted' },
} as const;

/** 세션 상태 한마디 */
const stateText = (session: AgentSession): string =>
  session.waiting ? t('state.waiting') : session.state === 'busy' ? t('state.working') : t('state.idle');

/** 작은 아이콘 버튼 — 꺼져 있어도 설명이 뜨게 span 으로 감싼다 */
function SmallAction({ title, onClick, children, color = 'text.secondary' }: { title: string; onClick: () => void; children: ReactNode; color?: string }) {
  return (
    <Tooltip title={title}>
      <span>
        <IconButton size="small" onClick={onClick} sx={{ p: '1px', color, '& svg': { fontSize: 15 } }}>
          {children}
        </IconButton>
      </span>
    </Tooltip>
  );
}

interface AgentLineProps {
  agent: HarnessAgent;
  session: AgentSession | undefined;
  now: number;
  onStart: () => void;
  onKill: (session: AgentSession) => void;
  onSendCheck: (id: string) => Promise<boolean>;
  onOpen: (path: string) => void;
}

function AgentLine({ agent, session, now, onStart, onKill, onSendCheck, onOpen }: AgentLineProps) {
  const { t } = useTranslation();
  const status = STATUS[agent.closed ? 'closed' : !session ? 'none' : session.waiting ? 'waiting' : session.state];

  return (
    <Box sx={{ py: '2px' }}>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
        <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: status.color, flexShrink: 0 }} />
        <Tooltip title={t('harness.openHarness')}>
          <Typography
            variant="body2"
            onClick={() => onOpen(agent.file)}
            sx={{
              flex: 1,
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              cursor: 'pointer',
              color: agent.closed ? 'text.secondary' : 'text.primary',
              '&:hover': { textDecoration: 'underline' },
            }}
          >
            {agent.name}
          </Typography>
        </Tooltip>
        {session && <CheckBadge check={session.check} busy={session.state === 'busy'} now={now} />}
        <Tooltip title={session ? `${session.name} · ${stateText(session)}` : ''}>
          <Typography variant="caption" sx={{ color: agent.closed || !session ? 'text.secondary' : status.color, flexShrink: 0 }}>
            {t(status.label)}
          </Typography>
        </Tooltip>
        {!agent.closed && !session && (
          <SmallAction title={t('harness.runThis')} onClick={onStart} color="success.main">
            <PlayArrowRounded />
          </SmallAction>
        )}
        {session && <SendCheckButton session={session} onClick={() => onSendCheck(session.id)} />}
        {session && (
          <SmallAction title={t('harness.quitSession', { name: session.name })} onClick={() => onKill(session)}>
            <PowerSettingsNew />
          </SmallAction>
        )}
      </Stack>
      {agent.lastReport && (
        <Tooltip title={agent.lastReport} placement="bottom-start" enterDelay={400}>
          <Typography variant="caption" component="div" sx={{ color: 'text.secondary', pl: '13px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {agent.lastReport}
          </Typography>
        </Tooltip>
      )}
    </Box>
  );
}

interface RoundProps {
  project: string;
  round: HarnessRound;
  sessions: Map<string, AgentSession>;
  now: number;
  onLaunch: (target: LaunchTarget) => void;
  onKill: (target: KillTarget) => void;
  onSendCheck: (id: string) => Promise<boolean>;
  onOpen: (path: string) => void;
}

function RoundCard({ project, round, sessions, now, onLaunch, onKill, onSendCheck, onOpen }: RoundProps) {
  const { t } = useTranslation();
  const closedCount = round.agents.filter((agent) => agent.closed).length;
  const toStart = round.agents.filter((agent) => !agent.closed && !agent.sessionId).map((agent) => agent.name);
  const auditor = round.auditSessionId ? sessions.get(round.auditSessionId) : undefined;
  // 떠 있는 Worker 세션 — (done) 한 Worker 의 남은 세션도 넣는다
  const running = round.agents.flatMap((agent) => {
    const session = agent.sessionId ? sessions.get(agent.sessionId) : undefined;
    return session ? [session] : [];
  });
  const progress = round.agents.length > 0 ? (closedCount / round.agents.length) * 100 : 0;
  const startWorkers = (agents: string[]) => onLaunch({ kind: 'workers', project, folder: round.folder, agents });

  return (
    <Paper variant="outlined" sx={{ p: 1, mt: 0.75, opacity: round.closed ? 0.55 : 1, borderColor: round.ready ? 'info.main' : 'divider' }}>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
        <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>
          {round.folder}
        </Typography>
        {!round.closed && (
          <>
            <Button size="small" variant="outlined" disabled={toStart.length === 0} onClick={() => startWorkers(toStart)}>
              {toStart.length > 0 ? t('harness.runWorkersCount', { count: toStart.length }) : t('harness.runWorkers')}
            </Button>
            <Tooltip title={auditor ? t('harness.auditRunning', { name: auditor.name }) : ''}>
              <span>
                <Button
                  size="small"
                  variant={round.ready ? 'contained' : 'text'}
                  color="info"
                  disabled={Boolean(auditor)}
                  onClick={() =>
                    onLaunch({ kind: 'audit', project, folder: round.folder, round: round.round, openAgents: round.agents.length - closedCount })
                  }
                >
                  {t('harness.audit')}
                </Button>
              </span>
            </Tooltip>
          </>
        )}
      </Stack>

      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mt: 0.5 }}>
        <LinearProgress
          variant="determinate"
          value={progress}
          color={round.ready || round.closed ? 'info' : 'success'}
          sx={{ flex: 1, height: 4, borderRadius: 2 }}
        />
        <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
          {round.closed ? t('harness.audited') : t('harness.doneCount', { done: closedCount, total: round.agents.length })}
        </Typography>
        <SmallAction title={t('harness.openFolder')} onClick={() => onOpen(round.dir)}>
          <FolderOpenOutlined />
        </SmallAction>
        {round.report && (
          <SmallAction title={t('harness.openReport')} onClick={() => onOpen(round.report ?? '')} color="info.main">
            <DescriptionOutlined />
          </SmallAction>
        )}
      </Stack>

      {auditor && (
        <Typography variant="caption" component="div" sx={{ color: 'info.main' }}>
          {t('harness.auditSession', { name: auditor.name, state: stateText(auditor) })}
        </Typography>
      )}
      {round.ready && !auditor && (
        <Typography variant="caption" component="div" sx={{ color: 'info.main' }}>
          {t('harness.readyForAudit')}
        </Typography>
      )}
      {running.length > 0 && (
        <Button
          size="small"
          color="error"
          sx={{ py: 0, minWidth: 0, minHeight: 0 }}
          onClick={() => onKill({ title: t('harness.quitRunningTitle', { folder: round.folder, count: running.length }), sessions: running })}
        >
          {t('harness.quitRunning', { count: running.length })}
        </Button>
      )}
      {round.agents.map((agent) => (
        <AgentLine
          key={agent.name}
          agent={agent}
          session={agent.sessionId ? sessions.get(agent.sessionId) : undefined}
          now={now}
          onStart={() => startWorkers([agent.name])}
          onKill={(session) => onKill({ title: t('harness.quitAgentTitle', { agent: agent.name, name: session.name }), sessions: [session] })}
          onSendCheck={onSendCheck}
          onOpen={onOpen}
        />
      ))}
    </Paper>
  );
}

interface Props {
  projects: ProjectView[];
  sessions: AgentSession[];
  now: number;
  onLaunch: (target: LaunchTarget) => void;
  onKill: (target: KillTarget) => void;
  onSendCheck: (id: string) => Promise<boolean>;
  onOpen: (path: string) => void;
  onCollapse: () => void;
}

export function HarnessPanel({ projects, sessions, now, onLaunch, onKill, onSendCheck, onOpen, onCollapse }: Props) {
  const { t } = useTranslation();
  const byId = new Map(sessions.map((session) => [session.id, session]));

  return (
    <Box sx={{ p: 1.5 }}>
      <Stack direction="row" sx={{ alignItems: 'center' }}>
        <Typography variant="overline" sx={{ color: 'text.secondary', flex: 1 }}>
          {t('header.harnessFlow')}
        </Typography>
        <Tooltip title={t('header.harnessCollapse')}>
          <IconButton size="small" onClick={onCollapse}>
            <ChevronRightRounded fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
      {projects.map((project) => {
        const distributors = project.distributeSessionIds.flatMap((id) => byId.get(id) ?? []);
        return (
          <Box key={project.name} sx={{ mt: 0.75, mb: 1.5 }}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {project.name}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {project.harness}
              </Typography>
              <Button
                size="small"
                variant="outlined"
                disabled={project.error !== null}
                onClick={() => onLaunch({ kind: 'distribute', project: project.name, distributing: distributors.map((session) => session.name) })}
              >
                {t('harness.distribute')}
              </Button>
            </Stack>
            {distributors.map((session) => (
              <Typography key={session.id} variant="caption" component="div" sx={{ color: session.waiting ? 'warning.main' : 'success.main' }}>
                {t('harness.distributeSession', { name: session.name, state: stateText(session) })}
                {session.task?.args ? ` · /distribute ${session.task.args}` : ''}
              </Typography>
            ))}
            {project.error && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {project.error}
              </Typography>
            )}
            {!project.error && project.rounds.length === 0 && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {t('harness.noRounds', { days: RECENT_DAYS })}
              </Typography>
            )}
            {project.rounds.map((round) => (
              <RoundCard
                key={round.folder}
                project={project.name}
                round={round}
                sessions={byId}
                now={now}
                onLaunch={onLaunch}
                onKill={onKill}
                onSendCheck={onSendCheck}
                onOpen={onOpen}
              />
            ))}
          </Box>
        );
      })}
    </Box>
  );
}
