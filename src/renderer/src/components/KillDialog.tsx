import { useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { t } from 'i18next';
import { useTranslation } from 'react-i18next';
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
  session.error ? t('state.error') : session.waiting ? t('state.waiting') : session.state === 'busy' ? t('state.working') : t('state.idle');

interface Props {
  target: KillTarget;
  onClose: () => void;
  onDone: (result: LaunchResult) => void;
}

export function KillDialog({ target, onClose, onDone }: Props) {
  const { t } = useTranslation();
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
          {t('kill.detail')}
          {busy > 0 && t('kill.busy', { count: busy })}
          {target.restingOnly && t('kill.restingOnly')}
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
          {t('kill.cancel')}
        </Button>
        <Button variant="contained" color="error" disabled={sending} onClick={() => void submit()}>
          {sending ? t('kill.sending') : t('kill.submit', { count: target.sessions.length })}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
