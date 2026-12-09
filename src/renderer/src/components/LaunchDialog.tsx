import { useState, type FormEvent } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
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
        title: `${target.project} — 분배`,
        detail:
          '저장소 폴더에서 /distribute N [의도] 를 Ghostty 새 창에 띄웁니다.' +
          (target.distributing.length > 0 ? ` 이 저장소에 분배 세션이 이미 떠 있습니다(${target.distributing.join(', ')}) — 같은 TODO 를 두 번 나누지 않게 확인하세요.` : ''),
      };
    case 'workers':
      return {
        title: target.agents.length === 1 ? `${target.folder} — ${target.agents[0]} 실행` : `${target.folder} — Worker ${target.agents.length}기 실행`,
        detail: `${target.agents.join(', ')} 를 /start 로 띄웁니다. 종료했거나 이미 떠 있는 Worker 는 뺐습니다.`,
      };
    case 'audit':
      return {
        title: `${target.folder} — 검수`,
        detail:
          `새 세션에서 /audit ${target.round} 을 띄웁니다.` +
          (target.openAgents > 0 ? ` 아직 (종료) 하지 않은 Worker 가 ${target.openAgents}기 있습니다 — audit 스킬은 이때 남은 Worker 를 알리고 멈춥니다.` : ''),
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
                  label="Worker 수"
                  size="small"
                  autoFocus
                  placeholder="예: 3 · 추천하는 Agent수"
                  value={count}
                  onChange={(event) => setCount(event.target.value)}
                  error={!countValid}
                  helperText={countValid ? null : '비어 있으면 안 됩니다'}
                />
                <TextField
                  label="분배 의도 (선택)"
                  size="small"
                  placeholder="예: frontend 위주"
                  value={intent}
                  onChange={(event) => setIntent(event.target.value)}
                  helperText={command}
                />
              </>
            )}
            <TextField select size="small" label="모델" value={model} onChange={(event) => setModel(event.target.value)}>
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
        <Button onClick={onClose}>취소</Button>
        <Button type="submit" form={FORM_ID} variant="contained" disabled={!canSubmit}>
          띄우기
        </Button>
      </DialogActions>
    </Dialog>
  );
}
