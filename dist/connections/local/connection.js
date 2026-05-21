// Copyright 2026 Boda
//
// Licensed under the MIT License.
import WebSocket from 'ws';
import { Connection, AgentConfig, ConnectionStrategy } from '../connection.js';
import { Step, ToolResult, AntigravityConnectionError, StepType, StepSource, StepTarget, StepStatus, ToolCall, UsageMetadata, } from '../../types.js';
export class LocalConnection extends Connection {
    wsUrl;
    apiKey;
    maxRetries;
    retryDelayMs;
    keepAliveIntervalMs;
    _conversationId;
    ws = null;
    keepAliveTimer = null;
    messageHandlers = [];
    startPromise = null;
    // For JSON-RPC request-response matching
    pendingRequests = new Map();
    nextRequestId = 1;
    stepQueue = [];
    stepResolvers = [];
    isDone = false;
    error = null;
    _isIdle = true;
    constructor(options) {
        super();
        this.wsUrl = options.wsUrl;
        this.apiKey = options.apiKey;
        this.maxRetries = options.maxRetries ?? 5;
        this.retryDelayMs = options.retryDelayMs ?? 1000;
        this.keepAliveIntervalMs = options.keepAliveIntervalMs ?? 30000;
        this._conversationId = options.conversationId ?? '';
    }
    get isIdle() {
        return this._isIdle;
    }
    get conversationId() {
        return this._conversationId;
    }
    // Method to start/establish the connection with retries
    async start() {
        if (this.ws !== null) {
            return;
        }
        if (this.startPromise) {
            return this.startPromise;
        }
        this.startPromise = (async () => {
            let attempt = 0;
            while (attempt < this.maxRetries) {
                try {
                    await this.connectWs();
                    this.startKeepAlive();
                    return;
                }
                catch (err) {
                    attempt++;
                    if (attempt >= this.maxRetries) {
                        throw new AntigravityConnectionError(`Failed to establish connection to localharness at ${this.wsUrl} after ${this.maxRetries} attempts: ${err.message}`);
                    }
                    await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs * Math.pow(2, attempt - 1)));
                }
            }
        })();
        try {
            await this.startPromise;
        }
        finally {
            this.startPromise = null;
        }
    }
    connectWs() {
        return new Promise((resolve, reject) => {
            const headers = {};
            if (this.apiKey) {
                headers['x-goog-api-key'] = this.apiKey;
            }
            const socket = new WebSocket(this.wsUrl, { headers });
            let resolved = false;
            socket.on('open', () => {
                this.ws = socket;
                resolved = true;
                resolve();
            });
            socket.on('message', (data) => {
                this.handleIncomingMessage(data);
            });
            socket.on('close', (code, reason) => {
                this.handleClose(code, reason.toString());
            });
            socket.on('error', (err) => {
                if (!resolved) {
                    reject(err);
                }
                else {
                    this.handleError(err);
                }
            });
        });
    }
    handleIncomingMessage(data) {
        try {
            const messageString = data.toString();
            const message = JSON.parse(messageString);
            // JSON-RPC response matching
            if (message.id !== undefined &&
                (message.result !== undefined || message.error !== undefined)) {
                const pending = this.pendingRequests.get(message.id);
                if (pending) {
                    this.pendingRequests.delete(message.id);
                    if (message.error) {
                        pending.reject(message.error);
                    }
                    else {
                        pending.resolve(message.result);
                    }
                }
            }
            // Notify registered handlers
            for (const handler of this.messageHandlers) {
                try {
                    handler(message);
                }
                catch (err) {
                    console.error('Error in message handler:', err);
                }
            }
            // Process standard harness events
            if (message.step_update) {
                const stepUpdate = message.step_update;
                let toolCalls = [];
                if (Array.isArray(stepUpdate.tool_calls)) {
                    toolCalls = stepUpdate.tool_calls.map((tc) => {
                        return new ToolCall(tc.name, tc.args || {}, tc.id, tc.canonical_path ?? tc.canonicalPath);
                    });
                }
                else if (Array.isArray(stepUpdate.toolCalls)) {
                    toolCalls = stepUpdate.toolCalls.map((tc) => {
                        return new ToolCall(tc.name, tc.args || {}, tc.id, tc.canonicalPath);
                    });
                }
                let usageMetadata = undefined;
                if (stepUpdate.usage_metadata) {
                    const um = stepUpdate.usage_metadata;
                    usageMetadata = new UsageMetadata({
                        promptTokenCount: um.prompt_token_count ?? um.promptTokenCount,
                        cachedContentTokenCount: um.cached_content_token_count ?? um.cachedContentTokenCount,
                        candidatesTokenCount: um.candidates_token_count ?? um.candidatesTokenCount,
                        thoughtsTokenCount: um.thoughts_token_count ?? um.thoughtsTokenCount,
                        totalTokenCount: um.total_token_count ?? um.totalTokenCount,
                    });
                }
                else if (stepUpdate.usageMetadata) {
                    const um = stepUpdate.usageMetadata;
                    usageMetadata = new UsageMetadata({
                        promptTokenCount: um.promptTokenCount,
                        cachedContentTokenCount: um.cachedContentTokenCount,
                        candidatesTokenCount: um.candidatesTokenCount,
                        thoughtsTokenCount: um.thoughtsTokenCount,
                        totalTokenCount: um.totalTokenCount,
                    });
                }
                // Coerce message properties to a Step object
                const step = new Step({
                    id: stepUpdate.id ||
                        (stepUpdate.trajectory_id
                            ? `${stepUpdate.trajectory_id}:${stepUpdate.step_index}`
                            : `${stepUpdate.step_index}`),
                    stepIndex: stepUpdate.step_index,
                    content: stepUpdate.text ?? '',
                    thinking: stepUpdate.thinking ?? '',
                    error: stepUpdate.error?.error_message ?? '',
                    toolCalls,
                    usageMetadata,
                    isCompleteResponse: stepUpdate.is_complete_response ??
                        stepUpdate.isCompleteResponse ??
                        stepUpdate.state === 'STATE_DONE',
                });
                // Determine step status
                if (stepUpdate.state === 'STATE_ACTIVE') {
                    step.status = StepStatus.ACTIVE;
                    this._isIdle = false;
                }
                else if (stepUpdate.state === 'STATE_DONE') {
                    step.status = StepStatus.DONE;
                }
                else if (stepUpdate.state === 'STATE_WAITING_FOR_USER') {
                    step.status = StepStatus.WAITING_FOR_USER;
                }
                else if (stepUpdate.state === 'STATE_ERROR') {
                    step.status = StepStatus.ERROR;
                }
                // Determine step source and type
                step.source = StepSource.MODEL;
                step.target = StepTarget.USER;
                step.type = StepType.TEXT_RESPONSE;
                this.pushStep(step);
            }
            if (message.trajectory_state_update) {
                const tsu = message.trajectory_state_update;
                if (tsu.state === 'STATE_IDLE') {
                    this._isIdle = true;
                }
                else if (tsu.state === 'STATE_RUNNING') {
                    this._isIdle = false;
                }
            }
        }
        catch (err) {
            this.handleError(new Error(`Failed to parse WebSocket message: ${err.message}`));
        }
    }
    handleClose(code, reason) {
        this.stopKeepAlive();
        this.isDone = true;
        const closeError = new AntigravityConnectionError(`Connection closed (code ${code}): ${reason}`);
        // Reject any pending JSON-RPC requests
        for (const [_, pending] of this.pendingRequests.entries()) {
            pending.reject(closeError);
        }
        this.pendingRequests.clear();
        // Wake up any waiting step iterator with rejection if connection error
        if (code !== 1000) {
            this.error = closeError;
            const resolvers = [...this.stepResolvers];
            this.stepResolvers = [];
            for (const { reject } of resolvers) {
                reject(closeError);
            }
        }
        else {
            this.triggerDone();
        }
    }
    handleError(err) {
        this.error = err;
        // Wake up step iterator with error
        const resolvers = [...this.stepResolvers];
        this.stepResolvers = [];
        for (const { reject } of resolvers) {
            reject(err);
        }
    }
    startKeepAlive() {
        this.stopKeepAlive();
        if (this.keepAliveIntervalMs > 0) {
            this.keepAliveTimer = setInterval(() => {
                if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                    // Send a ping frame
                    this.ws.ping();
                }
            }, this.keepAliveIntervalMs);
        }
    }
    stopKeepAlive() {
        if (this.keepAliveTimer) {
            clearInterval(this.keepAliveTimer);
            this.keepAliveTimer = null;
        }
    }
    // Method to close/disconnect the connection
    async close() {
        this.stopKeepAlive();
        if (this.ws) {
            const socket = this.ws;
            this.ws = null;
            if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
                await new Promise((resolve) => {
                    socket.once('close', () => resolve());
                    socket.close();
                });
            }
        }
        this.isDone = true;
        this.triggerDone();
    }
    async disconnect() {
        await this.close();
    }
    // Method to send user prompts / requests to the harness
    async send(prompt, ...args) {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            throw new AntigravityConnectionError('Cannot send message: WebSocket connection is not open.');
        }
        this._isIdle = false;
        let messageBody = {};
        if (prompt === null) {
            messageBody = { user_input: '' };
        }
        else if (typeof prompt === 'string') {
            messageBody = { user_input: prompt };
        }
        else {
            // Handles complex input or custom message shape
            messageBody = { complex_user_input: prompt };
        }
        const payload = JSON.stringify(messageBody);
        await new Promise((resolve, reject) => {
            this.ws.send(payload, (err) => {
                if (err)
                    reject(err);
                else
                    resolve();
            });
        });
    }
    // Method to send JSON-RPC style requests and await matching responses
    async sendRequest(method, params) {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            throw new AntigravityConnectionError('Cannot send request: WebSocket connection is not open.');
        }
        const id = this.nextRequestId++;
        const payload = JSON.stringify({
            jsonrpc: '2.0',
            id,
            method,
            params,
        });
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                this.pendingRequests.delete(id);
                reject(new Error(`JSON-RPC request timed out after 30s for id: ${id}`));
            }, 30000);
            this.pendingRequests.set(id, {
                resolve: (val) => {
                    clearTimeout(timeout);
                    resolve(val);
                },
                reject: (reason) => {
                    clearTimeout(timeout);
                    reject(reason);
                },
            });
            this.ws.send(payload, (err) => {
                if (err) {
                    clearTimeout(timeout);
                    this.pendingRequests.delete(id);
                    reject(err);
                }
            });
        });
    }
    // Registers standard message handler
    registerMessageHandler(handler) {
        this.messageHandlers.push(handler);
        return () => {
            this.messageHandlers = this.messageHandlers.filter((h) => h !== handler);
        };
    }
    // Pushes steps to queue and wakes up any waiting iterator
    pushStep(step) {
        if (this.stepResolvers.length > 0) {
            const { resolve } = this.stepResolvers.shift();
            resolve({ value: step, done: false });
        }
        else {
            this.stepQueue.push(step);
        }
    }
    triggerDone() {
        const resolvers = [...this.stepResolvers];
        this.stepResolvers = [];
        for (const { resolve } of resolvers) {
            resolve({ value: undefined, done: true });
        }
    }
    // Implementation of standard AsyncIterable for steps
    receiveSteps() {
        const self = this;
        return {
            [Symbol.asyncIterator]() {
                return {
                    async next() {
                        if (self.error) {
                            const err = self.error;
                            self.error = null;
                            throw err;
                        }
                        if (self.stepQueue.length > 0) {
                            return { value: self.stepQueue.shift(), done: false };
                        }
                        if (self.isDone) {
                            return { value: undefined, done: true };
                        }
                        return new Promise((resolve, reject) => {
                            self.stepResolvers.push({ resolve, reject });
                        });
                    },
                };
            },
        };
    }
    async sendTriggerNotification(content) {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            throw new AntigravityConnectionError('Cannot send trigger: WebSocket connection is not open.');
        }
        const payload = JSON.stringify({ automated_trigger: content });
        await new Promise((resolve, reject) => {
            this.ws.send(payload, (err) => {
                if (err)
                    reject(err);
                else
                    resolve();
            });
        });
    }
    async sendToolResults(results) {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            throw new AntigravityConnectionError('Cannot send tool results: WebSocket connection is not open.');
        }
        for (const result of results) {
            const payload = JSON.stringify({
                tool_response: {
                    id: result.id,
                    response_json: JSON.stringify(result.result ?? { error: result.error }),
                },
            });
            await new Promise((resolve, reject) => {
                this.ws.send(payload, (err) => {
                    if (err)
                        reject(err);
                    else
                        resolve();
                });
            });
        }
    }
}
export class LocalAgentConfig extends AgentConfig {
    wsUrl;
    apiKey;
    maxRetries;
    retryDelayMs;
    keepAliveIntervalMs;
    constructor(init) {
        super(init);
        this.wsUrl = init?.wsUrl ?? 'ws://localhost:9000';
        this.apiKey = init?.apiKey;
        this.maxRetries = init?.maxRetries;
        this.retryDelayMs = init?.retryDelayMs;
        this.keepAliveIntervalMs = init?.keepAliveIntervalMs;
    }
    createStrategy(toolRunner, hookRunner) {
        return new LocalConnectionStrategy(this, toolRunner, hookRunner);
    }
}
export class LocalConnectionStrategy extends ConnectionStrategy {
    config;
    toolRunner;
    hookRunner;
    connection = null;
    constructor(config, toolRunner, hookRunner) {
        super();
        this.config = config;
        this.toolRunner = toolRunner;
        this.hookRunner = hookRunner;
    }
    connect() {
        if (!this.connection) {
            this.connection = new LocalConnection({
                wsUrl: this.config.wsUrl,
                apiKey: this.config.apiKey,
                maxRetries: this.config.maxRetries,
                retryDelayMs: this.config.retryDelayMs,
                keepAliveIntervalMs: this.config.keepAliveIntervalMs,
                conversationId: this.config.conversationId,
            });
        }
        return this.connection;
    }
    async __aenter__() {
        const conn = this.connect();
        await conn.start();
    }
    async __aexit__(excType, excVal, excTb) {
        if (this.connection) {
            await this.connection.close();
        }
    }
}
