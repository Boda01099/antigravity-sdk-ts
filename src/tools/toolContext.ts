// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { Connection } from '../connections/connection.js';

/**
 * Conversation-aware context injected into tools that request it.
 *
 * One ToolContext is created per session and shared across all tools.
 * Per-conversation state persists for the lifetime of the ToolContext instance.
 */
export class ToolContext {
  private _connection: Connection;
  private _state: Record<string, any> = {};

  constructor(conn: Connection) {
    this._connection = conn;
  }

  /**
   * Returns the conversation identifier.
   */
  get conversationId(): string {
    return this._connection.conversationId;
  }

  /**
   * Returns true if the connection is idle.
   */
  get isIdle(): boolean {
    return this._connection.isIdle;
  }

  /**
   * Sends a message into the agent conversation.
   * This injects a trigger-style notification, allowing a tool to asynchronously
   * push follow-up messages.
   */
  async send(message: string): Promise<void> {
    await this._connection.sendTriggerNotification(message);
  }

  /**
   * Retrieves a value from the per-conversation state store.
   */
  getState<T = any>(key: string, defaultValue?: T): T | undefined {
    return key in this._state ? this._state[key] : defaultValue;
  }

  /**
   * Stores a value in the per-conversation state store.
   */
  setState(key: string, value: any): void {
    this._state[key] = value;
  }
}
