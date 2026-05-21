// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Agent } from './agent.js';
import { AgentConfig, Connection, ConnectionStrategy } from './connections/connection.js';
import {
  BuiltinTools,
  CapabilitiesConfig,
  HookResult,
  ToolCall,
  AskQuestionInteractionSpec,
  Step,
} from './types.js';
import { PreTurnHook, HookContext } from './hooks/hooks.js';
import * as policy from './hooks/policy.js';
import {
  asyncInput,
  AskQuestionHook,
  ToolConfirmationHook,
  runInteractiveLoop,
} from './utils/interactive.js';

const mockQuestion = vi.fn();
const mockClose = vi.fn();
const mockOnce = vi.fn();
const mockRemoveListener = vi.fn();

vi.mock('readline/promises', () => {
  return {
    createInterface: () => ({
      question: mockQuestion,
      close: mockClose,
      once: mockOnce,
      removeListener: mockRemoveListener,
    }),
  };
});

class MockConnection extends Connection {
  isStarted = false;

  get isIdle() {
    return true;
  }

  get conversationId() {
    return 'mock-conv-id';
  }

  async start() {
    this.isStarted = true;
  }

  async close() {
    this.isStarted = false;
  }

  async send(prompt: any) {}

  registerMessageHandler(handler: (message: any) => void) {
    return () => {};
  }

  async *receiveSteps(): AsyncIterable<Step> {
    yield new Step({ isCompleteResponse: true, content: 'mock response' });
  }

  async sendTriggerNotification(content: string) {}
}

class MockConnectionStrategy extends ConnectionStrategy {
  conn = new MockConnection();

  connect() {
    return this.conn;
  }

  async __aenter__() {
    await this.conn.start();
  }

  async __aexit__() {
    await this.conn.close();
  }
}

class MockAgentConfig extends AgentConfig {
  createStrategy() {
    return new MockConnectionStrategy();
  }
}

describe('Agent Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should start and close session successfully', async () => {
    const config = new MockAgentConfig({
      systemInstructions: 'test instructions',
    });

    const ag = new Agent(config);
    expect(ag.isStarted).toBe(false);

    await ag.start();
    expect(ag.isStarted).toBe(true);
    expect(ag.conversationId).toBe('mock-conv-id');
    expect(ag.conversation_id).toBe('mock-conv-id');

    await ag.close();
    expect(ag.isStarted).toBe(false);
  });

  it('should handle context manager async enter/exit', async () => {
    const config = new MockAgentConfig({
      systemInstructions: 'test instructions',
    });

    const ag = new Agent(config);
    const entered = await ag.__aenter__();
    expect(entered).toBe(ag);
    expect(ag.isStarted).toBe(true);
    await ag.__aexit__();
    expect(ag.isStarted).toBe(false);
  });

  it('should handle Symbol.asyncDispose', async () => {
    const config = new MockAgentConfig({
      systemInstructions: 'test instructions',
    });

    const ag = new Agent(config);
    await ag.start();
    expect(ag.isStarted).toBe(true);
    expect(ag[Symbol.asyncDispose]).toBeDefined();
    await ag[Symbol.asyncDispose]();
    expect(ag.isStarted).toBe(false);
  });

  it('should enforce write tools require policies or hooks', async () => {
    const config = new MockAgentConfig({
      systemInstructions: 'test instructions',
      capabilities: new CapabilitiesConfig({
        enabledTools: [BuiltinTools.EDIT_FILE],
      }),
      policies: [],
    });

    const ag = new Agent(config);
    await expect(ag.start()).rejects.toThrow(
      /Write tools or MCP servers are enabled without a safety policy/,
    );
  });

  it('should bypass write tools check when policies are provided', async () => {
    const config = new MockAgentConfig({
      systemInstructions: 'test instructions',
      capabilities: new CapabilitiesConfig({
        enabledTools: [BuiltinTools.EDIT_FILE],
      }),
      policies: [policy.deny('*')],
    });

    const ag = new Agent(config);
    await ag.start();
    expect(ag.isStarted).toBe(true);
    await ag.close();
  });

  it('should accept read-only tools without policies', async () => {
    const config = new MockAgentConfig({
      systemInstructions: 'test instructions',
      capabilities: new CapabilitiesConfig({
        enabledTools: BuiltinTools.readOnly(),
      }),
      policies: [],
    });

    const ag = new Agent(config);
    await ag.start();
    expect(ag.isStarted).toBe(true);
    await ag.close();
  });

  it('should register hooks dynamically and pre-start', async () => {
    class MyPreTurnHook extends PreTurnHook {
      async run(context: HookContext, data: any) {
        return new HookResult(true);
      }
    }
    const preHook = new MyPreTurnHook();
    const config = new MockAgentConfig({
      systemInstructions: 'test instructions',
      hooks: [preHook],
    });

    const ag = new Agent(config);
    const dynHook = new MyPreTurnHook();
    ag.registerHook(dynHook);

    await ag.start();
    const hookRunner = (ag as any)._hookRunner;
    expect(hookRunner.preTurnHooks).toContain(preHook);
    expect(hookRunner.preTurnHooks).toContain(dynHook);
    await ag.close();
  });

  it('should not allow registering triggers after start', async () => {
    const config = new MockAgentConfig({
      systemInstructions: 'test instructions',
    });
    const ag = new Agent(config);
    await ag.start();
    expect(() => ag.registerTrigger({} as any)).toThrow();
    await ag.close();
  });

  it('asyncInput should return user input', async () => {
    mockQuestion.mockResolvedValue('user response');
    const res = await asyncInput('hello: ');
    expect(res).toBe('user response');
    expect(mockQuestion).toHaveBeenCalledWith('hello: ');
  });

  it('ToolConfirmationHook should prompt and return HookResult', async () => {
    const hook = new ToolConfirmationHook();
    mockQuestion.mockResolvedValue('y');
    const res = await hook.run({} as any, { name: 'run_command', args: {} } as any);
    expect(res.allow).toBe(true);

    mockQuestion.mockResolvedValue('n');
    const res2 = await hook.run({} as any, { name: 'run_command', args: {} } as any);
    expect(res2.allow).toBe(false);
  });

  it('AskQuestionHook should collect freeform and option responses', async () => {
    const hook = new AskQuestionHook();
    const spec = new AskQuestionInteractionSpec([
      { question: 'Q1', options: [{ id: 'opt1', text: 'Option 1' }], isMultiSelect: false },
      { question: 'Q2', options: [], isMultiSelect: false },
    ]);

    mockQuestion.mockResolvedValueOnce('1');
    mockQuestion.mockResolvedValueOnce('hello world');

    const result = await hook.run({} as any, spec);
    expect(result.cancelled).toBe(false);
    expect(result.responses).toHaveLength(2);
    expect(result.responses[0].selectedOptionIds).toEqual(['opt1']);
    expect(result.responses[1].freeformResponse).toBe('hello world');
  });

  it('runInteractiveLoop should run loop until exit', async () => {
    const config = new MockAgentConfig({
      systemInstructions: 'test instructions',
    });
    const ag = new Agent(config);
    await ag.start();

    mockQuestion.mockResolvedValueOnce('hello');
    mockQuestion.mockResolvedValueOnce('quit');

    await runInteractiveLoop(ag);
    await ag.close();
  });

  it('should support Symbol.asyncDispose', async () => {
    const config = new MockAgentConfig({
      systemInstructions: 'test instructions',
    });
    const ag = new Agent(config);
    await ag.start();
    expect(ag.isStarted).toBe(true);

    await ag[Symbol.asyncDispose]();
    expect(ag.isStarted).toBe(false);
  });
});
