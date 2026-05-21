import { Connection } from '../connections/connection.js';
/**
 * Conversation-aware context injected into tools that request it.
 *
 * One ToolContext is created per session and shared across all tools.
 * Per-conversation state persists for the lifetime of the ToolContext instance.
 */
export declare class ToolContext {
    private _connection;
    private _state;
    constructor(conn: Connection);
    /**
     * Returns the conversation identifier.
     */
    get conversationId(): string;
    /**
     * Returns true if the connection is idle.
     */
    get isIdle(): boolean;
    /**
     * Sends a message into the agent conversation.
     * This injects a trigger-style notification, allowing a tool to asynchronously
     * push follow-up messages.
     */
    send(message: string): Promise<void>;
    /**
     * Retrieves a value from the per-conversation state store.
     */
    getState<T = any>(key: string, defaultValue?: T): T | undefined;
    /**
     * Stores a value in the per-conversation state store.
     */
    setState(key: string, value: any): void;
}
