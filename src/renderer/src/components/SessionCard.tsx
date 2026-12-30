import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { keyframes } from '@emotion/react';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import BoltOutlined from '@mui/icons-material/BoltOutlined';
import ChatBubbleOutline from '@mui/icons-material/ChatBubbleOutlineOutlined';
import CheckCircle from '@mui/icons-material/CheckCircle';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import FolderOutlined from '@mui/icons-material/FolderOutlined';
import PowerSettingsNew from '@mui/icons-material/PowerSettingsNew';
import { Box, Card, Chip, CircularProgress, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { t } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { AgentSession } from '../../../shared/types';
import { ago, checkStatus, elapsed, lastSegment, running, shortPath } from '../format';
import { Character } from './Character';

interface RowProps {
  icon: ReactNode;
  /** 줄 이름 — 카드를 좁히려고 글로 쓰지 않고 아이콘에 마우스를 올리면 보인다 */
  label: string;
  text: string;
  /** 오른쪽 작은 글(걸린 시간) */
  meta?: string;
  /** 맨 오른쪽(배지 · 버튼) */
  end?: ReactNode;
  /** 두 줄까지 보이고 넘치면 자른다 */
  twoLines?: boolean;
  /** 주면 값을 이 색의 굵은 글로 쓴다(예: success.main) */
  strongColor?: string;
}

/**
 * 카드 한 줄 — 아이콘 · 값. 잘린 값은 마우스를 올리면 다 보인다.
 * 툴팁이 아랫줄의 /check 버튼을 가리지 않게 위로 띄우고, 겹쳐도 클릭이 통과하게 한다(disableInteractive)
 */
function Row({ icon, label, text, meta, end, twoLines = false, strongColor }: RowProps) {
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'flex-start', mt: 0.25 }}>
      <Tooltip title={label} placement="left" disableInteractive>
        <Box sx={{ color: 'text.secondary', display: 'flex', pt: '2px', '& svg': { fontSize: 13 } }}>{icon}</Box>
      </Tooltip>
      <Tooltip title={text} placement="top-start" enterDelay={400} disableInteractive>
        <Typography
          variant="body2"
          sx={{
            flex: 1,
            minWidth: 0,
            wordBreak: 'break-all',
            ...(strongColor && { color: strongColor, fontWeight: 700 }),
            ...(twoLines
              ? { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }
              : { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }),
          }}
        >
          {text}
        </Typography>
      </Tooltip>
      {meta && (
        <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0, pt: '1px' }}>
          {meta}
        </Typography>
      )}
      {end}
    </Stack>
  );
}

/** 「…Agent」 로 끝나는 이름(예: AccessAgent). 홀로 쓴 Agent 는 아니다 */
const AGENT_NAME = /([A-Za-z0-9_]+Agent)(?![A-Za-z0-9_])/;

