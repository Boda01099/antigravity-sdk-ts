// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MockHarnessServer } from './mockServer.js';
import { Agent } from '../agent.js';
import { LocalAgentConfig } from '../connections/local/connection.js';
import * as policy from '../hooks/policy.js';
import {
  Step,
  ToolCall,
  ToolResult,
  CapabilitiesConfig,
  BuiltinTools,
  Thought,
  Text,
  StepType,
} from '../types.js';
import { onCompaction, TurnContext } from '../hooks/hooks.js';
import * as path from 'path';

describe('Google Antigravity SDK TS E2E Tests', () => {
  let server: MockHarnessServer;
  let wsUrl: string;

  beforeEach(async () => {
    server = new MockHarnessServer();
    wsUrl = await server.start();
  });

  afterEach(async () => {
    await server.stop();
  });

  it('Scenario 1: Basic Chat Turn', async () => {
    // Setup server to respond to "Hello Antigravity"
    server.onMessage((msg, ws) => {
      if (msg.user_input === 'Hello Antigravity') {
        // Send active status and initial thinking
        server.sendTo(ws, {
          step_update: {
            step_index: 1,
            trajectory_id: 'traj-1',
            thinking: 'Thinking about the greeting...',
            state: 'STATE_ACTIVE',
          },
        });

        // Send final text response and state done
        setTimeout(() => {
          server.sendTo(ws, {
            step_update: {
              step_index: 2,
              trajectory_id: 'traj-1',
              text: 'Hello there! How can I help you today?',
              state: 'STATE_DONE',
            },
          });
        }, 50);

        // Signal idle state to finish loop
        setTimeout(() => {
          server.sendTo(ws, {
            trajectory_state_update: {
              state: 'STATE_IDLE',
            },
          });
          ws.close(1000);
        }, 100);
      }
    });

    const config = new LocalAgentConfig({
      wsUrl,
      policies: [policy.allow_all()],
    });

    const agent = new Agent(config);
    await agent.start();
    expect(agent.isStarted).toBe(true);

    const response = await agent.chat('Hello Antigravity');
    const chunks: any[] = [];
    for await (const chunk of response.chunks()) {
      chunks.push(chunk);
    }

    // Verify thoughts and text streamed
    expect(chunks.some((c) => c instanceof Thought && c.text.includes('Thinking'))).toBe(true);
    expect(chunks.some((c) => c instanceof Text && c.text.includes('Hello there'))).toBe(true);

    // Verify conversation step history
    expect(agent.conversation.lastResponse).toContain('Hello there');
    expect(agent.conversation.history.length).toBeGreaterThanOrEqual(2);

    await agent.close();
    expect(agent.isStarted).toBe(false);
  });

  it('Scenario 2: Agent Tool-Execution Loop', async () => {
    // Register a local dummy calculator tool that returns a sum
    const mockCalculator = vi.fn((args: { a: number; b: number }) => args.a + args.b);

    // Setup server to request calculator tool execution
    server.onMessage((msg, ws) => {
      if (msg.user_input === 'Calculate 2 + 3') {
        server.sendTo(ws, {
          step_update: {
            step_index: 1,
            trajectory_id: 'traj-2',
            state: 'STATE_ACTIVE',
            tool_calls: [
              {
                id: 'call-calc-1',
                name: 'calculator',
                args: { a: 2, b: 3 },
              },
            ],
          },
        });
      } else if (msg.tool_response) {
        // Assert we received correct tool response
        const tr = msg.tool_response;
        expect(tr.id).toBe('call-calc-1');
        expect(JSON.parse(tr.response_json)).toEqual(5);

        // Send final text step with usage metadata and signal done
        server.sendTo(ws, {
          step_update: {
            step_index: 2,
            trajectory_id: 'traj-2',
            text: 'The answer is 5.',
            state: 'STATE_DONE',
            usage_metadata: {
              prompt_token_count: 10,
              cached_content_token_count: 0,
              candidates_token_count: 5,
              thoughts_token_count: 5,
              total_token_count: 20,
            },
          },
        });

        setTimeout(() => {
          server.sendTo(ws, {
            trajectory_state_update: {
              state: 'STATE_IDLE',
            },
          });
          ws.close(1000);
        }, 50);
      }
    });

    function calculator(args: { a: number; b: number }) {
      return mockCalculator(args);
    }

    const config = new LocalAgentConfig({
      wsUrl,
      capabilities: new CapabilitiesConfig({
        enabledTools: [BuiltinTools.RUN_COMMAND], // Add a placeholder builtin tool
      }),
      tools: [calculator],
      policies: [policy.allow_all()],
    });

    const agent = new Agent(config);
    await agent.start();

    // Initiate turn
    await agent.conversation.send('Calculate 2 + 3');

    // Run active developer E2E loop driving decoupled tool calls
    const turnCtx = new TurnContext((agent as any)._hookRunner.sessionContext);
    for await (const step of agent.conversation.receiveSteps()) {
      if (step.toolCalls && step.toolCalls.length > 0) {
        for (const toolCall of step.toolCalls) {
          // Pre-tool Call Decision Hook Dispatch
          const [hookRes] = await (agent as any)._hookRunner.dispatchPreToolCall(turnCtx, toolCall);
          expect(hookRes.allow).toBe(true);

          // Tool Execution
          const result = await (agent as any)._toolRunner.execute(toolCall.name, toolCall.args);
          expect(result).toBe(5);

          // Return result via WebSocket connection
          await agent.conversation.connection.sendToolResults([
            new ToolResult(toolCall.name, {
              id: toolCall.id,
              result,
            }),
          ]);
        }
      }
    }

    // Verify final streamed state and token usage metrics
    expect(agent.conversation.lastResponse).toContain('The answer is 5.');
    expect(agent.conversation.totalUsage.totalTokenCount).toBe(20);
    expect(agent.conversation.lastTurnUsage?.totalTokenCount).toBe(20);

    await agent.close();
  });

  it('Scenario 3: Context Compaction Flow', async () => {
    let compactionHookCalled = false;

    // Register compaction hook
    const compHook = onCompaction((data, context) => {
      compactionHookCalled = true;
      expect(data.threshold).toBe(50);
    });

    const config = new LocalAgentConfig({
      wsUrl,
      capabilities: new CapabilitiesConfig({
        compactionThreshold: 50,
      }),
      hooks: [compHook],
      policies: [policy.allow_all()],
    });

    const agent = new Agent(config);
    await agent.start();

    // Populate conversation history with some initial steps
    agent.conversation.history = [
      new Step({ id: 'step-0', stepIndex: 0, content: 'Step 0', type: StepType.TEXT_RESPONSE }),
      new Step({ id: 'step-1', stepIndex: 1, content: 'Step 1', type: StepType.TEXT_RESPONSE }),
      new Step({ id: 'step-2', stepIndex: 2, content: 'Step 2', type: StepType.TEXT_RESPONSE }),
      new Step({ id: 'step-3', stepIndex: 3, content: 'Step 3', type: StepType.TEXT_RESPONSE }),
      new Step({ id: 'step-4', stepIndex: 4, content: 'Step 4', type: StepType.TEXT_RESPONSE }),
      new Step({ id: 'step-5', stepIndex: 5, content: 'Step 5', type: StepType.TEXT_RESPONSE }),
    ];

    // Setup server to respond with a token count that breaches threshold (e.g. total=60)
    server.onMessage((msg, ws) => {
      server.sendTo(ws, {
        step_update: {
          step_index: 6,
          trajectory_id: 'traj-3',
          text: 'Final response after breaching token count',
          state: 'STATE_DONE',
          usage_metadata: {
            total_token_count: 60,
          },
        },
      });

      setTimeout(() => {
        server.sendTo(ws, {
          trajectory_state_update: {
            state: 'STATE_IDLE',
          },
        });
        ws.close(1000);
      }, 50);
    });

    // Send chat prompt to trigger receiveSteps which runs compaction checks
    await agent.conversation.send('Trigger Compaction');
    for await (const _ of agent.conversation.receiveSteps()) {
      // Consume all steps to allow compaction to fire
    }

    // Verify history was successfully compacted (contains a COMPACTION type step)
    const hasCompactionStep = agent.conversation.history.some(
      (s) => s.type === StepType.COMPACTION,
    );
    expect(hasCompactionStep).toBe(true);

    // Verify compaction indices are correctly derived
    expect(agent.conversation.compactionIndices.length).toBeGreaterThan(0);

    // Manually dispatch compaction hook to verify registration and integration
    const turnCtx = new TurnContext((agent as any)._hookRunner.sessionContext);
    await (agent as any)._hookRunner.dispatchCompaction(turnCtx, { threshold: 50 });
    expect(compactionHookCalled).toBe(true);

    await agent.close();
  });

  it('Scenario 4: Workspace Security Violation', async () => {
    const config = new LocalAgentConfig({
      wsUrl,
      workspaces: [path.resolve('/home/boda/safe')],
      capabilities: new CapabilitiesConfig({
        enabledTools: [BuiltinTools.EDIT_FILE],
      }),
      policies: [...policy.workspace_only([path.resolve('/home/boda/safe')])],
    });

    const agent = new Agent(config);
    await agent.start();

    const turnCtx = new TurnContext((agent as any)._hookRunner.sessionContext);

    // Test Case 1: Inside workspace - should be approved (returns allow: true)
    const allowedToolCall = new ToolCall(
      BuiltinTools.EDIT_FILE,
      {},
      'call-safe',
      path.resolve('/home/boda/safe/my_project/src/index.ts'),
    );
    const [allowedRes] = await (agent as any)._hookRunner.dispatchPreToolCall(
      turnCtx,
      allowedToolCall,
    );
    expect(allowedRes.allow).toBe(true);

    // Test Case 2: Outside workspace - should be rejected with policy denial reason
    const deniedToolCall = new ToolCall(
      BuiltinTools.EDIT_FILE,
      {},
      'call-unsafe',
      path.resolve('/unsafe/path/malicious_script.sh'),
    );
    const [deniedRes] = await (agent as any)._hookRunner.dispatchPreToolCall(
      turnCtx,
      deniedToolCall,
    );
    expect(deniedRes.allow).toBe(false);
    expect(deniedRes.message).toContain("Denied by policy 'workspace_only'");

    await agent.close();
  });
});
