// 언어를 가장 먼저 초기화한다 — 화면을 그리기 전에
import './i18n';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import { App } from './App';

const theme = createTheme({
  palette: {
    mode: 'dark',
    background: { default: '#0e1117', paper: '#161b22' },
  },
  typography: {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", sans-serif',
    // 대시보드처럼 빽빽하게 — MUI 기본(14)보다 작게. 모든 글 크기가 이 비율로 줄어든다
    fontSize: 12,
    // 경로 · 영문 이름이 대문자로 바뀌지 않게
    button: { textTransform: 'none' },
    overline: { textTransform: 'none', letterSpacing: '0.04em' },
  },
  shape: { borderRadius: 6 },
  components: {
    MuiButton: { styleOverrides: { sizeSmall: { padding: '1px 8px', minHeight: 24 } } },
    MuiChip: { styleOverrides: { sizeSmall: { height: 18, fontSize: 11, '& .MuiChip-label': { paddingLeft: 6, paddingRight: 6 } } } },
    MuiIconButton: { styleOverrides: { sizeSmall: { padding: 3 } } },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </StrictMode>,
);
