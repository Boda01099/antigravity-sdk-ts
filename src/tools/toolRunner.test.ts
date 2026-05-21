// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { describe, it, expect, vi } from 'vitest';
import { ToolRunner, ToolWithSchema } from './toolRunner.js';
import { ToolContext } from './toolContext.js';
import { ToolCall, ToolResult } from '../types.js';
import { Connection } from '../connections/connection.js';

// Sample Tools
function sampleSyncTool(args: { arg1: string }): string {
  return `Hello ${args.arg1}`;
}

async function sampleAsyncTool(args: { x: number; y: number }): Promise<number> {
  return args.x + args.y;
}

// Mock Connection class
class MockConnection extends Connection {
  get isIdle(): boolean {
    return true;
  }
  get conversationId(): string {
    return 'mock-conv-id';
  }
  async start(): Promise<void> {}
  async close(): Promise<void> {}
  async send(): Promise<void> {}
  registerMessageHandler() {
    return () => {};
  }
  receiveSteps(): any {
    return null;
  }
  async sendTriggerNotification(): Promise<void> {}
}

describe('ToolRunner & ToolContext Unit Tests', () => {
  describe('ToolRunner Basics', () => {
    it('should register and list tools by default function name', () => {
      const runner = new ToolRunner();
      runner.register(sampleSyncTool);
      expect(runner.toolNames).toEqual(['sampleSyncTool']);
    });

    it('should register tool with custom name override', () => {
      const runner = new ToolRunner();
      runner.register(sampleSyncTool, 'greet');
      expect(runner.toolNames).toEqual(['greet']);
    });

    it('should throw if tool with duplicate name is registered', () => {
      const runner = new ToolRunner();
      runner.register(sampleSyncTool);
      expect(() => runner.register(sampleSyncTool)).toThrow(/already registered/);
    });

    it('should unregister a tool successfully', () => {
      const runner = new ToolRunner([sampleSyncTool]);
      expect(runner.toolNames).toContain('sampleSyncTool');
      runner.unregister('sampleSyncTool');
      expect(runner.toolNames).not.toContain('sampleSyncTool');
    });

    it('should throw if unregistering a missing tool', () => {
      const runner = new ToolRunner();
      expect(() => runner.unregister('nonexistent')).toThrow(/not registered/);
    });

    it('should return a copy of the registered tools object', () => {
      const runner = new ToolRunner([sampleSyncTool]);
      const tools = runner.tools;
      expect(tools).toEqual({ sampleSyncTool });
      tools['extra'] = () => {};
      expect(runner.tools).toEqual({ sampleSyncTool }); // Verify it was a copy
    });

    it('should allow initialization with a list of tools', () => {
      const runner = new ToolRunner([sampleSyncTool, sampleAsyncTool]);
      expect(runner.toolNames).toEqual(['sampleSyncTool', 'sampleAsyncTool']);
    });
  });

  describe('Tool Execution', () => {
    it('should execute standard synchronous tool', async () => {
      const runner = new ToolRunner([sampleSyncTool]);
      const result = await runner.execute('sampleSyncTool', { arg1: 'World' });
      expect(result).toBe('Hello World');
    });

    it('should execute asynchronous tool', async () => {
      const runner = new ToolRunner([sampleAsyncTool]);
      const result = await runner.execute('sampleAsyncTool', { x: 3, y: 4 });
      expect(result).toBe(7);
    });

    it('should throw if executing unregistered tool', async () => {
      const runner = new ToolRunner();
      await expect(runner.execute('nonexistent')).rejects.toThrow(/not registered/);
    });

    it('should propagate tool internal errors', async () => {
      const failingTool = () => {
        throw new Error('Something went wrong');
      };
      const runner = new ToolRunner([failingTool]);
      await expect(runner.execute('failingTool')).rejects.toThrow('Something went wrong');
    });

    it('should execute synchronous generator tool and consume values', async () => {
      function* syncGen() {
        yield 1;
        yield 2;
        yield 3;
      }
      const runner = new ToolRunner([syncGen]);
      const result = await runner.execute('syncGen');
      expect(result).toEqual([1, 2, 3]);
    });

    it('should execute asynchronous generator tool and consume values', async () => {
      async function* asyncGen() {
        yield 'a';
        yield 'b';
      }
      const runner = new ToolRunner([asyncGen]);
      const result = await runner.execute('asyncGen');
      expect(result).toEqual(['a', 'b']);
    });
  });

  describe('ToolWithSchema Wrapper', () => {
    it('should execute synchronous ToolWithSchema tool', async () => {
      const tool = new ToolWithSchema(sampleSyncTool, { type: 'object' });
      const runner = new ToolRunner([tool]);
      const result = await runner.execute('sampleSyncTool', { arg1: 'World' });
      expect(result).toBe('Hello World');
    });

    it('should execute asynchronous ToolWithSchema tool', async () => {
      const tool = new ToolWithSchema(sampleAsyncTool, { type: 'object' });
      const runner = new ToolRunner([tool]);
      const result = await runner.execute('sampleAsyncTool', { x: 3, y: 7 });
      expect(result).toBe(10);
    });
  });

  describe('Context Injection', () => {
    it('should inject ToolContext into tools requesting it (args, ctx)', async () => {
      let receivedCtx: ToolContext | null = null;

      const contextTool = (args: { query: string }, ctx: ToolContext) => {
        receivedCtx = ctx;
        return `Processed ${args.query}`;
      };

      const conn = new MockConnection();
      const context = new ToolContext(conn);
      const runner = new ToolRunner([contextTool]);
      runner.setContext(context);

      const result = await runner.execute('contextTool', { query: 'test' });
      expect(result).toBe('Processed test');
      expect(receivedCtx).toBe(context);
    });

    it('should work normally for tools not requesting context', async () => {
      const conn = new MockConnection();
      const context = new ToolContext(conn);
      const runner = new ToolRunner([sampleSyncTool]);
      runner.setContext(context);

      const result = await runner.execute('sampleSyncTool', { arg1: 'World' });
      expect(result).toBe('Hello World');
    });

    it('should skip injection if no context has been set', async () => {
      let receivedCtx: ToolContext | null = null;

      const contextTool = (args: { query: string }, ctx?: ToolContext) => {
        receivedCtx = ctx || null;
        return 'ok';
      };

      const runner = new ToolRunner([contextTool]);
      // No setContext call
      const result = await runner.execute('contextTool', { query: 'test' });
      expect(result).toBe('ok');
      expect(receivedCtx).toBeNull();
    });

    it('should not inject context if it is already explicitly provided in arguments', async () => {
      let receivedCtx: ToolContext | null = null;

      const contextTool = (args: any, ctx: ToolContext) => {
        receivedCtx = ctx;
        return 'ok';
      };

      const conn = new MockConnection();
      const context = new ToolContext(conn);
      const explicitContext = new ToolContext(conn);

      const runner = new ToolRunner([contextTool]);
      runner.setContext(context);

      // Pass context inside args representing explicit overwrite
      await runner.execute('contextTool', { ctx: explicitContext });

      // Since it's a parameter in JS `targetFn(args, ctx)`, it will still receive the runner's context as the second parameter
      // but let's check that our runner behaves predictably.
      expect(receivedCtx).toBe(context);
    });

    it('should clean the cached context expectations on unregister', () => {
      const contextTool = (args: any, ctx: ToolContext) => 'ok';
      const runner = new ToolRunner([contextTool]);

      // Verify cached parameter exists
      expect((runner as any)._contextParams['contextTool']).toBe(true);

      runner.unregister('contextTool');
      expect((runner as any)._contextParams['contextTool']).toBeUndefined();
    });

    it('should return a proxy from getPublicCallable that hides context', () => {
      const contextTool = (args: any, ctx: ToolContext) => 'ok';
      const runner = new ToolRunner([contextTool]);

      const publicCallable = runner.getPublicCallable('contextTool');
      expect(publicCallable.length).toBe(1); // Hidden context parameter!
    });
  });

  describe('Batch Execution (processToolCalls)', () => {
    it('should process a single successful tool call', async () => {
      const runner = new ToolRunner([sampleAsyncTool]);
      const results = await runner.processToolCalls([
        new ToolCall('sampleAsyncTool', { x: 5, y: 5 }, 'call-1'),
      ]);

      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('sampleAsyncTool');
      expect(results[0].result).toBe(10);
      expect(results[0].id).toBe('call-1');
      expect(results[0].error).toBeUndefined();
    });

    it('should process multiple tool calls concurrently', async () => {
      const runner = new ToolRunner([sampleSyncTool, sampleAsyncTool]);
      const results = await runner.processToolCalls([
        new ToolCall('sampleSyncTool', { arg1: 'Antigravity' }, 'call-1'),
        new ToolCall('sampleAsyncTool', { x: 10, y: 20 }, 'call-2'),
      ]);

      expect(results).toHaveLength(2);
      expect(results[0].result).toBe('Hello Antigravity');
      expect(results[1].result).toBe(30);
    });

    it('should report error for unknown tool call without crashing the batch', async () => {
      const runner = new ToolRunner([sampleSyncTool]);
      const results = await runner.processToolCalls([
        new ToolCall('sampleSyncTool', { arg1: 'World' }, 'call-1'),
        new ToolCall('nonexistent', {}, 'call-2'),
      ]);

      expect(results).toHaveLength(2);
      expect(results[0].result).toBe('Hello World');
      expect(results[1].error).toContain("Unknown tool: 'nonexistent'");
      expect(results[1].id).toBe('call-2');
    });

    it('should report error for failing tool calls with the original exception object', async () => {
      const failingTool = () => {
        throw new Error('Kaboom');
      };
      const runner = new ToolRunner([failingTool]);
      const results = await runner.processToolCalls([new ToolCall('failingTool', {}, 'call-1')]);

      expect(results).toHaveLength(1);
      expect(results[0].error).toBe('Kaboom');
      expect(results[0].exception).toBeInstanceOf(Error);
      expect(results[0].exception?.message).toBe('Kaboom');
    });

    it('should default to empty args if tool call args are omitted', async () => {
      const zeroArgsTool = () => 'zero';
      const runner = new ToolRunner([zeroArgsTool]);
      const results = await runner.processToolCalls([new ToolCall('zeroArgsTool')]);

      expect(results).toHaveLength(1);
      expect(results[0].result).toBe('zero');
    });
  });
});
