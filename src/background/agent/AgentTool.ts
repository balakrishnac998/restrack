import type { ZodType } from 'zod';
import type { ToolEffect } from '@/shared/constants/enums';
import { toProviderJsonSchema } from '@/providers/jsonSchema';
import type { ToolDefinition } from '@/providers/types';

export interface ToolContext {
  readonly tabId?: number;
}

export abstract class AgentTool<Input> {
  abstract readonly name: string;
  abstract readonly description: string;
  abstract readonly effect: ToolEffect;
  abstract readonly schema: ZodType<Input>;

  definition(): ToolDefinition {
    return { name: this.name, description: this.description, inputSchema: toProviderJsonSchema(this.schema) };
  }

  abstract execute(input: Input, context: ToolContext): Promise<string>;

  summarize(input: Input): string {
    return `${this.name} ${JSON.stringify(input)}`;
  }
}

export type AnyAgentTool = AgentTool<unknown>;
