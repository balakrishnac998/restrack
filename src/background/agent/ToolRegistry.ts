import type { ToolDefinition } from '@/providers/types';
import type { AnyAgentTool } from './AgentTool';

export class ToolRegistry {
  private readonly tools = new Map<string, AnyAgentTool>();

  constructor(tools: readonly AnyAgentTool[]) {
    for (const tool of tools) this.tools.set(tool.name, tool);
  }

  get(name: string): AnyAgentTool | undefined {
    return this.tools.get(name);
  }

  definitions(): ToolDefinition[] {
    return [...this.tools.values()].map((tool) => tool.definition());
  }
}
