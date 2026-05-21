import type { McpServerConfig } from '../types.js';
import { ToolWithSchema } from '../tools/toolRunner.js';
export declare class McpBridge {
    private _tools;
    private _stdioProcess;
    private _sseRequest;
    private _idCounter;
    private _pendingRequests;
    private _postUrl;
    private _connectionUrl;
    private _headers?;
    private _transportType;
    get tools(): ToolWithSchema[];
    connect(serverCfg: McpServerConfig): Promise<void>;
    connectStdio(command: string, args?: string[]): Promise<void>;
    connectSse(url: string, headers?: Record<string, string>): Promise<void>;
    connectStreamableHttp(url: string, headers?: Record<string, string>, timeout?: number, sseReadTimeout?: number, terminateOnClose?: boolean): Promise<void>;
    stop(): Promise<void>;
    private sendRequest;
    private sendNotification;
    private writeRequest;
    private handleMessage;
    private handleSseBlock;
    private performHandshake;
    private cleanupPendingRequests;
}
