import type { AgentKingBridge } from '../../shared/types';

declare global {
  interface Window {
    /** preload 가 내보낸 main 통로 */
    agentKing: AgentKingBridge;
  }
}
