import { useEffect, useState } from 'react';
import { Box, Fade } from '@mui/material';

/** 보인 뒤 사라지기까지(ms) */
const SHOW_MS = 1200;

interface ZoomInfo {
  percent: number;
  width: number;
  height: number;
}

/**
 * ⌘+ · ⌘- · ⌘0 으로 확대 비율이 바뀌면 우측 상단에 「비율 · 화면 크기」를 잠깐 보인다.
 * 확대가 바뀌면 화면 크기(CSS px)도 바뀌어 resize 가 온다. 비율이 그대로면 창 크기만 바꾼 것이라 보이지 않는다.
 */
export function ZoomIndicator() {
  const [info, setInfo] = useState<ZoomInfo | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let lastFactor = window.agentKing.zoomFactor();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const onResize = () => {
      const factor = window.agentKing.zoomFactor();
      if (factor === lastFactor) return;
      lastFactor = factor;
      setInfo({ percent: Math.round(factor * 100), width: window.innerWidth, height: window.innerHeight });
      setOpen(true);
      clearTimeout(timer);
      timer = setTimeout(() => setOpen(false), SHOW_MS);
    };

    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      clearTimeout(timer);
    };
  }, []);

  if (!info) return null;
  return (
    <Fade in={open}>
      <Box
        sx={{
          position: 'fixed',
          top: 56,
          right: 16,
          zIndex: (theme) => theme.zIndex.tooltip,
          px: 1.5,
          py: 0.75,
          borderRadius: 1,
          bgcolor: 'rgba(0, 0, 0, 0.8)',
          color: '#fff',
          fontSize: 14,
          fontWeight: 600,
          fontVariantNumeric: 'tabular-nums',
          pointerEvents: 'none',
        }}
      >
        {info.percent}% · {info.width} × {info.height}
      </Box>
    </Fade>
  );
}
