// Copyright 2026 Boda
//
// Licensed under the MIT License.
import * as fs from 'fs';
import * as path from 'path';
import { Connection } from '../connections/connection.js';
import { FileChange, FileChangeKind } from '../types.js';
export class TriggerContext {
    _connection;
    _cancelled = false;
    _cancelListeners = [];
    _resolveCancel;
    _cancelPromise;
    constructor(connection) {
        this._connection = connection;
        this._cancelPromise = new Promise((resolve) => {
            this._resolveCancel = resolve;
        });
    }
    get isCancelled() {
        return this._cancelled;
    }
    async send(content) {
        await this._connection.sendTriggerNotification(content);
    }
    cancel() {
        if (this._cancelled)
            return;
        this._cancelled = true;
        this._resolveCancel();
        for (const listener of this._cancelListeners) {
            try {
                listener();
            }
            catch (e) {
                console.error('Error in trigger cancel listener:', e);
            }
        }
    }
    onCancel(listener) {
        if (this._cancelled) {
            listener();
        }
        else {
            this._cancelListeners.push(listener);
        }
    }
    async waitCancel() {
        await this._cancelPromise;
    }
    async sleep(ms) {
        if (this._cancelled)
            return;
        let timeoutId;
        const sleepPromise = new Promise((resolve) => {
            timeoutId = setTimeout(resolve, ms);
        });
        const cancelListener = () => {
            clearTimeout(timeoutId);
        };
        this.onCancel(cancelListener);
        await Promise.race([sleepPromise, this._cancelPromise]);
    }
}
export function every(intervalSeconds, callback) {
    if (intervalSeconds <= 0) {
        throw new Error(`intervalSeconds must be positive, got ${intervalSeconds}`);
    }
    const triggerFn = async (ctx) => {
        while (!ctx.isCancelled) {
            await ctx.sleep(intervalSeconds * 1000);
            if (ctx.isCancelled)
                break;
            await callback(ctx);
        }
    };
    Object.defineProperty(triggerFn, 'name', { value: `every_${intervalSeconds}s`, writable: false });
    return triggerFn;
}
export function onFileChange(watchPath, callback) {
    const triggerFn = async (ctx) => {
        let watcher = null;
        try {
            const listener = async (eventType, filename) => {
                if (ctx.isCancelled) {
                    watcher?.close();
                    return;
                }
                if (!filename)
                    return;
                const fullPath = path.resolve(watchPath, filename);
                let kind = FileChangeKind.MODIFIED;
                try {
                    const exists = fs.existsSync(fullPath);
                    if (!exists) {
                        kind = FileChangeKind.DELETED;
                    }
                    else if (eventType === 'rename') {
                        kind = FileChangeKind.ADDED;
                    }
                }
                catch (e) { }
                const change = new FileChange(kind, fullPath);
                await callback(ctx, [change]);
            };
            try {
                watcher = fs.watch(watchPath, { recursive: true }, listener);
            }
            catch (err) {
                if (err.code === 'ERR_FEATURE_UNAVAILABLE_ON_PLATFORM' ||
                    err.message?.includes('recursive')) {
                    watcher = fs.watch(watchPath, listener);
                }
                else {
                    throw err;
                }
            }
            ctx.onCancel(() => {
                watcher?.close();
            });
            await ctx.waitCancel();
        }
        catch (err) {
            if (watcher) {
                watcher.close();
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
    _triggers;
    _connection;
    _contexts = [];
    _promises = [];
    _started = false;
    constructor(triggers, connection) {
        this._triggers = [...triggers];
        this._connection = connection;
    }
    get isRunning() {
        return this._started && this._contexts.some((ctx) => !ctx.isCancelled);
    }
    async start() {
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
                }
                catch (err) {
                    console.error(`Trigger '${trigger.name || 'unknown'}' failed with unhandled exception:`, err);
                }
            };
            this._promises.push(runTrigger());
        }
    }
    async stop() {
        if (!this._started)
            return;
        for (const ctx of this._contexts) {
            ctx.cancel();
        }
        await Promise.all(this._promises);
        this._contexts = [];
        this._promises = [];
        this._started = false;
    }
    async __aenter__() {
        await this.start();
        return this;
    }
    async __aexit__() {
        await this.stop();
    }
    async [Symbol.asyncDispose]() {
        await this.stop();
    }
}
