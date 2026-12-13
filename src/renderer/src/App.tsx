import { useEffect, useState } from 'react';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import NotificationsActiveOutlined from '@mui/icons-material/NotificationsActiveOutlined';
import NotificationsOffOutlined from '@mui/icons-material/NotificationsOffOutlined';
import ReplayOutlined from '@mui/icons-material/ReplayOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import TerminalOutlined from '@mui/icons-material/TerminalOutlined';
import { Alert, Box, Button, ButtonBase, Chip, IconButton, Snackbar, Stack, Tooltip, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { isResting } from '../../shared/session';
import type { LaunchResult } from '../../shared/types';
import { HarnessPanel } from './components/HarnessPanel';
import { KillDialog, type KillTarget } from './components/KillDialog';
import { LanguageMenu } from './components/LanguageMenu';
import { LaunchDialog, type LaunchTarget } from './components/LaunchDialog';
import { SessionBoard, type SessionFilter } from './components/SessionBoard';
import { TerminalPanel } from './components/TerminalPanel';
import { ZoomIndicator } from './components/ZoomIndicator';
import { WeeklyLimits } from './components/WeeklyLimits';
import { useNotifications } from './useNotifications';
import { useSnapshot } from './useSnapshot';

/** 아래 터미널 — closed: 셸 없음, shown: 보임, hidden: 숨겼지만 셸은 돈다 */
type TerminalState = 'closed' | 'shown' | 'hidden';

/** 아래 터미널 높이(px) */
const TERMINAL_HEIGHT = 320;
/** 알림을 껐으면 'off' */
const NOTIFY_KEY = 'agentking.notify';

interface FilterChipProps {
  label: string;
  color: 'primary' | 'success' | 'default' | 'warning';
  selected: boolean;
  onClick: () => void;
}

/** 누르면 그 상태의 카드만 보이고, 다시 누르면 전부 보인다 */
function FilterChip({ label, color, selected, onClick }: FilterChipProps) {
  return <Chip size="small" clickable color={color} variant={selected ? 'filled' : 'outlined'} label={label} onClick={onClick} />;
}

export function App() {
  const snapshot = useSnapshot();
  const { t, i18n } = useTranslation();
  const [target, setTarget] = useState<LaunchTarget | null>(null);
  const [killTarget, setKillTarget] = useState<KillTarget | null>(null);
  const [result, setResult] = useState<LaunchResult | null>(null);
  // 닫을 때 result 는 지우지 않는다 — 지우면 닫히는 애니메이션 동안 빈 빨간 알림이 잠깐 보인다
  const [resultOpen, setResultOpen] = useState(false);
  const [terminal, setTerminal] = useState<TerminalState>('closed');
  const [filter, setFilter] = useState<SessionFilter>('all');
  const [harnessOpen, setHarnessOpen] = useState(true);
  const [resuming, setResuming] = useState(false);
  const [notify, setNotify] = useState(() => localStorage.getItem(NOTIFY_KEY) !== 'off');
  useNotifications(snapshot, notify);

  // main 이 정한 언어(설정 language · macOS 언어)를 따른다. 설정을 고치면 다음 Snapshot 에서 바뀐다
  const language = snapshot?.language;
  useEffect(() => {
    if (!language) return;
    document.documentElement.lang = language;
    if (i18n.language !== language) void i18n.changeLanguage(language);
  }, [language, i18n]);

  // Ctrl + ` 로 터미널을 보이고 숨긴다. xterm 이 키를 먼저 먹지 않게 capture 단계에서 받는다
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // 한글 자판에서는 같은 키가 ₩ 라 글자(key) 대신 키 자리(code)로 본다
      if (!event.ctrlKey || event.code !== 'Backquote' || event.repeat) return;
      event.preventDefault();
      event.stopPropagation();
      setTerminal((current) => (current === 'shown' ? 'hidden' : 'shown'));
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  if (!snapshot) {
    return <Typography sx={{ color: 'text.secondary', p: 3 }}>{t('header.loading')}</Typography>;
  }

  const busy = snapshot.sessions.filter((session) => session.state === 'busy').length;
  const idle = snapshot.sessions.filter((session) => session.state === 'idle').length;
  // 「쉬는 세션 종료」 대상 — 확인 필요 · 에러로 멈춤은 사람이 이어 갈 세션이라 뺀다
  const restingSessions = snapshot.sessions.filter(isResting);
  const waiting = snapshot.sessions.filter((session) => session.waiting).length;
  // 네트워크 끊김 · 서버 오류로 멈춰 쉬는 세션
  const errored = snapshot.sessions.filter((session) => session.error);
  // 검수할 차례인데 검수 세션이 아직 없는 차수
  const readyRounds = snapshot.projects.flatMap((project) =>
    project.rounds.filter((round) => round.ready && !round.auditSessionId).map((round) => `${project.name} · ${round.folder}`),
  );

  const toggleFilter = (next: SessionFilter) => setFilter(filter === next ? 'all' : next);
  const toggleNotify = () => {
    localStorage.setItem(NOTIFY_KEY, notify ? 'off' : 'on');
    setNotify(!notify);
  };
  const showResult = (next: LaunchResult) => {
    setResult(next);
    setResultOpen(true);
  };
  const sendCheck = async (id: string): Promise<boolean> => {
    try {
      const result = await window.agentKing.sendCheck(id);
      showResult(result);
      return result.ok;
    } catch (error) {
      showResult({ ok: false, message: t('main.checkFailed', { reason: String(error) }) });
      return false;
    }
  };
  const resumeErrored = async () => {
    setResuming(true);
    showResult(await window.agentKing.resumeErrored());
    setResuming(false);
  };
  const open = async (path: string) => {
    const opened = await window.agentKing.open(path);
    if (!opened.ok) showResult(opened);
  };
  // 창을 옮겨 갔으면 이 앱은 뒤로 가니 실패만 알린다
  const focusSession = async (id: string) => {
    const focused = await window.agentKing.focusSession(id);
    if (!focused.ok) showResult(focused);
  };

  return (
    <Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 1.5, py: 0.75, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
          AgentKing
        </Typography>
        <FilterChip label={t('header.all', { count: snapshot.sessions.length })} color="primary" selected={filter === 'all'} onClick={() => setFilter('all')} />
        <FilterChip label={t('header.working', { count: busy })} color="success" selected={filter === 'busy'} onClick={() => toggleFilter('busy')} />
        <FilterChip label={t('header.idle', { count: idle })} color="default" selected={filter === 'idle'} onClick={() => toggleFilter('idle')} />
        <FilterChip label={t('header.waiting', { count: waiting })} color="warning" selected={filter === 'waiting'} onClick={() => toggleFilter('waiting')} />
        <Tooltip title={readyRounds.length > 0 ? readyRounds.join(' / ') : t('header.noAwaitingAudit')}>
          <Chip size="small" color="info" variant={readyRounds.length > 0 ? 'filled' : 'outlined'} label={t('header.awaitingAudit', { count: readyRounds.length })} />
        </Tooltip>
        <Box sx={{ flex: 1 }} />
        {snapshot.configError && (
          <Alert severity="warning" sx={{ py: 0 }}>
            {snapshot.configError}
          </Alert>
        )}
        {snapshot.monitorError && (
          <Alert severity="error" sx={{ py: 0 }}>
            {snapshot.monitorError}
          </Alert>
        )}
        <Tooltip
          title={
            errored.length > 0
              ? t('header.resumeTip', { text: t('main.resumeText'), names: errored.map((session) => session.name).join(', ') })
              : t('header.resumeNone')
          }
        >
          {/* 꺼진 버튼에도 설명이 뜨게 span 으로 감싼다 */}
          <span>
            <Button
              size="small"
              color="warning"
              variant={errored.length > 0 ? 'contained' : 'outlined'}
              startIcon={<ReplayOutlined />}
              disabled={errored.length === 0 || resuming}
              onClick={() => void resumeErrored()}
            >
              {resuming ? t('header.resuming') : t('header.resume', { count: errored.length })}
            </Button>
          </span>
        </Tooltip>
        <Button
          size="small"
          color="error"
          variant="outlined"
          disabled={snapshot.sessions.length === 0}
          onClick={() => setKillTarget({ title: t('header.quitAllTitle', { count: snapshot.sessions.length }), sessions: snapshot.sessions })}
        >
          {t('header.quitAll')}
        </Button>
        <Button
          size="small"
          color="error"
          variant="outlined"
          disabled={restingSessions.length === 0}
          onClick={() => setKillTarget({ title: t('header.quitIdleTitle', { count: restingSessions.length }), sessions: restingSessions, restingOnly: true })}
        >
          {t('header.quitIdle')}
        </Button>
        <Button
          size="small"
          variant={terminal === 'shown' ? 'contained' : 'outlined'}
          startIcon={<TerminalOutlined />}
          onClick={() => setTerminal(terminal === 'shown' ? 'hidden' : 'shown')}
        >
          {t('header.terminal')}
        </Button>
        <LanguageMenu language={snapshot.language} setting={snapshot.languageSetting} onFail={showResult} />
        <Tooltip title={notify ? t('header.notifyOff') : t('header.notifyOn')}>
          <IconButton size="small" onClick={toggleNotify} sx={{ color: notify ? 'text.primary' : 'text.disabled' }}>
            {notify ? <NotificationsActiveOutlined fontSize="small" /> : <NotificationsOffOutlined fontSize="small" />}
          </IconButton>
        </Tooltip>
        <Tooltip title={t('header.settings')}>
          <IconButton size="small" onClick={() => void window.agentKing.openConfig()}>
            <SettingsOutlined fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>

      <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}>
        <Box sx={{ flex: 1, minWidth: 0, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
          <SessionBoard
            sessions={snapshot.sessions}
            filter={filter}
            now={snapshot.at}
            onKill={setKillTarget}
            onSendCheck={sendCheck}
            onFocus={(id) => void focusSession(id)}
          />
          {snapshot.providers && <WeeklyLimits providers={snapshot.providers} />}
        </Box>
        {harnessOpen ? (
          <Box sx={{ width: 340, flexShrink: 0, overflow: 'auto', borderLeft: 1, borderColor: 'divider' }}>
            <HarnessPanel
              projects={snapshot.projects}
              sessions={snapshot.sessions}
              now={snapshot.at}
              onLaunch={setTarget}
              onKill={setKillTarget}
              onSendCheck={sendCheck}
              onOpen={(path) => void open(path)}
              onCollapse={() => setHarnessOpen(false)}
            />
          </Box>
        ) : (
          // 접힌 띠 — 누르면 다시 편다
          <Tooltip title={t('header.harnessExpand')} placement="left">
            <ButtonBase
              onClick={() => setHarnessOpen(true)}
              sx={{
                width: 28,
                flexShrink: 0,
                flexDirection: 'column',
                justifyContent: 'flex-start',
                gap: 1,
                pt: 1,
                borderLeft: 1,
                borderColor: 'divider',
                color: 'text.secondary',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <ChevronLeftRounded fontSize="small" />
              <Typography variant="overline" sx={{ writingMode: 'vertical-rl', textOrientation: 'sideways', lineHeight: 1 }}>
                {t('header.harnessFlow')}
              </Typography>
            </ButtonBase>
          </Tooltip>
        )}
      </Box>

      {/* 숨겨도 그대로 두어 셸이 계속 돈다. 셸이 끝나면 걷어 낸다 — 다음에 열면 새 셸 */}
      {terminal !== 'closed' && (
        <Box sx={{ height: TERMINAL_HEIGHT, flexShrink: 0, borderTop: 1, borderColor: 'divider', display: terminal === 'shown' ? 'block' : 'none' }}>
          <TerminalPanel visible={terminal === 'shown'} onHide={() => setTerminal('hidden')} onExit={() => setTerminal('closed')} />
        </Box>
      )}

      {target && (
        <LaunchDialog
          target={target}
          models={snapshot.models}
          onClose={() => setTarget(null)}
          onDone={(done) => {
            setTarget(null);
            showResult(done);
          }}
        />
      )}
      {killTarget && (
        <KillDialog
          target={killTarget}
          onClose={() => setKillTarget(null)}
          onDone={(done) => {
            setKillTarget(null);
            showResult(done);
          }}
        />
      )}
      <Snackbar open={resultOpen} autoHideDuration={6000} onClose={() => setResultOpen(false)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity={result?.ok ? 'success' : 'error'} onClose={() => setResultOpen(false)} variant="filled">
          {result?.message}
        </Alert>
      </Snackbar>
      <ZoomIndicator />
    </Box>
  );
}
