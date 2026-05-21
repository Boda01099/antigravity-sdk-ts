import { CapabilitiesConfig, Step, ToolResult } from '../types.js';
import type { Content, McpServerConfig, SystemInstructions } from '../types.js';
export declare abstract class AgentConfig {
    systemInstructions?: string | SystemInstructions;
    capabilities: CapabilitiesConfig;
    tools: any[];
    policies: any[];
    hooks: any[];
    triggers: any[];
    mcpServers: McpServerConfig[];
    workspaces: string[];
    conversationId?: string;
    saveDir?: string;
    appDataDir?: string;
    responseSchema?: any;
    skillsPaths: string[];
    constructor(init?: Partial<AgentConfig>);
    abstract createStrategy(toolRunner: any, hookRunner: any): ConnectionStrategy;
}
export declare abstract class Connection {
    abstract get isIdle(): boolean;
    abstract get conversationId(): string;
    abstract start(): Promise<void>;
    abstract close(): Promise<void>;
    abstract send(prompt: Content | null, ...args: any[]): Promise<void>;
    abstract registerMessageHandler(handler: (message: any) => void): (() => void) | void;
    abstract receiveSteps(): AsyncIterable<Step>;
    disconnect(): Promise<void>;
    cancel(): Promise<void>;
    delete(): Promise<void>;
    signalIdle(): Promise<void>;
    waitForIdle(): Promise<void>;
    waitForWakeup(timeout?: number): Promise<boolean>;
    sendToolResults(results: ToolResult[]): Promise<void>;
    abstract sendTriggerNotification(content: string): Promise<void>;
}
export declare abstract class ConnectionStrategy {
    abstract connect(): Connection;
    abstract __aenter__(): Promise<void>;
    abstract __aexit__(excType?: any, excVal?: any, excTb?: any): Promise<void>;
}
