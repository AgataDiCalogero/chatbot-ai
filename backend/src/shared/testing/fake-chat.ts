import type { AgentService } from '../../modules/agent/agent.service.ts';
import type { MemoryService } from '../../modules/memory/memory.service.ts';

/** Dipendenze chat che non vengono mai chiamate: per i test di rotte che non riguardano la chat. */
export function fakeChat(): { memory: MemoryService; agent: AgentService } {
  const unused = () => Promise.reject(new Error('non previsto in questo test'));
  return {
    memory: { createConversation: unused, getHistory: unused, loadWindow: unused, append: unused },
    agent: { runTurn: unused },
  };
}
