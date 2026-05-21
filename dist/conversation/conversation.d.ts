import { Connection } from '../connections/connection.js';
import { CapabilitiesConfig, Step, UsageMetadata, ChatResponse, StreamChunk, ToolCall, ToolResult } from '../types.js';
import type { Content } from '../types.js';
export declare class Conversation {
    readonly connection: Connection;
    readonly capabilities?: CapabilitiesConfig;
    readonly maxHistorySize: number;
    history: Step[];
    totalUsage: UsageMetadata;
    lastTurnUsage?: UsageMetadata;
    private _isReceivingSteps;
    private _turnStartIndices;
    private _sendMutex;
    constructor(connection: Connection, capabilities?: CapabilitiesConfig, maxHistorySize?: number);
    get isBusy(): boolean;
    get conversationId(): string;
    get turnCount(): number;
    get compactionIndices(): number[];
    get lastResponse(): string;
    /**
     * Sends a user prompt/message to the adapter.
     * If a previous turn is still running, it drains/awaits completion to guarantee synchronization.
     */
    send(prompt: Content | null, options?: any): Promise<void>;
    /**
     * Asynchronously streams individual steps returned from the connection,
     * updating history and token usage metrics.
     */
    receiveSteps(): AsyncGenerator<Step, void, unknown>;
    private enforceMaxHistory;
    /**
     * Converts full step payloads into streamable text/thought delta chunks
     * and tool calls.
     */
    receiveChunks(): AsyncGenerator<StreamChunk | ToolCall | ToolResult, void, unknown>;
    /**
     * Initiates a message turn and returns a high-level ChatResponse stream.
     */
    chat(prompt: Content, options?: any): Promise<ChatResponse>;
    /**
     * Extracts structured output (JSON) from the last active response step.
     */
    getLastStructuredOutput(): any;
    /**
     * Clears historical dialog steps but preserves token statistics.
     */
    clearHistory(): void;
}
export default Conversation;
