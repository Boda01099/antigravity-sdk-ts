// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { McpBridge } from './bridge.js';
import http from 'http';
import { EventEmitter } from 'events';
import { Readable, Writable } from 'stream';

// Mock child process for stdio testing
class MockChildProcess extends EventEmitter {
  stdout = new Readable({
    read() {},
  });
  stdin: Writable;
  stderr = new Readable({
    read() {},
  });

  constructor() {
    super();
    const self = this;
    this.stdin = new Writable({
      write(chunk, encoding, callback) {
        self.emit('write', chunk.toString());
        callback();
      },
    });
  }

  kill = vi.fn().mockImplementation(() => {
    this.emit('exit', 0, null);
  });
}

const mockSpawn = vi.fn();
vi.mock('child_process', () => ({
  spawn: (cmd: string, args: string[], options: any) => mockSpawn(cmd, args, options),
}));

describe('McpBridge Unit Tests', () => {
  let bridge: McpBridge;

  beforeEach(() => {
    bridge = new McpBridge();
  });

  afterEach(async () => {
    await bridge.stop();
    vi.restoreAllMocks();
  });

  describe('connectStdio', () => {
    it('should successfully connect over stdio and fetch tools', async () => {
      const mockChild = new MockChildProcess();
      mockSpawn.mockReturnValue(mockChild);

      // Set up standard mock MCP handshake behavior
      mockChild.on('write', (dataStr) => {
        const lines = dataStr.split('\n');
        for (const line of lines) {
          if (!line.trim()) continue;
          const request = JSON.parse(line);
          if (request.method === 'initialize') {
            mockChild.stdout.push(
              JSON.stringify({
                jsonrpc: '2.0',
                id: request.id,
                result: {
                  protocolVersion: '2024-11-05',
                  capabilities: {},
                  serverInfo: { name: 'mock-server', version: '1.0.0' },
                },
              }) + '\n',
            );
          } else if (request.method === 'tools/list') {
            mockChild.stdout.push(
              JSON.stringify({
                jsonrpc: '2.0',
                id: request.id,
                result: {
                  tools: [
                    {
                      name: 'get_weather',
                      description: 'Get weather details',
                      inputSchema: {
                        type: 'object',
                        properties: { location: { type: 'string' } },
                      },
                    },
                  ],
                },
              }) + '\n',
            );
          }
        }
      });

      // Spawn event triggers start of handshake
      setTimeout(() => {
        mockChild.emit('spawn');
      }, 10);

      await bridge.connect({
        type: 'stdio',
        command: 'mock-node',
        args: ['server.js'],
      });

      expect(mockSpawn).toHaveBeenCalledWith('mock-node', ['server.js'], { shell: false });
      expect(bridge.tools).toHaveLength(1);
      expect(bridge.tools[0].name).toBe('get_weather');
      expect(bridge.tools[0].doc).toBe('Get weather details');

      // Test invoking the tool
      mockChild.on('write', (dataStr) => {
        const lines = dataStr.split('\n');
        for (const line of lines) {
          if (!line.trim()) continue;
          const request = JSON.parse(line);
          if (request.method === 'tools/call') {
            expect(request.params.name).toBe('get_weather');
            expect(request.params.arguments).toEqual({ location: 'San Francisco' });
            mockChild.stdout.push(
              JSON.stringify({
                jsonrpc: '2.0',
                id: request.id,
                result: {
                  content: [{ type: 'text', text: 'Sunny, 68F' }],
                },
              }) + '\n',
            );
          }
        }
      });

      const toolResult = await bridge.tools[0].call({ location: 'San Francisco' });
      expect(toolResult).toEqual({
        content: [{ type: 'text', text: 'Sunny, 68F' }],
      });
    });
  });

  describe('connectSse & connectStreamableHttp', () => {
    it('should connect via SSE/HTTP and fetch tools', async () => {
      const mockRes = new EventEmitter() as any;
      mockRes.statusCode = 200;

      const getSpy = vi
        .spyOn(http, 'get')
        .mockImplementation((url: any, options: any, callback: any) => {
          if (callback) callback(mockRes);
          return {
            on: vi.fn(),
            destroy: vi.fn(),
          } as any;
        });

      // Intercept and respond to handshake calls
      vi.spyOn(http, 'request').mockImplementation((url: any, options: any, callback: any) => {
        const mockReq = new EventEmitter() as any;
        mockReq.write = vi.fn().mockImplementation((payloadStr) => {
          const payload = JSON.parse(payloadStr);
          setTimeout(() => {
            if (payload.method === 'initialize') {
              mockRes.emit(
                'data',
                `event: message\ndata: {"jsonrpc":"2.0","id":${payload.id},"result":{"protocolVersion":"2024-11-05","capabilities":{},"serverInfo":{"name":"mock-sse"}}}\n\n`,
              );
            } else if (payload.method === 'tools/list') {
              mockRes.emit(
                'data',
                `event: message\ndata: {"jsonrpc":"2.0","id":${payload.id},"result":{"tools":[{"name":"get_location","description":"Locate","inputSchema":{}}]}}\n\n`,
              );
            }
          }, 5);
        });
        mockReq.end = vi.fn();
        return mockReq;
      });

      // Start connection
      const connectPromise = bridge.connect({
        type: 'sse',
        url: 'http://localhost:8080/sse',
      });

      // Send endpoint URL
      setTimeout(() => {
        mockRes.emit('data', 'event: endpoint\ndata: http://localhost:8080/messages\n\n');
      }, 10);

      await connectPromise;

      expect(getSpy).toHaveBeenCalled();
      expect(bridge.tools).toHaveLength(1);
      expect(bridge.tools[0].name).toBe('get_location');
    });
  });
});
