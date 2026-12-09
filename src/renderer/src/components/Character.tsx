import { keyframes } from '@emotion/react';
import { Box } from '@mui/material';
import type { AgentKind } from '../../../shared/types';

/*
 * 세션 캐릭터 — Claude 는 동그란 젤리, Codex 는 네모 로봇. 색은 세션 이름으로 정한다(같은 세션은 늘 같은 색).
 * 일하는 중: 통통 튀고 눈을 굴리며 머리 위 톱니가 돈다. 쉬는 중: 눈을 감고 천천히 숨 쉬며 z 가 떠오른다.
 */

const bounce = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-5px); }
`;
const breathe = keyframes`
  0%, 100% { transform: scale(1, 1); }
  50% { transform: scale(1.03, 0.97); }
`;
const look = keyframes`
  0%, 40% { transform: translateX(0); }
  50%, 70% { transform: translateX(1.6px); }
  80%, 100% { transform: translateX(-1.2px); }
`;
const spin = keyframes`
  to { transform: rotate(360deg); }
`;
const floatUp = keyframes`
  0% { opacity: 0; transform: translate(0, 0) scale(0.7); }
  25% { opacity: 1; }
  100% { opacity: 0; transform: translate(7px, -16px) scale(1.1); }
`;

/** 이름 → 색상환 각도 */
const hueOf = (seed: string): number => {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
};

interface Props {
  kind: AgentKind;
  busy: boolean;
  /** 색을 정하는 값(세션 이름) */
  seed: string;
  size?: number;
}

export function Character({ kind, busy, seed, size = 76 }: Props) {
  const hue = hueOf(seed);
  const body = `hsl(${hue} 70% 62%)`;
  const shade = `hsl(${hue} 55% 38%)`;

  const eyes = busy ? (
    <g>
      <circle cx="33" cy="44" r="4.5" fill="#fff" />
      <circle cx="47" cy="44" r="4.5" fill="#fff" />
      <g className="pupils">
        <circle cx="33" cy="44.5" r="2.2" fill="#1b1f24" />
        <circle cx="47" cy="44.5" r="2.2" fill="#1b1f24" />
      </g>
    </g>
  ) : (
    <g fill="none" stroke="#1b1f24" strokeWidth="2" strokeLinecap="round">
      <path d="M29 45 q4 3 8 0" />
      <path d="M43 45 q4 3 8 0" />
    </g>
  );

  return (
    <Box
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        '& .body': {
          transformBox: 'fill-box',
          transformOrigin: 'center bottom',
          animation: busy ? `${bounce} 0.8s ease-in-out infinite` : `${breathe} 3.2s ease-in-out infinite`,
        },
        '& .pupils': { animation: `${look} 2.6s ease-in-out infinite` },
        '& .gear': { transformBox: 'fill-box', transformOrigin: 'center', animation: `${spin} 1.4s linear infinite` },
        '& .z': { animation: `${floatUp} 2.8s ease-in infinite`, opacity: 0 },
        '& .z.late': { animationDelay: '1.4s' },
      }}
    >
      <svg viewBox="0 0 80 80" width={size} height={size} aria-hidden>
        <ellipse cx="40" cy="74" rx="20" ry="3" fill="rgba(0,0,0,0.35)" />
        <g className="body">
          {kind === 'claude' ? (
            <>
              <ellipse cx="30" cy="69" rx="6" ry="3.5" fill={shade} />
              <ellipse cx="50" cy="69" rx="6" ry="3.5" fill={shade} />
              <path d="M40 20 C58 20 66 33 66 47 C66 61 56 69 40 69 C24 69 14 61 14 47 C14 33 22 20 40 20 Z" fill={body} />
              <circle cx="25" cy="52" r="3.5" fill="rgba(255,120,150,0.45)" />
              <circle cx="55" cy="52" r="3.5" fill="rgba(255,120,150,0.45)" />
            </>
          ) : (
            <>
              <line x1="40" y1="24" x2="40" y2="14" stroke={shade} strokeWidth="2.5" />
              <circle cx="40" cy="12" r="3.5" fill={busy ? '#7ee787' : shade} />
              <rect x="17" y="24" width="46" height="44" rx="11" fill={body} />
              <rect x="23" y="33" width="34" height="22" rx="7" fill="rgba(0,0,0,0.18)" />
            </>
          )}
          {eyes}
          {busy ? <circle cx="40" cy="55" r="2" fill="#1b1f24" /> : <path d="M37 56 h6" stroke="#1b1f24" strokeWidth="1.8" strokeLinecap="round" />}
        </g>
        {busy ? (
          <g className="gear" fill="none" stroke="#7ee787" strokeWidth="2.5">
            <circle cx="67" cy="14" r="6" strokeDasharray="3.2 2.4" />
          </g>
        ) : (
          <g fill="#9da7b3" fontSize="11" fontWeight="700" fontFamily="sans-serif">
            <text className="z" x="60" y="22">
              z
            </text>
            <text className="z late" x="64" y="16">
              z
            </text>
          </g>
        )}
      </svg>
    </Box>
  );
}
