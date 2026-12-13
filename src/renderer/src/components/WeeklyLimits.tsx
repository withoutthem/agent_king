import { Box, LinearProgress, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import type { Snapshot } from '../../../shared/types';

export function WeeklyLimits({ providers }: { providers: Snapshot['providers'] }) {
  const { t, i18n } = useTranslation();
  return (
    <Box component="section" aria-label={t('quota.title')} sx={{ mt: 'auto', p: 1.5 }}>
      <Typography component="h2" variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>{t('quota.title')}</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(210px, 100%), 1fr))', gap: 1 }}>
        {(['claude', 'codex'] as const).map((kind) => {
          const { installed, connected, weekly } = providers[kind];
          const name = kind === 'claude' ? 'Claude' : 'Codex';
          const used = weekly?.usedPercent;
          const color = used === undefined ? 'text.secondary' : used >= 80 ? 'error.light' : used >= 50 ? 'warning.light' : 'success.light';
          const resetTime = weekly?.resetsAt && new Date(weekly.resetsAt).toLocaleString(i18n.language, {
            weekday: 'short', hour: '2-digit', minute: '2-digit',
          });
          return (
            <Box key={kind} sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1.5, bgcolor: 'background.paper' }}>
              <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mb: 1 }}>
                <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 700 }}>{name}</Typography>
                {resetTime && <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('quota.reset', { time: resetTime })}</Typography>}
                <Typography component="span" sx={{ ml: 'auto', color, fontWeight: 700, fontVariantNumeric: 'tabular-nums', fontSize: used === undefined ? 12 : 25, lineHeight: '30px' }}>
                  {used === undefined ? t(!installed ? 'quota.missing' : !connected ? 'quota.offline' : 'quota.pending') : `${used}%`}
                </Typography>
              </Box>
              {used === undefined ? (
                <Box sx={{ height: 10, borderRadius: 5, bgcolor: 'action.hover' }} />
              ) : (
                <LinearProgress variant="determinate" value={used} aria-label={t('quota.label', { provider: name })}
                  sx={{ height: 10, borderRadius: 5, bgcolor: 'action.hover', '& .MuiLinearProgress-bar': { borderRadius: 5, bgcolor: color } }} />
              )}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
