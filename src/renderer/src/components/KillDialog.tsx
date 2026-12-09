import { useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import type { AgentSession, LaunchResult } from '../../../shared/types';

/** 종료 버튼이 연 창의 대상 — 세션 하나 · 폴더 묶음 · 차수 Worker · 모두 · 쉬는 세션 */
export interface KillTarget {
  title: string;
  sessions: AgentSession[];
  /** 「쉬는 세션 종료」— 누를 때 main 이 다시 보고 그사이 쉬는 중이 아니게 된 세션은 남긴다 */
  restingOnly?: boolean;
}

/** 세션 카드와 같은 상태 이름 */
const stateLabel = (session: AgentSession): string =>
  session.error ? '에러로 멈춤' : session.waiting ? '확인 필요' : session.state === 'busy' ? '일하는 중' : '쉬는 중';

interface Props {
  target: KillTarget;
  onClose: () => void;
  onDone: (result: LaunchResult) => void;
}

export function KillDialog({ target, onClose, onDone }: Props) {
  const [sending, setSending] = useState(false);
  const busy = target.sessions.filter((session) => session.state === 'busy').length;

  const submit = async () => {
    setSending(true);
    const result = await window.agentKing.kill(
      target.sessions.map((session) => session.id),
      target.restingOnly === true,
    );
    setSending(false);
    onDone(result);
  };

  return (
    <Dialog open onClose={sending ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{target.title}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
          아래 세션 프로세스와 그 하위 프로세스(MCP 서버 · 백그라운드 명령 등)에 종료 신호를 보냅니다. 3초 안에 끝나지 않으면 강제 종료합니다. zellij 칸에서 돌던 세션은 그 칸도 닫고, 마지막 칸이면 창까지 닫습니다. 그 밖의 터미널(IntelliJ 등)은 남습니다.
          {busy > 0 && ` 일하는 중인 세션이 ${busy}개 있습니다.`}
          {target.restingOnly && ' 누를 때 다시 보고, 그사이 일을 시작했거나 확인 필요 · 에러로 멈춤이 된 세션은 남깁니다.'}
        </Typography>
        <Box sx={{ maxHeight: 240, overflow: 'auto' }}>
          {target.sessions.map((session) => (
            <Stack key={session.id} direction="row" spacing={1} sx={{ py: 0.25 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {session.name}
              </Typography>
              <Typography variant="body2" sx={{ color: session.state === 'busy' ? 'success.main' : 'text.secondary' }}>
                {session.kind === 'claude' ? 'Claude' : 'Codex'} · {stateLabel(session)} · pid {session.pid}
              </Typography>
            </Stack>
          ))}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={sending}>
          취소
        </Button>
        <Button variant="contained" color="error" disabled={sending} onClick={() => void submit()}>
          {sending ? '종료하는 중…' : `${target.sessions.length}개 종료`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
