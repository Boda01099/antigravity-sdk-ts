// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { CapabilitiesConfig, Step, ToolResult, BuiltinTools } from '../types.js';
import type { Content, McpServerConfig, SystemInstructions } from '../types.js';

export abstract class AgentConfig {
  systemInstructions?: string | SystemInstructions;
  capabilities: CapabilitiesConfig;
  tools: any[];
  policies: any[];
  hooks: any[];
  triggers: any[];
  mcpServers: McpServerConfig[];
  workspaces: string[];
  conversationId?: string;
  saveDir?: string;
  appDataDir?: string;
  responseSchema?: any;
  skillsPaths: string[];

  constructor(init?: Partial<AgentConfig>) {
    this.systemInstructions = init?.systemInstructions;
    this.capabilities =
      init?.capabilities ??
      new CapabilitiesConfig({
        enabledTools: BuiltinTools.readOnly(),
      });
    this.tools = init?.tools ?? [];
    this.policies = init?.policies ?? [];
    this.hooks = init?.hooks ?? [];
    this.triggers = init?.triggers ?? [];
    this.mcpServers = init?.mcpServers ?? [];
    this.workspaces = init?.workspaces ?? [];
    this.conversationId = init?.conversationId;
    this.saveDir = init?.saveDir;
    this.appDataDir = init?.appDataDir;
    this.responseSchema = init?.responseSchema;
    this.skillsPaths = init?.skillsPaths ?? [];

    if (this.responseSchema !== undefined && typeof this.responseSchema === 'string') {
      try {
        JSON.parse(this.responseSchema);
      } catch (err: any) {
        throw new Error('responseSchema string is not valid JSON.');
      }
    }
  }

  abstract createStrategy(toolRunner: any, hookRunner: any): ConnectionStrategy;
}

export abstract class Connection {
  abstract get isIdle(): boolean;
  abstract get conversationId(): string;

  abstract start(): Promise<void>;
  abstract close(): Promise<void>;
  abstract send(prompt: Content | null, ...args: any[]): Promise<void>;
  abstract registerMessageHandler(handler: (message: any) => void): (() => void) | void;
  abstract receiveSteps(): AsyncIterable<Step>;

  async disconnect(): Promise<void> {}
  async cancel(): Promise<void> {}
  async delete(): Promise<void> {}
  async signalIdle(): Promise<void> {}
  async waitForIdle(): Promise<void> {}
  async waitForWakeup(timeout = 300.0): Promise<boolean> {
    return false;
  }
  async sendToolResults(results: ToolResult[]): Promise<void> {}
  abstract sendTriggerNotification(content: string): Promise<void>;
}

export abstract class ConnectionStrategy {
  abstract connect(): Connection;
  abstract __aenter__(): Promise<void>;
  abstract __aexit__(excType?: any, excVal?: any, excTb?: any): Promise<void>;
}
