import { Connection, AgentConfig, ConnectionStrategy } from '../connection.js';
import { Step, ToolResult } from '../../types.js';
import type { Content } from '../../types.js';
export interface LocalConnectionOptions {
    wsUrl: string;
    apiKey?: string;
    maxRetries?: number;
    retryDelayMs?: number;
    keepAliveIntervalMs?: number;
    conversationId?: string;
}
export declare class LocalConnection extends Connection {
    private wsUrl;
    private apiKey?;
    private maxRetries;
    private retryDelayMs;
    private keepAliveIntervalMs;
    private _conversationId;
    private ws;
    private keepAliveTimer;
    private messageHandlers;
    private startPromise;
    private pendingRequests;
    private nextRequestId;
    private stepQueue;
    private stepResolvers;
    private isDone;
    private error;
    private _isIdle;
    constructor(options: LocalConnectionOptions);
    get isIdle(): boolean;
    get conversationId(): string;
    start(): Promise<void>;
    private connectWs;
    private handleIncomingMessage;
    private handleClose;
    private handleError;
    private startKeepAlive;
    private stopKeepAlive;
    close(): Promise<void>;
    disconnect(): Promise<void>;
    send(prompt: Content | null, ...args: any[]): Promise<void>;
    sendRequest(method: string, params: any): Promise<any>;
    registerMessageHandler(handler: (message: any) => void): () => void;
    private pushStep;
    private triggerDone;
    receiveSteps(): AsyncIterable<Step>;
    sendTriggerNotification(content: string): Promise<void>;
    sendToolResults(results: ToolResult[]): Promise<void>;
}
export declare class LocalAgentConfig extends AgentConfig {
    wsUrl: string;
    apiKey?: string;
    maxRetries?: number;
    retryDelayMs?: number;
    keepAliveIntervalMs?: number;
    constructor(init?: Partial<LocalAgentConfig>);
    createStrategy(toolRunner: any, hookRunner: any): ConnectionStrategy;
}
export declare class LocalConnectionStrategy extends ConnectionStrategy {
    private config;
    private toolRunner;
    private hookRunner;
    private connection;
    constructor(config: LocalAgentConfig, toolRunner: any, hookRunner: any);
    connect(): Connection;
    __aenter__(): Promise<void>;
    __aexit__(excType?: any, excVal?: any, excTb?: any): Promise<void>;
}
