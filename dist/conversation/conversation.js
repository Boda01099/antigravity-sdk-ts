// Copyright 2026 Boda
//
// Licensed under the MIT License.
import { Connection } from '../connections/connection.js';
import { CapabilitiesConfig, Step, UsageMetadata, ChatResponse, StreamChunk, Thought, Text, ToolCall, ToolResult, StepType, StepSource, StepTarget, } from '../types.js';
import { compactHistory } from './compactor.js';
export class Conversation {
    connection;
    capabilities;
    maxHistorySize;
    history = [];
    totalUsage;
    lastTurnUsage;
    _isReceivingSteps = false;
    _turnStartIndices = [];
    _sendMutex = Promise.resolve();
    constructor(connection, capabilities, maxHistorySize = 10000) {
        this.connection = connection;
        this.capabilities = capabilities;
        this.maxHistorySize = maxHistorySize;
        this.totalUsage = new UsageMetadata({
            promptTokenCount: 0,
            cachedContentTokenCount: 0,
            candidatesTokenCount: 0,
            thoughtsTokenCount: 0,
            totalTokenCount: 0,
        });
    }
    get isBusy() {
        return !this.connection.isIdle;
    }
    get conversationId() {
        return this.connection.conversationId;
    }
    get turnCount() {
        return this._turnStartIndices.length;
    }
    get compactionIndices() {
        return this.history
            .map((step, idx) => (step.type === StepType.COMPACTION ? idx : -1))
            .filter((idx) => idx !== -1);
    }
    get lastResponse() {
        const lastFinal = [...this.history].reverse().find((s) => s.isCompleteResponse);
        return lastFinal ? lastFinal.content : '';
    }
    /**
     * Sends a user prompt/message to the adapter.
     * If a previous turn is still running, it drains/awaits completion to guarantee synchronization.
     */
    async send(prompt, options) {
        const proceed = () => this._sendMutex.then(async () => {
            if (!this.connection.isIdle) {
                if (this._isReceivingSteps) {
                    await this.connection.waitForIdle();
                }
                else {
                    try {
                        for await (const _ of this.receiveSteps()) {
                            // no-op: drains the connection steps
                        }
                    }
                    catch {
                        await this.connection.waitForIdle();
                    }
                }
            }
            this._turnStartIndices.push(this.history.length);
            this.lastTurnUsage = undefined;
            await this.connection.send(prompt, options);
        });
        this._sendMutex = proceed();
        return this._sendMutex;
    }
    /**
     * Asynchronously streams individual steps returned from the connection,
     * updating history and token usage metrics.
     */
    async *receiveSteps() {
        const wasReceiving = this._isReceivingSteps;
        this._isReceivingSteps = true;
        try {
            const stepsIterable = this.connection.receiveSteps();
            for await (const step of stepsIterable) {
                // Track/update history
                const existingIdx = this.history.findIndex((s) => s.id === step.id);
                if (existingIdx !== -1) {
                    this.history[existingIdx] = step;
                }
                else {
                    this.history.push(step);
                }
                // Process token usage calculations
                if (step.usageMetadata) {
                    const um = step.usageMetadata;
                    if (!this.lastTurnUsage) {
                        this.lastTurnUsage = new UsageMetadata({
                            promptTokenCount: 0,
                            cachedContentTokenCount: 0,
                            candidatesTokenCount: 0,
                            thoughtsTokenCount: 0,
                            totalTokenCount: 0,
                        });
                    }
                    // Accumulate turn usage
                    this.lastTurnUsage = new UsageMetadata({
                        promptTokenCount: (this.lastTurnUsage.promptTokenCount ?? 0) + (um.promptTokenCount ?? 0),
                        cachedContentTokenCount: (this.lastTurnUsage.cachedContentTokenCount ?? 0) + (um.cachedContentTokenCount ?? 0),
                        candidatesTokenCount: (this.lastTurnUsage.candidatesTokenCount ?? 0) + (um.candidatesTokenCount ?? 0),
                        thoughtsTokenCount: (this.lastTurnUsage.thoughtsTokenCount ?? 0) + (um.thoughtsTokenCount ?? 0),
                        totalTokenCount: (this.lastTurnUsage.totalTokenCount ?? 0) + (um.totalTokenCount ?? 0),
                    });
                    // Accumulate total usage safely
                    this.totalUsage = new UsageMetadata({
                        promptTokenCount: (this.totalUsage.promptTokenCount ?? 0) + (um.promptTokenCount ?? 0),
                        cachedContentTokenCount: (this.totalUsage.cachedContentTokenCount ?? 0) + (um.cachedContentTokenCount ?? 0),
                        candidatesTokenCount: (this.totalUsage.candidatesTokenCount ?? 0) + (um.candidatesTokenCount ?? 0),
                        thoughtsTokenCount: (this.totalUsage.thoughtsTokenCount ?? 0) + (um.thoughtsTokenCount ?? 0),
                        totalTokenCount: (this.totalUsage.totalTokenCount ?? 0) + (um.totalTokenCount ?? 0),
                    });
                    // Check if context compaction is needed
                    if (this.capabilities?.compactionThreshold &&
                        (this.totalUsage.totalTokenCount ?? 0) > this.capabilities.compactionThreshold) {
                        this.history = compactHistory(this.history);
                    }
                }
                this.enforceMaxHistory();
                yield step;
            }
        }
        finally {
            if (!wasReceiving) {
                this._isReceivingSteps = false;
            }
        }
    }
    enforceMaxHistory() {
        if (this.maxHistorySize > 0 && this.history.length > this.maxHistorySize) {
            const overflow = this.history.length - this.maxHistorySize;
            this.history = this.history.slice(overflow);
            this._turnStartIndices = this._turnStartIndices
                .map((i) => i - overflow)
                .filter((i) => i >= 0);
        }
    }
    /**
     * Converts full step payloads into streamable text/thought delta chunks
     * and tool calls.
     */
    async *receiveChunks() {
        const lastContentLength = new Map();
        const lastThinkingLength = new Map();
        const yieldedToolCalls = new Set();
        for await (const step of this.receiveSteps()) {
            const isModel = step.source === StepSource.MODEL;
            const isTargetUser = step.target === StepTarget.USER;
            if (isModel && isTargetUser) {
                // Extract and stream thinking increments
                if (step.thinking) {
                    const prevThinkingLen = lastThinkingLength.get(step.id) ?? 0;
                    if (step.thinking.length > prevThinkingLen) {
                        const delta = step.thinking.slice(prevThinkingLen);
                        yield new Thought(step.stepIndex, delta);
                        lastThinkingLength.set(step.id, step.thinking.length);
                    }
                }
                // Extract and stream content increments
                if (step.content) {
                    const prevContentLen = lastContentLength.get(step.id) ?? 0;
                    if (step.content.length > prevContentLen) {
                        const delta = step.content.slice(prevContentLen);
                        yield new Text(step.stepIndex, delta);
                        lastContentLength.set(step.id, step.content.length);
                    }
                }
            }
            // Stream newly discovered tool calls
            if (step.toolCalls && step.toolCalls.length > 0) {
                for (const tc of step.toolCalls) {
                    const tcKey = tc.id || `${tc.name}:${JSON.stringify(tc.args)}`;
                    if (!yieldedToolCalls.has(tcKey)) {
                        yieldedToolCalls.add(tcKey);
                        yield tc;
                    }
                }
            }
        }
    }
    /**
     * Initiates a message turn and returns a high-level ChatResponse stream.
     */
    async chat(prompt, options) {
        await this.send(prompt, options);
        // Obtain generator in async context
        const chunksGen = this.receiveChunks();
        return new ChatResponse(chunksGen, this);
    }
    /**
     * Extracts structured output (JSON) from the last active response step.
     */
    getLastStructuredOutput() {
        // 1. Look for the last step that has structuredOutput
        const lastWithStructured = [...this.history]
            .reverse()
            .find((s) => s.structuredOutput !== undefined && s.structuredOutput !== null);
        if (lastWithStructured) {
            return lastWithStructured.structuredOutput;
        }
        // 2. Otherwise, look for the last step with content to parse JSON/markdown
        const lastWithContent = [...this.history]
            .reverse()
            .find((s) => s.content && s.content.trim().length > 0);
        if (!lastWithContent) {
            return null;
        }
        const trimmed = lastWithContent.content.trim();
        // Search for codeblocks ```json ... ```
        const match = trimmed.match(/```json\s*([\s\S]*?)\s*```/);
        const jsonStr = match ? match[1].trim() : trimmed;
        try {
            return JSON.parse(jsonStr);
        }
        catch {
            return null;
        }
    }
    /**
     * Clears historical dialog steps but preserves token statistics.
     */
    clearHistory() {
        this.history = [];
        this._turnStartIndices = [];
    }
}
export default Conversation;
