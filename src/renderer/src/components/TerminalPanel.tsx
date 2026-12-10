import { useEffect, useRef, useState } from 'react';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { Box, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { useTranslation } from 'react-i18next';
import { shortPath } from '../format';

/*
 * 앱 아래 터미널 — main 의 셸(PTY)과 xterm 화면을 잇는다.
 * 숨겨도(display: none) 이 컴포넌트는 남아 셸이 계속 돈다. 셸이 끝나면(exit) onExit 로 알린다.
 */

interface Props {
  visible: boolean;
  onHide: () => void;
  onExit: () => void;
}

export function TerminalPanel({ visible, onHide, onExit }: Props) {
  const { t } = useTranslation();
  const hostRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<Terminal | null>(null);
  const [cwd, setCwd] = useState('');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const bridge = window.agentKing.terminal;
    const xterm = new Terminal({
      fontFamily: 'Menlo, "Apple SD Gothic Neo", monospace',
      fontSize: 13,
      cursorBlink: true,
      scrollback: 5000,
      theme: { background: '#0e1117', foreground: '#e6edf3' },
    });
    const fit = new FitAddon();
    xterm.loadAddon(fit);
    xterm.open(host);
    xtermRef.current = xterm;

    // 숨긴 동안은 크기가 0 이라 맞추지 않는다 — 다시 보이면 ResizeObserver 가 맞춘다
    const fitToHost = () => {
      if (host.clientWidth > 0 && host.clientHeight > 0) fit.fit();
    };
    fitToHost();

    const stopData = bridge.onData((data) => xterm.write(data));
    const input = xterm.onData((data) => bridge.write(data));
    const resize = xterm.onResize(({ cols, rows }) => bridge.resize(cols, rows));
    void bridge.open(xterm.cols, xterm.rows).then(setCwd);
    xterm.focus();

    const observer = new ResizeObserver(fitToHost);
    observer.observe(host);
    return () => {
      observer.disconnect();
      input.dispose();
      resize.dispose();
      stopData();
      xterm.dispose();
      xtermRef.current = null;
    };
  }, []);

  useEffect(() => window.agentKing.terminal.onExit(onExit), [onExit]);

  useEffect(() => {
    if (visible) xtermRef.current?.focus();
  }, [visible]);

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 2, py: 0.5, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="caption" sx={{ fontWeight: 700 }}>
          {t('terminal.title')}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary', flex: 1 }}>
          {t('terminal.hint', { path: shortPath(cwd) })}
        </Typography>
        <Tooltip title={t('terminal.hide')}>
          <IconButton size="small" onClick={onHide}>
            <ExpandMore fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
      {/* 여백은 바깥 상자에 준다 — FitAddon 이 xterm 을 담은 상자의 여백을 빼지 않는다 */}
      <Box sx={{ flex: 1, minHeight: 0, pl: 1.5, pt: 0.5 }}>
        <Box ref={hostRef} sx={{ height: '100%' }} />
      </Box>
    </Box>
  );
}
