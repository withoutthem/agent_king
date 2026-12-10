import { Chip, Tooltip } from '@mui/material';
import type { CheckState } from '../../../shared/types';
import { t } from 'i18next';
import { ago, checkStatus, elapsed } from '../format';

interface Props {
  check: CheckState | null;
  /** 세션이 일하는 중인가 — 보고 없이 쉬고 있으면 /check 가 멈춘 것이다 */
  busy: boolean;
  now: number;
}

/** 이 세션에서 한 마지막 /check 결과. /check 를 안 했으면 아무것도 그리지 않는다 */
export function CheckBadge({ check, busy, now }: Props) {
  if (!check) return null;
  const status = checkStatus(check, busy);
  const time = elapsed(check.at, now);
  return (
    <Tooltip title={time && time !== t('time.justNow') ? `${status.detail} · ${ago(time)}` : status.detail}>
      <Chip size="small" variant="outlined" color={status.color} label={status.label} sx={{ flexShrink: 0 }} />
    </Tooltip>
  );
}
