// Copyright 2026 Boda
//
// Licensed under the MIT License.
import { ChildProcess, spawn } from 'child_process';
import http from 'http';
import https from 'https';
import { ToolWithSchema } from '../tools/toolRunner.js';
export class McpBridge {
    _tools = [];
    _stdioProcess = null;
    _sseRequest = null;
    _idCounter = 0;
    _pendingRequests = new Map();
    _postUrl = null;
    _connectionUrl = null;
    _headers;
    _transportType = null;
    get tools() {
        return [...this._tools];
    }
    async connect(serverCfg) {
        if (serverCfg.type === 'stdio') {
            await this.connectStdio(serverCfg.command, serverCfg.args);
        }
        else if (serverCfg.type === 'sse') {
            await this.connectSse(serverCfg.url, serverCfg.headers);
        }
        else if (serverCfg.type === 'http') {
            await this.connectStreamableHttp(serverCfg.url, serverCfg.headers, serverCfg.timeout, serverCfg.sseReadTimeout, serverCfg.terminateOnClose);
        }
        else {
            throw new Error(`Unsupported MCP server type: ${serverCfg.type}`);
        }
    }
    async connectStdio(command, args = []) {
        this._transportType = 'stdio';
        return new Promise((resolve, reject) => {
            try {
                const child = spawn(command, args, { shell: false });
                this._stdioProcess = child;
                let buffer = '';
                child.stdout.on('data', (chunk) => {
                    buffer += chunk.toString();
                    let index;
                    while ((index = buffer.indexOf('\n')) !== -1) {
                        const line = buffer.slice(0, index).trim();
                        buffer = buffer.slice(index + 1);
                        if (line) {
                            try {
                                this.handleMessage(JSON.parse(line));
                            }
                            catch (e) {
                                console.error('Failed to parse stdio JSON-RPC message:', e);
                            }
                        }
                    }
                });
                child.stderr.on('data', (chunk) => {
                    // Log stderr for debugging purposes
                });
                child.on('error', (err) => {
                    reject(err);
                });
                child.on('exit', (code, signal) => {
                    this.cleanupPendingRequests(new Error(`Stdio process exited with code ${code} (signal: ${signal})`));
                });
                child.once('spawn', async () => {
                    try {
                        await this.performHandshake();
                        resolve();
                    }
                    catch (err) {
                        reject(err);
                    }
                });
            }
            catch (err) {
                reject(err);
            }
        });
    }
    async connectSse(url, headers) {
        this._transportType = 'sse';
        this._connectionUrl = url;
        this._postUrl = url;
        this._headers = headers;
        return new Promise((resolve, reject) => {
            const client = url.startsWith('https') ? https : http;
            const requestHeaders = {
                Accept: 'text/event-stream',
                'Cache-Control': 'no-cache',
                Connection: 'keep-alive',
                ...headers,
            };
            const req = client.get(url, { headers: requestHeaders }, (res) => {
                if (res.statusCode && res.statusCode >= 400) {
                    reject(new Error(`Failed to connect to SSE server: HTTP ${res.statusCode}`));
                    return;
                }
                let buffer = '';
                res.on('data', (chunk) => {
                    buffer += chunk.toString();
                    const parts = buffer.split('\n\n');
                    buffer = parts.pop() || '';
                    for (const part of parts) {
                        this.handleSseBlock(part);
                    }
                });
                res.on('end', () => {
                    this.cleanupPendingRequests(new Error('SSE connection closed by server'));
                });
                setTimeout(async () => {
                    try {
                        await this.performHandshake();
                        resolve();
                    }
                    catch (err) {
                        reject(err);
                    }
                }, 100);
            });
            this._sseRequest = req;
            req.on('error', (err) => {
                reject(err);
            });
        });
    }
    async connectStreamableHttp(url, headers, timeout, sseReadTimeout, terminateOnClose) {
        this._transportType = 'http';
        this._connectionUrl = url;
        this._postUrl = url;
        this._headers = headers;
        return this.connectSse(url, headers);
    }
    async stop() {
        this.cleanupPendingRequests(new Error('McpBridge stopped'));
        if (this._stdioProcess) {
            this._stdioProcess.kill();
            this._stdioProcess = null;
        }
        if (this._sseRequest) {
            this._sseRequest.destroy();
            this._sseRequest = null;
        }
        this._tools = [];
        this._transportType = null;
        this._postUrl = null;
        this._connectionUrl = null;
    }
    async sendRequest(method, params) {
        const id = ++this._idCounter;
        const request = {
            jsonrpc: '2.0',
            id,
            method,
            params,
        };
        return new Promise((resolve, reject) => {
            const timeoutId = setTimeout(() => {
                this._pendingRequests.delete(id);
                reject(new Error(`JSON-RPC request timed out for method '${method}' (id: ${id})`));
            }, 30000);
            this._pendingRequests.set(id, { resolve, reject, timeoutId });
            try {
                this.writeRequest(request);
            }
            catch (err) {
                clearTimeout(timeoutId);
                this._pendingRequests.delete(id);
                reject(err);
            }
        });
    }
    sendNotification(method, params) {
        const notification = {
            jsonrpc: '2.0',
            method,
            params,
        };
        this.writeRequest(notification);
    }
    writeRequest(request) {
        if (this._transportType === 'stdio') {
            if (!this._stdioProcess || !this._stdioProcess.stdin) {
                throw new Error('Stdio process not running');
            }
            this._stdioProcess.stdin.write(JSON.stringify(request) + '\n');
        }
        else if (this._transportType === 'sse' || this._transportType === 'http') {
            if (!this._postUrl) {
                throw new Error('SSE/HTTP post URL not established');
            }
            const payload = JSON.stringify(request);
            const urlObj = new URL(this._postUrl);
            const protocol = this._postUrl.startsWith('https') ? https : http;
            const req = protocol.request(this._postUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...this._headers,
                },
            }, (res) => {
                let body = '';
                res.on('data', (chunk) => {
                    body += chunk;
                });
                res.on('end', () => {
                    if (body) {
                        try {
                            const parsed = JSON.parse(body);
                            if (parsed && (parsed.result !== undefined || parsed.error !== undefined)) {
                                this.handleMessage(parsed);
                            }
                        }
                        catch (e) {
                            // Body is not a JSON-RPC response, ignore
                        }
                    }
                });
            });
            req.on('error', (err) => {
                console.error('Failed to post JSON-RPC message:', err);
            });
            req.write(payload);
            req.end();
        }
        else {
            throw new Error('Not connected');
        }
    }
    handleMessage(message) {
        if (message && message.id !== undefined && message.id !== null) {
            const pending = this._pendingRequests.get(message.id);
            if (pending) {
                clearTimeout(pending.timeoutId);
                this._pendingRequests.delete(message.id);
                if (message.error) {
                    pending.reject(new Error(message.error.message || `JSON-RPC error ${message.error.code}`));
                }
                else {
                    pending.resolve(message.result);
                }
            }
        }
    }
    handleSseBlock(part) {
        let eventType = 'message';
        let data = '';
        const lines = part.split('\n');
        for (const line of lines) {
            if (line.startsWith('event:')) {
                eventType = line.slice(6).trim();
            }
            else if (line.startsWith('data:')) {
                data += (data ? '\n' : '') + line.slice(5).trim();
            }
        }
        if (!data)
            return;
        if (eventType === 'endpoint') {
            try {
                this._postUrl = new URL(data, this._connectionUrl).toString();
            }
            catch (e) {
                this._postUrl = data;
            }
        }
        else if (eventType === 'message') {
            try {
                const parsed = JSON.parse(data);
                this.handleMessage(parsed);
            }
            catch (err) {
                console.error('Failed to parse SSE JSON message:', err);
            }
        }
    }
    async performHandshake() {
        await this.sendRequest('initialize', {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: {
                name: 'antigravity-sdk',
                version: '0.1.0',
            },
        });
        this.sendNotification('notifications/initialized');
        const toolsResult = await this.sendRequest('tools/list');
        this._tools = [];
        if (toolsResult && Array.isArray(toolsResult.tools)) {
            for (const tool of toolsResult.tools) {
                const toolWithSchema = new ToolWithSchema(async (args) => {
                    const callResult = await this.sendRequest('tools/call', {
                        name: tool.name,
                        arguments: args,
                    });
                    return callResult;
                }, tool.inputSchema || { type: 'object' }, tool.name, tool.description);
                this._tools.push(toolWithSchema);
            }
        }
    }
    cleanupPendingRequests(error) {
        for (const [id, pending] of this._pendingRequests.entries()) {
            clearTimeout(pending.timeoutId);
            pending.reject(error);
        }
        this._pendingRequests.clear();
    }
}