/** 글 속 Agent 이름만 굵은 색 글로 강조한다 */
function HighlightAgents({ text }: { text: string }) {
  // 묶음 괄호를 준 split 은 찾은 이름을 홀수 칸에 남긴다
  const parts = text.split(AGENT_NAME);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <Box key={i} component="span" sx={{ fontWeight: 700, color: 'secondary.main' }}>
            {part}
          </Box>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** 맡은 일 한 줄 — Worker · 분배 · 검수. 그 밖의 세션은 null */
const taskText = (session: AgentSession): string | null => {
  if (session.harness) {
    const { agent, folder } = session.harness;
    return folder ? `Worker · ${agent} · ${lastSegment(folder)}` : `Worker · ${agent}`;
  }
  if (session.task?.kind === 'distribute') return t('card.distributeTask', { args: session.task.args }).trim();
  if (session.task?.kind === 'audit') return t('card.auditTask', { target: session.task.args || t('card.oldestOpenRound') });
  return null;
};

interface Props {
  session: AgentSession;
  /** 걸린 시간을 재는 기준 시각(마지막 Snapshot 시각) */
  now: number;
  /** 종료 버튼 */
  onKill: () => void;
  /** /check 보내기 버튼 */
  onSendCheck: () => Promise<boolean>;
  /** 카드를 눌렀을 때 — 세션이 도는 zellij 창으로 간다 */
  onFocus: () => void;
}

export function SessionCard({ session, now, onKill, onSendCheck, onFocus }: Props) {
  const { t } = useTranslation();
  const busy = session.state === 'busy';
  const activityTime = elapsed(session.activity.at, now);
  const promptTime = elapsed(session.lastPrompt?.at ?? null, now);
  const checkTime = elapsed(session.check?.at ?? null, now);
  const task = taskText(session);
  const status = session.status;
  let context = '—';
  if (status?.contextPercent != null) context = `${status.contextPercent}%`;
  else if (status?.contextTokens != null) context = t('card.tokens', { value: status.contextTokens.toLocaleString() });
  const state = session.error
    ? { label: t('state.error'), color: 'error' as const, border: 'error.main' }
    : session.waiting
      ? { label: t('state.waiting'), color: 'warning' as const, border: 'warning.main' }
      : busy
        ? { label: t('state.working'), color: 'success' as const, border: 'success.dark' }
        : { label: t('state.idle'), color: 'default' as const, border: 'divider' };
  // zellij 칸에서 도는 세션만 누르면 그 창으로 간다
  const focusable = session.zellij !== null;
  // 카드 안 버튼을 눌렀거나 글자를 끌어 골랐을 때는 가지 않는다
  const onCardClick = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest('button') || window.getSelection()?.toString()) return;
    onFocus();
  };

  return (
    <Card
      variant="outlined"
      onClick={focusable ? onCardClick : undefined}
      sx={{
        p: 1,
        display: 'flex',
        gap: 1,
        borderColor: state.border,
        transition: 'border-color 0.3s, background-color 0.2s',
        ...(focusable && { cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }),
      }}
    >
      <Character kind={session.kind} busy={busy} seed={session.name} size={36} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        {session.kind === 'codex' && session.harness && (
          <Typography variant="body2" sx={{ fontWeight: 700, color: 'secondary.main', overflowWrap: 'anywhere' }}>
            {session.harness.agent}
          </Typography>
        )}
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
          <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {session.name}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0 }}>
            {session.kind === 'claude' ? 'Claude' : 'Codex'}
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Chip size="small" color={state.color} label={state.label} />
          <Tooltip title={t('card.quit')}>
            <IconButton
              size="small"
              onClick={onKill}
              sx={{
                p: '2px',
                color: 'text.secondary',
                border: 1,
                borderColor: 'divider',
                borderRadius: '50%',
                // 위는 밝게, 아래는 어둡게 그림자를 줘서 살짝 튀어나와 보이게 한다
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.15), 0 1px 2px rgba(0,0,0,0.35)',
                '&:hover': { color: 'error.main', borderColor: 'error.main' },
                '&:active': { boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.35)' },
              }}
            >
              <PowerSettingsNew sx={{ fontSize: 15 }} />
            </IconButton>
          </Tooltip>
        </Stack>
        {status && (
          <Box sx={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 1, my: 0.25, fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>
            <Box component="span" title={t('card.model')} sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{status.model ?? '—'}</Box>
            <Box component="span" title={t('card.effort')} sx={{ color: 'text.secondary' }}>effort {status.effort ?? '—'}</Box>
            <Box component="span" title={t('card.context')} sx={{ color: 'info.light' }}>ctx {context}</Box>
          </Box>
        )}
        {session.title && (
          <Typography variant="caption" component="div" sx={{ color: 'text.secondary', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            <HighlightAgents text={session.title} />
          </Typography>
        )}
        <Row icon={<FolderOutlined />} label={t('card.folder')} text={shortPath(session.cwd)} />
        <Row
          icon={<BoltOutlined />}
          label={t('card.now')}
          text={session.error?.text ?? session.activity.text}
          meta={running(activityTime)}
        />
        <Row
          icon={<ChatBubbleOutline />}
          label={t('card.lastCommand')}
          text={session.lastPrompt?.text ?? t('card.none')}
          meta={ago(promptTime)}
          twoLines
        />
        {task && <Row icon={<AssignmentOutlined />} label={t('card.task')} text={task} />}
        {/* Worker 든 일반 세션이든 /check 를 안 했어도 보내기 버튼과 함께 보인다 */}
        <Row
          icon={<FactCheckOutlined />}
          label="/check"
          text={session.check ? checkStatus(session.check, busy).label : t('check.notYet')}
          meta={ago(checkTime)}
          // 통과는 초록, 결함은 빨강 굵은 글
          strongColor={session.check?.result === 'pass' ? 'success.main' : session.check?.result === 'fail' ? 'error.main' : undefined}
          end={<SendCheckButton session={session} onClick={onSendCheck} />}
        />
      </Box>
    </Card>
  );
}

// 누른 순간 — 쑥 들어갔다가 크게 튀어나온다
const pressPop = keyframes`
  0% { transform: scale(1); }
  30% { transform: scale(0.6); }
  65% { transform: scale(1.35); }
  100% { transform: scale(1); }
`;
// 누른 순간 — 초록 고리가 퍼져 나가며 사라진다
const ringOut = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(102, 187, 106, 0.7); }
  100% { box-shadow: 0 0 0 8px rgba(102, 187, 106, 0); }
