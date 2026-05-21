// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { describe, it, expect, vi } from 'vitest';
import { Conversation } from './conversation.js';
import { compactHistory } from './compactor.js';
import { Connection } from '../connections/connection.js';
import {
  Step,
  StepType,
  StepSource,
  StepTarget,
  StepStatus,
  UsageMetadata,
  CapabilitiesConfig,
  Text,
  Thought,
} from '../types.js';

// Setup Mock Connection class
class MockConnection extends Connection {
  private _isIdle = true;
  private _conversationId = 'test-session-123';
  private stepQueue: Step[] = [];

  get isIdle(): boolean {
    return this._isIdle;
  }
  get conversationId(): string {
    return this._conversationId;
  }

  async start(): Promise<void> {}
  async close(): Promise<void> {}

  sendMockSteps(steps: Step[]) {
    this.stepQueue.push(...steps);
  }

  async send(prompt: any): Promise<void> {
    this._isIdle = false;
  }

  registerMessageHandler() {}

  async sendTriggerNotification() {}

  async *receiveSteps(): AsyncGenerator<Step, void, unknown> {
    try {
      while (this.stepQueue.length > 0) {
        yield this.stepQueue.shift()!;
      }
    } finally {
      this._isIdle = true;
    }
  }
}

describe('Conversation & Context Compactor', () => {
  it('should initialize with correct default state', () => {
    const conn = new MockConnection();
    const conv = new Conversation(conn);

    expect(conv.conversationId).toBe('test-session-123');
    expect(conv.history).toEqual([]);
    expect(conv.isBusy).toBe(false);
    expect(conv.totalUsage.totalTokenCount).toBe(0);
  });

  it('should block/queue secondary send calls while busy', async () => {
    const conn = new MockConnection();
    const conv = new Conversation(conn);

    // Call first send
    await conv.send('Hello');
    expect(conv.isBusy).toBe(true);

    // Stream steps to finish the first turn
    conn.sendMockSteps([new Step({ id: 's1', stepIndex: 0, status: StepStatus.DONE })]);

    // Exhaust the step stream for Turn 1
    const steps: Step[] = [];
    for await (const s of conv.receiveSteps()) {
      steps.push(s);
    }

    expect(steps.length).toBe(1);
    expect(conv.isBusy).toBe(false);

    // Call second send, which should be allowed to run immediately
    await conv.send('World');
    expect(conv.isBusy).toBe(true);
  });

  it('should accumulate tokens and log step history', async () => {
    const conn = new MockConnection();
    const conv = new Conversation(conn);

    const step1 = new Step({
      id: 'step-1',
      stepIndex: 0,
      content: 'Hello context!',
      usageMetadata: new UsageMetadata({ promptTokenCount: 10, totalTokenCount: 15 }),
    });

    conn.sendMockSteps([step1]);
    await conv.send('Hi');

    const steps: Step[] = [];
    for await (const s of conv.receiveSteps()) {
      steps.push(s);
    }

    expect(conv.history.length).toBe(1);
    expect(conv.totalUsage.totalTokenCount).toBe(15);
    expect(conv.lastTurnUsage?.totalTokenCount).toBe(15);
  });

  it('should calculate stream deltas inside receiveChunks', async () => {
    const conn = new MockConnection();
    const conv = new Conversation(conn);

    // Send incremental step updates simulating real-time streaming
    conn.sendMockSteps([
      new Step({
        id: 's1',
        stepIndex: 0,
        thinking: 'Thin',
        content: 'He',
        source: StepSource.MODEL,
        target: StepTarget.USER,
      }),
      new Step({
        id: 's1',
        stepIndex: 0,
        thinking: 'Thinking',
        content: 'Hello',
        source: StepSource.MODEL,
        target: StepTarget.USER,
      }),
    ]);

    await conv.send('Hi');

    const chunks = [];
    for await (const chunk of conv.receiveChunks()) {
      chunks.push(chunk);
    }

    // Chunk 1: Thought delta "Thin"
    // Chunk 2: Text delta "He"
    // Chunk 3: Thought delta "king" (Thinking - Thin)
    // Chunk 4: Text delta "llo" (Hello - He)
    expect(chunks.length).toBe(4);
    expect(chunks[0]).toBeInstanceOf(Thought);
    expect((chunks[0] as Thought).text).toBe('Thin');
    expect(chunks[1]).toBeInstanceOf(Text);
    expect((chunks[1] as Text).text).toBe('He');
    expect(chunks[2]).toBeInstanceOf(Thought);
    expect((chunks[2] as Thought).text).toBe('king');
    expect(chunks[3]).toBeInstanceOf(Text);
    expect((chunks[3] as Text).text).toBe('llo');
  });

  it('should trigger context auto-compaction when token limit is breached', async () => {
    const conn = new MockConnection();
    const caps = new CapabilitiesConfig({ compactionThreshold: 100 });
    const conv = new Conversation(conn, caps);

    // Populate history with 8 steps
    const initialSteps = Array.from({ length: 8 }, (_, i) => {
      return new Step({
        id: `s-${i}`,
        stepIndex: i,
        content: `Step index content ${i}`,
        usageMetadata: new UsageMetadata({ promptTokenCount: 5, totalTokenCount: 15 }),
      });
    });

    conn.sendMockSteps(initialSteps);
    await conv.send('Hi');

    for await (const _ of conv.receiveSteps()) {
    }

    // Total tokens = 8 * 15 = 120 > 100 (compactionThreshold).
    // Compaction should run!
    // Compacted history should keep first 1 step and last 4 steps, replacing 3 middle steps with a single compaction step.
    // Length: 1 + 1 (compaction) + 4 = 6 steps.
    expect(conv.history.length).toBe(6);
    expect(conv.history[1].type).toBe(StepType.COMPACTION);
  });

  it('should extract structured output correctly', () => {
    const conn = new MockConnection();
    const conv = new Conversation(conn);

    // Test case 1: Raw JSON inside step content
    conv.history = [new Step({ id: 's1', content: '{"answer": "A", "confidence": 0.9}' })];
    expect(conv.getLastStructuredOutput()).toEqual({ answer: 'A', confidence: 0.9 });

    // Test case 2: Markdown code blocks ```json ... ```
    conv.history = [
      new Step({
        id: 's2',
        content: 'Some dialogue explaining things.\n```json\n{"val": 42}\n```\nConcluding text.',
      }),
    ];
    expect(conv.getLastStructuredOutput()).toEqual({ val: 42 });
  });

  it('should clear history while keeping token tracking statistics intact', () => {
    const conn = new MockConnection();
    const conv = new Conversation(conn);

    conv.history = [new Step({ id: 's1', content: 'Hi' })];
    conv.totalUsage = new UsageMetadata({ totalTokenCount: 50 });

    conv.clearHistory();
    expect(conv.history).toEqual([]);
    expect(conv.totalUsage.totalTokenCount).toBe(50);
  });
});
