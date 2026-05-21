// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LocalConnection } from './connection.js';
import { Step, ToolResult } from '../../types.js';

let connectAttempts = 0;
let shouldFailTimes = 0;
let sentData: string[] = [];

vi.mock('ws', () => {
  class MockWebSocket {
    static OPEN = 1;
    static CONNECTING = 0;
    readyState = 1;
    listeners: Record<string, Function[]> = {};
    url: string;
    headers: any;

    constructor(url: string, options?: any) {
      this.url = url;
      this.headers = options?.headers;
      connectAttempts++;
      if (connectAttempts <= shouldFailTimes) {
        setTimeout(() => {
          if (this.listeners['error']) {
            this.listeners['error'].forEach((cb) => cb(new Error('Connection failed')));
          }
        }, 0);
      } else {
        setTimeout(() => {
          if (this.listeners['open']) {
            this.listeners['open'].forEach((cb) => cb());
          }
        }, 0);
      }
    }

    on(event: string, cb: Function) {
      if (!this.listeners[event]) {
        this.listeners[event] = [];
      }
      this.listeners[event].push(cb);
    }

    once(event: string, cb: Function) {
      this.on(event, cb);
    }

    send(data: string, cb?: (err?: any) => void) {
      sentData.push(data);
      if (cb) cb();
    }

    ping() {}
    close() {
      if (this.listeners['close']) {
        this.listeners['close'].forEach((cb) => cb(1000, 'Normal Close'));
      }
    }
  }

  return {
    default: MockWebSocket,
  };
});

