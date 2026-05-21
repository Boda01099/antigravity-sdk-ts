// Copyright 2026 Boda
//
// Licensed under the MIT License.

import * as fs from 'fs';
import * as path from 'path';
import { Connection } from '../connections/connection.js';
import { FileChange, FileChangeKind } from '../types.js';

export class TriggerContext {
  private _connection: Connection;
  private _cancelled = false;
  private _cancelListeners: (() => void)[] = [];
  private _resolveCancel!: () => void;
  private _cancelPromise: Promise<void>;

  constructor(connection: Connection) {
    this._connection = connection;
    this._cancelPromise = new Promise((resolve) => {
      this._resolveCancel = resolve;
    });
  }

  get isCancelled(): boolean {
    return this._cancelled;
  }

  async send(content: string): Promise<void> {
    await this._connection.sendTriggerNotification(content);
  }

  cancel(): void {
    if (this._cancelled) return;
    this._cancelled = true;
    this._resolveCancel();
    for (const listener of this._cancelListeners) {
      try {
        listener();
      } catch (e) {
        console.error('Error in trigger cancel listener:', e);
      }
    }
  }

  onCancel(listener: () => void): void {
    if (this._cancelled) {
      listener();
    } else {
      this._cancelListeners.push(listener);
    }
  }

  async waitCancel(): Promise<void> {
    await this._cancelPromise;
  }

  async sleep(ms: number): Promise<void> {
    if (this._cancelled) return;
    let timeoutId: NodeJS.Timeout;
    const sleepPromise = new Promise<void>((resolve) => {
      timeoutId = setTimeout(resolve, ms);
    });

    const cancelListener = () => {
      clearTimeout(timeoutId);
    };
    this.onCancel(cancelListener);

    await Promise.race([sleepPromise, this._cancelPromise]);
  }
}

export type Trigger = ((ctx: TriggerContext) => Promise<void>) & { name?: string };

export function every(
  intervalSeconds: number,
  callback: (ctx: TriggerContext) => Promise<void>,
): Trigger {
  if (intervalSeconds <= 0) {
    throw new Error(`intervalSeconds must be positive, got ${intervalSeconds}`);
  }

  const triggerFn = async (ctx: TriggerContext) => {
    while (!ctx.isCancelled) {
      await ctx.sleep(intervalSeconds * 1000);
      if (ctx.isCancelled) break;
      await callback(ctx);
    }
  };

  Object.defineProperty(triggerFn, 'name', { value: `every_${intervalSeconds}s`, writable: false });
  return triggerFn;
}

export function onFileChange(
  watchPath: string,
  callback: (ctx: TriggerContext, changes: FileChange[]) => Promise<void>,
): Trigger {
  const triggerFn = async (ctx: TriggerContext) => {
    let watcher: fs.FSWatcher | null = null;
    try {
      const listener = async (eventType: string, filename: string | null) => {
        if (ctx.isCancelled) {
          watcher?.close();
          return;
        }
        if (!filename) return;
        const fullPath = path.resolve(watchPath, filename);
        let kind = FileChangeKind.MODIFIED;

        try {
          const exists = fs.existsSync(fullPath);
          if (!exists) {
            kind = FileChangeKind.DELETED;
          } else if (eventType === 'rename') {
            kind = FileChangeKind.ADDED;
          }
        } catch (e) {}

        const change = new FileChange(kind, fullPath);
        await callback(ctx, [change]);
      };

      try {
        watcher = fs.watch(watchPath, { recursive: true }, listener);
      } catch (err: any) {
        if (
          err.code === 'ERR_FEATURE_UNAVAILABLE_ON_PLATFORM' ||
          err.message?.includes('recursive')
        ) {
          watcher = fs.watch(watchPath, listener);
        } else {
          throw err;
        }
      }

      ctx.onCancel(() => {
        watcher?.close();
      });

      await ctx.waitCancel();
    } catch (err) {
      if (watcher) {
        (watcher as any).close();
      }
      throw err;
    }
  };

  Object.defineProperty(triggerFn, 'name', {
    value: `on_file_change_${path.basename(watchPath)}`,
    writable: false,
  });
  return triggerFn;
}

export class TriggerRunner {
  private _triggers: Trigger[];
  private _connection: Connection;
  private _contexts: TriggerContext[] = [];
  private _promises: Promise<void>[] = [];
  private _started = false;

  constructor(triggers: Trigger[], connection: Connection) {
    this._triggers = [...triggers];
    this._connection = connection;
  }

  get isRunning(): boolean {
    return this._started && this._contexts.some((ctx) => !ctx.isCancelled);
  }

  async start(): Promise<void> {
    if (this._started) {
      throw new Error('TriggerRunner is already started.');
    }
    this._started = true;
    this._contexts = [];
    this._promises = [];

    for (const trigger of this._triggers) {
      const ctx = new TriggerContext(this._connection);
      this._contexts.push(ctx);

      const runTrigger = async () => {
        try {
          await trigger(ctx);
        } catch (err: any) {
          console.error(
            `Trigger '${trigger.name || 'unknown'}' failed with unhandled exception:`,
            err,
          );
        }
      };

      this._promises.push(runTrigger());
    }
  }

  async stop(): Promise<void> {
    if (!this._started) return;

    for (const ctx of this._contexts) {
      ctx.cancel();
    }

    await Promise.all(this._promises);
    this._contexts = [];
    this._promises = [];
    this._started = false;
  }

  async __aenter__(): Promise<TriggerRunner> {
    await this.start();
    return this;
  }

  async __aexit__(): Promise<void> {
    await this.stop();
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.stop();
  }
}
