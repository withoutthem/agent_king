import type { MouseEvent, ReactNode } from 'react';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import BoltOutlined from '@mui/icons-material/BoltOutlined';
import ChatBubbleOutline from '@mui/icons-material/ChatBubbleOutlineOutlined';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import FolderOutlined from '@mui/icons-material/FolderOutlined';
import PowerSettingsNew from '@mui/icons-material/PowerSettingsNew';
import { Box, Card, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import type { AgentSession } from '../../../shared/types';
import { checkStatus, elapsed, lastSegment, shortPath } from '../format';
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

/** 카드 한 줄 — 아이콘 · 값. 잘린 값은 마우스를 올리면 다 보인다 */
function Row({ icon, label, text, meta, end, twoLines = false, strongColor }: RowProps) {
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'flex-start', mt: 0.25 }}>
      <Tooltip title={label} placement="left">
        <Box sx={{ color: 'text.secondary', display: 'flex', pt: '2px', '& svg': { fontSize: 13 } }}>{icon}</Box>
      </Tooltip>
      <Tooltip title={text} placement="bottom-start" enterDelay={400}>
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
  if (session.task?.kind === 'distribute') return `분배 · /distribute ${session.task.args}`.trim();
  if (session.task?.kind === 'audit') return `검수 · ${session.task.args || '가장 오래된 열린 차수'}`;
  return null;
};

interface Props {
  session: AgentSession;
  /** 걸린 시간을 재는 기준 시각(마지막 Snapshot 시각) */
  now: number;
  /** 종료 버튼 */
  onKill: () => void;
  /** /check 보내기 버튼 */
  onSendCheck: () => void;
  /** 카드를 눌렀을 때 — 세션이 도는 zellij 창으로 간다 */
  onFocus: () => void;
}

export function SessionCard({ session, now, onKill, onSendCheck, onFocus }: Props) {
  const busy = session.state === 'busy';
  const activityTime = elapsed(session.activity.at, now);
  const promptTime = elapsed(session.lastPrompt?.at ?? null, now);
  const checkTime = elapsed(session.check?.at ?? null, now);
  const task = taskText(session);
  const state = session.error
    ? { label: '에러로 멈춤', color: 'error' as const, border: 'error.main' }
    : session.waiting
      ? { label: '확인 필요', color: 'warning' as const, border: 'warning.main' }
      : busy
        ? { label: '일하는 중', color: 'success' as const, border: 'success.dark' }
        : { label: '쉬는 중', color: 'default' as const, border: 'divider' };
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
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
          <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {session.name}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0 }}>
            {session.kind === 'claude' ? 'Claude' : 'Codex'}
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Chip size="small" color={state.color} label={state.label} />
          <Tooltip title="세션 종료">
            <IconButton size="small" onClick={onKill} sx={{ p: '2px', color: 'text.secondary', '&:hover': { color: 'error.main' } }}>
              <PowerSettingsNew sx={{ fontSize: 15 }} />
            </IconButton>
          </Tooltip>
        </Stack>
        {session.title && (
          <Typography variant="caption" component="div" sx={{ color: 'text.secondary', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            <HighlightAgents text={session.title} />
          </Typography>
        )}
        <Row icon={<FolderOutlined />} label="폴더" text={shortPath(session.cwd)} />
        <Row
          icon={<BoltOutlined />}
          label="지금"
          text={session.error?.text ?? session.activity.text}
          meta={activityTime === '방금' ? activityTime : activityTime && `${activityTime}째`}
        />
        <Row
          icon={<ChatBubbleOutline />}
          label="마지막 명령"
          text={session.lastPrompt?.text ?? '아직 없음'}
          meta={promptTime && `${promptTime} 전`}
          twoLines
        />
        {task && <Row icon={<AssignmentOutlined />} label="맡은 일" text={task} />}
        {/* Worker 는 /check 를 안 했어도 보내기 버튼과 함께 보인다 */}
        {(session.harness || session.check) && (
          <Row
            icon={<FactCheckOutlined />}
            label="/check"
            text={session.check ? checkStatus(session.check, busy).label : '아직 안 함'}
            meta={checkTime && `${checkTime} 전`}
            // 통과는 초록, 결함은 빨강 굵은 글
            strongColor={session.check?.result === 'pass' ? 'success.main' : session.check?.result === 'fail' ? 'error.main' : undefined}
            end={session.harness && <SendCheckButton session={session} onClick={onSendCheck} />}
          />
        )}
      </Box>
    </Card>
  );
}

/** /check 보내기 — zellij 칸 안의 세션만 된다 */
export function SendCheckButton({ session, onClick }: { session: AgentSession; onClick: () => void }) {
  const tip = session.zellij
    ? `/check 보내기 — zellij ${session.zellij} 칸에 입력합니다${session.state === 'busy' ? '(일하는 중이면 줄 세워 뒀다가 처리)' : ''}`
    : 'zellij 칸 밖에서 도는 세션이라 보낼 수 없습니다 — 그 창에서 직접 입력하세요';
  return (
    <Tooltip title={tip}>
      {/* 꺼진 버튼에도 설명이 뜨게 span 으로 감싼다 */}
      <span>
        <IconButton size="small" disabled={!session.zellij} onClick={onClick} sx={{ p: '1px', color: 'info.main' }}>
          <FactCheckOutlined sx={{ fontSize: 15 }} />
        </IconButton>
      </span>
    </Tooltip>
  );
}
