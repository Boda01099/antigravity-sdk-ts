import { Connection } from '../connections/connection.js';
import { FileChange } from '../types.js';
export declare class TriggerContext {
    private _connection;
    private _cancelled;
    private _cancelListeners;
    private _resolveCancel;
    private _cancelPromise;
    constructor(connection: Connection);
    get isCancelled(): boolean;
    send(content: string): Promise<void>;
    cancel(): void;
    onCancel(listener: () => void): void;
    waitCancel(): Promise<void>;
    sleep(ms: number): Promise<void>;
}
export type Trigger = ((ctx: TriggerContext) => Promise<void>) & {
    name?: string;
};
export declare function every(intervalSeconds: number, callback: (ctx: TriggerContext) => Promise<void>): Trigger;
export declare function onFileChange(watchPath: string, callback: (ctx: TriggerContext, changes: FileChange[]) => Promise<void>): Trigger;
export declare class TriggerRunner {
    private _triggers;
    private _connection;
    private _contexts;
    private _promises;
    private _started;
    constructor(triggers: Trigger[], connection: Connection);
    get isRunning(): boolean;
    start(): Promise<void>;
    stop(): Promise<void>;
    __aenter__(): Promise<TriggerRunner>;
    __aexit__(): Promise<void>;
    [Symbol.asyncDispose](): Promise<void>;
}
