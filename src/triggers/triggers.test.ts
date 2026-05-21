// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TriggerRunner, TriggerContext, every, onFileChange } from './triggers.js';
import { Connection } from '../connections/connection.js';
import * as fs from 'fs';
import * as path from 'path';

class MockConnection extends Connection {
  get isIdle(): boolean {
    return true;
  }
  get conversationId(): string {
    return 'mock-conv';
  }
  async start(): Promise<void> {}
  async close(): Promise<void> {}
  async send(): Promise<void> {}
  registerMessageHandler() {}
  receiveSteps(): any {
    return null;
  }
  sendTriggerNotification = vi.fn();
}

describe('Triggers and TriggerRunner Unit Tests', () => {
  let conn: MockConnection;

  beforeEach(() => {
    conn = new MockConnection();
    vi.restoreAllMocks();
  });

  describe('TriggerContext', () => {
    it('should send trigger notifications through connection', async () => {
      const ctx = new TriggerContext(conn);
      await ctx.send('Hello from trigger');
      expect(conn.sendTriggerNotification).toHaveBeenCalledWith('Hello from trigger');
    });

    it('should manage cancellation listeners and cancel cooperatively', async () => {
      const ctx = new TriggerContext(conn);
      let cancelled = false;
      ctx.onCancel(() => {
        cancelled = true;
      });

      expect(ctx.isCancelled).toBe(false);
      ctx.cancel();
      expect(ctx.isCancelled).toBe(true);
      expect(cancelled).toBe(true);
    });

    it('should wake up early from sleep on cancellation', async () => {
      const ctx = new TriggerContext(conn);
      const start = Date.now();

      setTimeout(() => {
        ctx.cancel();
      }, 50);

      await ctx.sleep(5000);
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(1000);
      expect(ctx.isCancelled).toBe(true);
    });
  });

  describe('TriggerRunner Lifecycle', () => {
    it('should start triggers concurrently and run until stopped', async () => {
      let started = false;
      const myTrigger = async (ctx: TriggerContext) => {
        started = true;
        await ctx.waitCancel();
      };

      const runner = new TriggerRunner([myTrigger], conn);
      expect(runner.isRunning).toBe(false);

      await runner.start();
      expect(started).toBe(true);
      expect(runner.isRunning).toBe(true);

      await runner.stop();
      expect(runner.isRunning).toBe(false);
    });

    it('should throw if started twice', async () => {
      const myTrigger = async (ctx: TriggerContext) => {
        await ctx.waitCancel();
      };
      const runner = new TriggerRunner([myTrigger], conn);
      await runner.start();
      await expect(runner.start()).rejects.toThrow(/already started/);
      await runner.stop();
    });

    it('should support restart after stop', async () => {
      let callCount = 0;
      const myTrigger = async (ctx: TriggerContext) => {
        callCount++;
      };

      const runner = new TriggerRunner([myTrigger], conn);
      await runner.start();
      await runner.stop();
      expect(callCount).toBe(1);

      await runner.start();
      await runner.stop();
      expect(callCount).toBe(2);
    });

    it('should swallow and log exceptions in individual triggers without failing others', async () => {
      let goodTriggerRan = false;
      const badTrigger = async (ctx: TriggerContext) => {
        throw new Error('Boom');
      };
      const goodTrigger = async (ctx: TriggerContext) => {
        goodTriggerRan = true;
      };

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const runner = new TriggerRunner([badTrigger, goodTrigger], conn);

      await runner.start();
      // Wait a tiny bit for async trigger execution to complete
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(goodTriggerRan).toBe(true);
      expect(consoleSpy).toHaveBeenCalled();
      await runner.stop();
    });
  });

  describe('Trigger Helpers', () => {
    it('every: should trigger callback on interval', async () => {
      let callbackCount = 0;
      const trigger = every(0.01, async (ctx) => {
        callbackCount++;
      });

      const runner = new TriggerRunner([trigger], conn);
      await runner.start();
      await new Promise((resolve) => setTimeout(resolve, 35));
      await runner.stop();

      expect(callbackCount).toBeGreaterThanOrEqual(2);
    });

    it('onFileChange: should trigger on filesystem change events', async () => {
      const tempDir = path.resolve(__dirname, 'temp_test_dir');
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir);
      }
      const tempFile = path.join(tempDir, 'test_file.txt');
      fs.writeFileSync(tempFile, 'initial');

      let receivedChanges: any[] = [];
      const trigger = onFileChange(tempDir, async (ctx, changes) => {
        receivedChanges.push(...changes);
      });

      const runner = new TriggerRunner([trigger], conn);
      await runner.start();

      // Trigger a change
      await new Promise((resolve) => setTimeout(resolve, 50));
      fs.writeFileSync(tempFile, 'modified');
      await new Promise((resolve) => setTimeout(resolve, 150));

      await runner.stop();

      // Clean up temp directory
      fs.unlinkSync(tempFile);
      fs.rmdirSync(tempDir);

      expect(receivedChanges.length).toBeGreaterThan(0);
      expect(receivedChanges[0].path).toBe(tempFile);
    });
  });
});
