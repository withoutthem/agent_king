import { useState, type FormEvent } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { t } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { LaunchRequest, LaunchResult, ModelChoice } from '../../../shared/types';

/** 실행 버튼이 연 창의 대상 — 모델(과 분배면 Worker 수 · 의도)만 이 창에서 고른다 */
export type LaunchTarget =
  /** distributing = 이 저장소에서 이미 떠 있는 분배 세션 이름 */
  | { kind: 'distribute'; project: string; distributing: string[] }
  | { kind: 'workers'; project: string; folder: string; agents: string[] }
  | { kind: 'audit'; project: string; folder: string; round: string; openAgents: number };

/** 마지막으로 띄운 모델 — 다음에 창을 열면 먼저 골라 둔다 */
const MODEL_KEY = 'agentking.model';
const FORM_ID = 'launch-form';

const describe = (target: LaunchTarget): { title: string; detail: string } => {
  switch (target.kind) {
    case 'distribute':
      return {
        title: t('launch.distributeTitle', { project: target.project }),
        detail:
          t('launch.distributeDetail') +
          (target.distributing.length > 0 ? t('launch.distributeRunning', { names: target.distributing.join(', ') }) : ''),
      };
    case 'workers':
      return {
        title:
          target.agents.length === 1
            ? t('launch.workerTitle', { folder: target.folder, agent: target.agents[0] })
            : t('launch.workersTitle', { folder: target.folder, count: target.agents.length }),
        detail: t('launch.workersDetail', { agents: target.agents.join(', ') }),
      };
    case 'audit':
      return {
        title: t('launch.auditTitle', { folder: target.folder }),
        detail:
          t('launch.auditDetail', { round: target.round }) +
          (target.openAgents > 0 ? t('launch.auditOpenAgents', { count: target.openAgents }) : ''),
      };
  }
};

const toRequest = (target: LaunchTarget, model: string, count: string, intent: string): LaunchRequest => {
  switch (target.kind) {
    case 'distribute':
      return { kind: 'distribute', project: target.project, count, intent, model };
    case 'workers':
      return { kind: 'workers', project: target.project, folder: target.folder, agents: target.agents, model };
    case 'audit':
      return { kind: 'audit', project: target.project, folder: target.folder, model };
  }
};

/** 지난번 모델이 아직 설정에 있으면 그것, 없으면 첫 모델 */
const initialModel = (models: ModelChoice[]): string => {
  const saved = localStorage.getItem(MODEL_KEY);
  return models.some((choice) => choice.id === saved) ? (saved ?? '') : (models[0]?.id ?? '');
};

interface Props {
  target: LaunchTarget;
  models: ModelChoice[];
  onClose: () => void;
  onDone: (result: LaunchResult) => void;
}

export function LaunchDialog({ target, models, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const [model, setModel] = useState(() => initialModel(models));
  const [count, setCount] = useState('3');
  const [intent, setIntent] = useState('');
  const [sending, setSending] = useState(false);
  const { title, detail } = describe(target);

  // Worker 수 자리는 숫자가 아니어도 된다(예: 추천하는 Agent수) — 비어 있지만 않으면 그대로 넘긴다
  const countValue = count.trim();
  const countValid = countValue !== '';
  const canSubmit = Boolean(model) && (target.kind !== 'distribute' || countValid) && !sending;
  const command = `/distribute ${countValid ? countValue : 'N'}${intent.trim() ? ` ${intent.trim()}` : ''}`;

  /** Enter 로도 띄운다 */
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setSending(true);
    localStorage.setItem(MODEL_KEY, model);
    const result = await window.agentKing.launch(toRequest(target, model, countValue, intent.trim()));
    setSending(false);
    onDone(result);
  };

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
          {detail}
        </Typography>
        <form id={FORM_ID} onSubmit={(event) => void submit(event)}>
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            {target.kind === 'distribute' && (
              <>
                <TextField
                  label={t('launch.count')}
                  size="small"
                  autoFocus
                  placeholder={t('launch.countPlaceholder')}
                  value={count}
                  onChange={(event) => setCount(event.target.value)}
                  error={!countValid}
                  helperText={countValid ? null : t('launch.countRequired')}
                />
                <TextField
                  label={t('launch.intent')}
                  size="small"
                  placeholder={t('launch.intentPlaceholder')}
                  value={intent}
                  onChange={(event) => setIntent(event.target.value)}
                  helperText={command}
                />
              </>
            )}
            <TextField select size="small" label={t('launch.model')} value={model} onChange={(event) => setModel(event.target.value)}>
              {models.map((choice) => (
                <MenuItem key={choice.id} value={choice.id}>
                  {choice.label}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        </form>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('launch.cancel')}</Button>
        <Button type="submit" form={FORM_ID} variant="contained" disabled={!canSubmit}>
          {t('launch.submit')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
