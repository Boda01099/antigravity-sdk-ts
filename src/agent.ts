// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { AgentConfig, ConnectionStrategy } from './connections/connection.js';
import { Conversation } from './conversation/conversation.js';
import { HookRunner } from './hooks/hooks.js';
import * as policy from './hooks/policy.js';
import { ToolRunner } from './tools/toolRunner.js';
import { TriggerRunner } from './triggers/triggers.js';
import type { Trigger } from './triggers/triggers.js';
import { ChatResponse, BuiltinTools, CapabilitiesConfig } from './types.js';
import type { Content } from './types.js';
import { McpBridge } from './mcp/bridge.js';
import { ToolContext } from './tools/toolContext.js';

export class Agent {
  // Config copy preserved from caller mutation
  readonly _config: AgentConfig;

  private _strategy: ConnectionStrategy | null = null;
  private _conversation: Conversation | null = null;
  private _toolRunner: ToolRunner | null = null;
  private _hookRunner: HookRunner | null = null;
  private _triggerRunner: TriggerRunner | null = null;
  private _mcpBridge: McpBridge | null = null;

  private _pendingHooks: any[] = [];
  private _pendingTriggers: Trigger[] = [];
  private _exitStack: (() => Promise<void>)[] = [];

  constructor(config: AgentConfig) {
    const configClass = config.constructor as any;
    this._config = new configClass({
      ...config,
      capabilities: config.capabilities ? new CapabilitiesConfig(config.capabilities) : undefined,
    });

    if (this._config.responseSchema) {
      this._config.capabilities.finishToolSchemaJson =
        typeof this._config.responseSchema === 'string'
          ? this._config.responseSchema
          : JSON.stringify(this._config.responseSchema);
    }

    this._pendingHooks = [...config.hooks];
    this._pendingTriggers = [...config.triggers];
  }

  registerHook(hook: any): void {
    if (!this._hookRunner) {
      this._pendingHooks.push(hook);
      return;
    }
    this._hookRunner.registerHook(hook);
  }

  register_hook(hook: any): void {
    this.registerHook(hook);
  }

  registerTrigger(trigger: Trigger): void {
    if (this._triggerRunner || this._conversation) {
      throw new Error('Cannot register triggers after the agent has started.');
    }
    this._pendingTriggers.push(trigger);
  }

  register_trigger(trigger: Trigger): void {
    this.registerTrigger(trigger);
  }

  async start(): Promise<Agent> {
    try {
      this._hookRunner = new HookRunner();

      // Register pending hooks
      for (const hook of this._pendingHooks) {
        this._hookRunner.registerHook(hook);
      }
      this._pendingHooks = [];

      // Apply policies
      const activePolicies = [...this._config.policies];
      const cfg = this._config.capabilities;
      const readOnlyTools = new Set<string>(BuiltinTools.readOnly());

      let activeTools: Set<string>;
      if (cfg.enabledTools !== undefined && cfg.enabledTools !== null) {
        activeTools = new Set(cfg.enabledTools);
      } else if (cfg.disabledTools !== undefined && cfg.disabledTools !== null) {
        const disabled = new Set<string>(cfg.disabledTools);
        activeTools = new Set(BuiltinTools.allTools().filter((t) => !disabled.has(t)));
      } else {
        activeTools = new Set(BuiltinTools.allTools());
      }

      let hasWriteTools = false;
      for (const tool of activeTools) {
        if (!readOnlyTools.has(tool)) {
          hasWriteTools = true;
          break;
        }
      }

      const hasMcpServers = this._config.mcpServers && this._config.mcpServers.length > 0;
      const hasToolDecideHook = this._hookRunner.preToolCallDecideHooks.length > 0;

      if ((hasWriteTools || hasMcpServers) && activePolicies.length === 0 && !hasToolDecideHook) {
        throw new Error(
          'Write tools or MCP servers are enabled without a safety policy. ' +
            'Add policies=[policy.allow_all()] to approve all tool calls, ' +
            "or policies=[policy.deny_all(), policy.allow('tool_name')] " +
            'to selectively allow specific tools.',
        );
      }

      if (activePolicies.length > 0) {
        this._hookRunner.registerHook(policy.enforce(activePolicies));
      }

      const allTools = [...this._config.tools];
      // Connect MCP servers
      if (this._config.mcpServers && this._config.mcpServers.length > 0) {
        this._mcpBridge = new McpBridge();
        this._exitStack.push(async () => {
          await this._mcpBridge?.stop();
        });

        for (const serverCfg of this._config.mcpServers) {
          await this._mcpBridge.connect(serverCfg);
        }
        allTools.push(...this._mcpBridge.tools);
      }

      this._toolRunner = new ToolRunner(allTools);

      this._strategy = this._config.createStrategy(this._toolRunner, this._hookRunner);

      // Start connection
      await this._strategy.__aenter__();
      this._exitStack.push(async () => {
        await this._strategy?.__aexit__();
      });

      const connection = this._strategy.connect();
      this._conversation = new Conversation(connection, this._config.capabilities);

      // Start triggers
      if (this._pendingTriggers.length > 0) {
        this._triggerRunner = new TriggerRunner(
          [...this._pendingTriggers],
          this._conversation.connection,
        );
        await this._triggerRunner.start();
        this._exitStack.push(async () => {
          await this._triggerRunner?.stop();
        });
        this._pendingTriggers = [];
      }

      // Wire ToolContext
      if (this._toolRunner) {
        const ctx = new ToolContext(this._conversation.connection);
        this._toolRunner.setContext(ctx);
      }

      return this;
    } catch (err) {
      await this.close();
      throw err;
    }
  }

  async close(): Promise<void> {
    const stack = [...this._exitStack];
    this._exitStack = [];
    for (let i = stack.length - 1; i >= 0; i--) {
      try {
        await stack[i]();
      } catch (err) {
        console.error('Error in agent cleanup step:', err);
      }
    }
    this._conversation = null;
    this._strategy = null;
    this._toolRunner = null;
    this._hookRunner = null;
    this._triggerRunner = null;
    this._mcpBridge = null;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.close();
  }

  async __aenter__(): Promise<Agent> {
    return await this.start();
  }

  async __aexit__(excType?: any, excVal?: any, excTb?: any): Promise<void> {
    await this.close();
  }

  async chat(prompt: Content): Promise<ChatResponse> {
    return await this.conversation.chat(prompt);
  }

  get isStarted(): boolean {
    return this._conversation !== null;
  }

  get conversation(): Conversation {
    if (!this._conversation) {
      throw new Error("Agent session not started. Use 'async with Agent(...)' or start().");
    }
    return this._conversation;
  }

  get conversationId(): string | null {
    if (!this._conversation) {
      return null;
    }
    return this._conversation.conversationId || null;
  }

  get conversation_id(): string | null {
    return this.conversationId;
  }
}