describe('LocalConnection Unit Tests', () => {
  beforeEach(() => {
    connectAttempts = 0;
    shouldFailTimes = 0;
    sentData = [];
  });

  it('should connect successfully and send headers', async () => {
    const conn = new LocalConnection({
      wsUrl: 'ws://localhost:9000',
      apiKey: 'test-key',
      maxRetries: 1,
    });
    await conn.start();
    expect(connectAttempts).toBe(1);

    const wsInstance = (conn as any).ws;
    expect(wsInstance.headers).toEqual({ 'x-goog-api-key': 'test-key' });

    await conn.close();
  });

  it('should retry connection if it fails initially', async () => {
    shouldFailTimes = 2;
    const conn = new LocalConnection({
      wsUrl: 'ws://localhost:9000',
      apiKey: 'test-key',
      maxRetries: 3,
      retryDelayMs: 10,
    });
    await conn.start();
    expect(connectAttempts).toBe(3);
    await conn.close();
  });

  it('should throw error after exhausting all retries', async () => {
    shouldFailTimes = 5;
    const conn = new LocalConnection({
      wsUrl: 'ws://localhost:9000',
      apiKey: 'test-key',
      maxRetries: 3,
      retryDelayMs: 5,
    });
    await expect(conn.start()).rejects.toThrow();
    expect(connectAttempts).toBe(3);
  });

  it('should send standard and complex prompts', async () => {
    const conn = new LocalConnection({
      wsUrl: 'ws://localhost:9000',
    });
    await conn.start();

    await conn.send('Hello Antigravity');
    expect(sentData).toHaveLength(1);
    expect(JSON.parse(sentData[0])).toEqual({ user_input: 'Hello Antigravity' });

    await conn.send(null);
    expect(sentData).toHaveLength(2);
    expect(JSON.parse(sentData[1])).toEqual({ user_input: '' });

    await conn.close();
  });

  it('should support JSON-RPC style request-response matching', async () => {
    const conn = new LocalConnection({
      wsUrl: 'ws://localhost:9000',
    });
    await conn.start();

    const wsInstance = (conn as any).ws;
    setTimeout(() => {
      const incoming = {
        id: 1,
        result: { status: 'success' },
      };
      wsInstance.listeners['message'].forEach((cb: Function) => cb(JSON.stringify(incoming)));
    }, 10);

    const result = await conn.sendRequest('someMethod', { foo: 'bar' });
    expect(result).toEqual({ status: 'success' });
    expect(JSON.parse(sentData[0])).toEqual({
      jsonrpc: '2.0',
      id: 1,
      method: 'someMethod',
      params: { foo: 'bar' },
    });

    await conn.close();
  });

  it('should stream incoming steps parsed from step_update events', async () => {
    const conn = new LocalConnection({
      wsUrl: 'ws://localhost:9000',
    });
    await conn.start();

    const wsInstance = (conn as any).ws;

    setTimeout(() => {
      wsInstance.listeners['message'].forEach((cb: Function) =>
        cb(
          JSON.stringify({
            step_update: {
              step_index: 1,
              trajectory_id: 'traj-123',
              text: 'Thinking about the request',
              state: 'STATE_ACTIVE',
            },
          }),
        ),
      );
    }, 5);

    setTimeout(() => {
      wsInstance.listeners['message'].forEach((cb: Function) =>
        cb(
          JSON.stringify({
            step_update: {
              step_index: 2,
              trajectory_id: 'traj-123',
              text: 'Found the result',
              state: 'STATE_DONE',
            },
          }),
        ),
      );
      conn.close();
    }, 15);

    const stepsList: Step[] = [];
    for await (const step of conn.receiveSteps()) {
      stepsList.push(step);
    }

    expect(stepsList).toHaveLength(2);
    expect(stepsList[0].stepIndex).toBe(1);
    expect(stepsList[0].content).toBe('Thinking about the request');
    expect(stepsList[0].status).toBe('ACTIVE');
    expect(stepsList[1].stepIndex).toBe(2);
    expect(stepsList[1].content).toBe('Found the result');
    expect(stepsList[1].status).toBe('DONE');
  });

  it('should send tool results', async () => {
    const conn = new LocalConnection({
      wsUrl: 'ws://localhost:9000',
    });
    await conn.start();

    const results = [
      new ToolResult('test-tool', {
        id: 'call-1',
        result: { data: 42 },
      }),
    ];

    await conn.sendToolResults(results);
    expect(sentData).toHaveLength(1);
    expect(JSON.parse(sentData[0])).toEqual({
      tool_response: {
        id: 'call-1',
        response_json: JSON.stringify({ data: 42 }),
      },
    });

    await conn.close();
  });

  it('should prevent redundant connections via the start guard', async () => {
    const conn = new LocalConnection({
      wsUrl: 'ws://localhost:9000',
      apiKey: 'test-key',
      maxRetries: 1,
    });
    await conn.start();
    expect(connectAttempts).toBe(1);

    // Call start again
    await conn.start();
    // The attempt count should still be 1 because the start guard returned immediately
    expect(connectAttempts).toBe(1);

    await conn.close();
  });

  it('should return a cleanup function to unsubscribe message handlers', async () => {
    const conn = new LocalConnection({
      wsUrl: 'ws://localhost:9000',
    });
    await conn.start();

    const messagesReceived: any[] = [];
    const unsubscribe = conn.registerMessageHandler((msg) => {
      messagesReceived.push(msg);
    });

    const wsInstance = (conn as any).ws;
    const testMsg1 = { type: 'test1' };
    wsInstance.listeners['message'].forEach((cb: Function) => cb(JSON.stringify(testMsg1)));
    expect(messagesReceived).toEqual([testMsg1]);

    // Unsubscribe and verify no more messages are received
    unsubscribe();
    const testMsg2 = { type: 'test2' };
    wsInstance.listeners['message'].forEach((cb: Function) => cb(JSON.stringify(testMsg2)));
    expect(messagesReceived).toEqual([testMsg1]);

    await conn.close();
  });

  it('should deeply parse tool_calls and usage_metadata from incoming step_update events', async () => {
    const conn = new LocalConnection({
      wsUrl: 'ws://localhost:9000',
    });
    await conn.start();

    const wsInstance = (conn as any).ws;

    setTimeout(() => {
      wsInstance.listeners['message'].forEach((cb: Function) =>
        cb(
          JSON.stringify({
            step_update: {
              step_index: 1,
              trajectory_id: 'traj-123',
              text: 'Thinking',
              state: 'STATE_ACTIVE',
              tool_calls: [
                {
                  name: 'view_file',
                  args: { path: '/foo/bar.txt' },
                  id: 'call-1',
                  canonical_path: '/resolved/foo/bar.txt',
                },
              ],
              usage_metadata: {
                prompt_token_count: 10,
                total_token_count: 20,
              },
            },
          }),
        ),
      );
      conn.close();
    }, 10);

    const stepsList: Step[] = [];
    for await (const step of conn.receiveSteps()) {
      stepsList.push(step);
    }

    expect(stepsList).toHaveLength(1);
    const step = stepsList[0];
    expect(step.toolCalls).toHaveLength(1);
    expect(step.toolCalls[0].name).toBe('view_file');
    expect(step.toolCalls[0].args).toEqual({ path: '/foo/bar.txt' });
    expect(step.toolCalls[0].id).toBe('call-1');
    expect(step.toolCalls[0].canonicalPath).toBe('/resolved/foo/bar.txt');

    expect(step.usageMetadata).toBeDefined();
    expect(step.usageMetadata?.promptTokenCount).toBe(10);
    expect(step.usageMetadata?.totalTokenCount).toBe(20);
  });

  it('should timeout sendRequest calls if no response is received in 30 seconds', async () => {
    const conn = new LocalConnection({
      wsUrl: 'ws://localhost:9000',
    });
    // Connect first using real timers
    await conn.start();

    vi.useFakeTimers();
    try {
      const requestPromise = conn.sendRequest('someMethod', {});

      // Advance timers by 30 seconds
      vi.advanceTimersByTime(30000);

      await expect(requestPromise).rejects.toThrow('JSON-RPC request timed out after 30s');
    } finally {
      vi.useRealTimers();
      await conn.close();
    }
  });

  it('should propagate errors by rejecting outstanding receiveSteps promises instead of resolving gracefully', async () => {
    const conn = new LocalConnection({
      wsUrl: 'ws://localhost:9000',
    });
    await conn.start();

    const iterator = conn.receiveSteps()[Symbol.asyncIterator]();
    const nextPromise = iterator.next();

    // Trigger error on the connection
    const connectionError = new Error('WebSocket encountered a major error');
    (conn as any).handleError(connectionError);

    await expect(nextPromise).rejects.toThrow('WebSocket encountered a major error');
    await conn.close();
  });
});