`;
/** 누른 뒤 초록 체크를 보여 주는 시간(ms) */
const SENT_SHOW_MS = 1500;
/** 초록 체크 뒤, 대화 기록에 /check 가 잡힐 때까지 기다리는 최대 시간(ms) — 안 잡히면 버튼을 다시 켠다 */
const WAIT_START_MS = 10_000;

/**
 * /check 보내기 — zellij 칸 안의 세션만 된다. 누르면 잠깐 초록 체크로 바뀐다.
 * check 가 도는 동안(보낸 직후 포함)은 도는 아이콘을 보이고 눌리지 않는다.
 * check 를 통과했으면 버튼 대신 ✅ 이모지를 보인다
 */
export function SendCheckButton({ session, onClick }: { session: AgentSession; onClick: () => Promise<boolean> }) {
  const { t } = useTranslation();
  // sent = 초록 체크, waiting = 보냈고 대화 기록에 잡히기를 기다리는 중
  const [phase, setPhase] = useState<'idle' | 'sending' | 'sent' | 'waiting'>('idle');
  // checkStatus 의 「check 중」과 같은 조건 — 보고 없이 끊긴 check 로 버튼이 영영 꺼지지 않게 일하는 중일 때만
  const checking = session.check?.result === 'running' && session.state === 'busy';
  useEffect(() => {
    if (phase === 'idle' || phase === 'sending') return;
    if (phase === 'waiting' && checking) {
      setPhase('idle'); // 이제 checking 이 버튼을 막는다
      return;
    }
    const timer = setTimeout(() => setPhase(phase === 'sent' ? 'waiting' : 'idle'), phase === 'sent' ? SENT_SHOW_MS : WAIT_START_MS);
    return () => clearTimeout(timer);
  }, [phase, checking]);
  const handleClick = async () => {
    setPhase('sending');
    setPhase((await onClick()) ? 'sent' : 'idle');
  };
  const sent = phase === 'sent';
  const spinning = !sent && (checking || phase === 'sending' || phase === 'waiting');
  const tip = !session.zellij
    ? t('card.sendCheckUnavailable')
    : spinning
      ? t('check.runningDetail')
      : t(session.state === 'busy' ? 'card.sendCheckQueued' : 'card.sendCheck', { pane: session.zellij });
  // 통과했으면 버튼 대신 체크 이모지를 보인다
  if (session.check?.result === 'pass') {
    return (
      <Tooltip title={t('check.passDetail')}>
        <Box component="span" sx={{ fontSize: 15, lineHeight: 1, px: '1px', cursor: 'default' }}>
          ✅
        </Box>
      </Tooltip>
    );
  }
  return (
    <Tooltip title={tip} disableInteractive>
      {/* 꺼진 버튼에도 설명이 뜨게 span 으로 감싼다 */}
      <span>
        <IconButton
          size="small"
          disabled={!session.zellij || phase !== 'idle' || checking}
          onClick={handleClick}
          sx={{
            // 누를 자리를 넓히고 테두리로 버튼임을 드러낸다 — 테두리는 글자색(꺼지면 회색)을 따른다
            p: '2px',
            border: '1px solid currentColor',
            borderRadius: 1,
            color: sent ? 'success.main' : 'info.main',
            '&:hover': { bgcolor: 'action.selected' },
            ...(sent && { animation: `${ringOut} 0.6s ease-out` }),
          }}
        >
          {sent ? (
            <CheckCircle color="success" sx={{ fontSize: 15, animation: `${pressPop} 0.4s ease-out` }} />
          ) : spinning ? (
            <CircularProgress color="info" size={13} thickness={5} sx={{ m: '1px' }} />
          ) : (
            <FactCheckOutlined sx={{ fontSize: 15 }} />
          )}
        </IconButton>
      </span>
    </Tooltip>
  );
}
