import { useEffect, useState } from 'react';
import type { Snapshot } from '../../shared/types';

/** main 이 2초마다 보내는 최신 상태 */
export function useSnapshot(): Snapshot | null {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  useEffect(() => {
    let active = true;
    const stop = window.agentKing.onSnapshot(setSnapshot);
    // 화면이 뜨기 전에 나간 것을 받는다 — 그사이 새것이 왔으면 그대로 둔다
    void window.agentKing.latest().then((first) => {
      if (active && first) setSnapshot((current) => current ?? first);
    });
    return () => {
      active = false;
      stop();
    };
  }, []);

  return snapshot;
}
