// Copyright 2026 Boda
//
// Licensed under the MIT License.
import { CapabilitiesConfig, Step, ToolResult, BuiltinTools } from '../types.js';
export class AgentConfig {
    systemInstructions;
    capabilities;
    tools;
    policies;
    hooks;
    triggers;
    mcpServers;
    workspaces;
    conversationId;
    saveDir;
    appDataDir;
    responseSchema;
    skillsPaths;
    constructor(init) {
        this.systemInstructions = init?.systemInstructions;
        this.capabilities =
            init?.capabilities ??
                new CapabilitiesConfig({
                    enabledTools: BuiltinTools.readOnly(),
                });
        this.tools = init?.tools ?? [];
        this.policies = init?.policies ?? [];
        this.hooks = init?.hooks ?? [];
        this.triggers = init?.triggers ?? [];
        this.mcpServers = init?.mcpServers ?? [];
        this.workspaces = init?.workspaces ?? [];
        this.conversationId = init?.conversationId;
        this.saveDir = init?.saveDir;
        this.appDataDir = init?.appDataDir;
        this.responseSchema = init?.responseSchema;
        this.skillsPaths = init?.skillsPaths ?? [];
        if (this.responseSchema !== undefined && typeof this.responseSchema === 'string') {
            try {
                JSON.parse(this.responseSchema);
            }
            catch (err) {
                throw new Error('responseSchema string is not valid JSON.');
            }
        }
    }
}
export class Connection {
    async disconnect() { }
    async cancel() { }
    async delete() { }
    async signalIdle() { }
    async waitForIdle() { }
    async waitForWakeup(timeout = 300.0) {
        return false;
    }
    async sendToolResults(results) { }
}
export class ConnectionStrategy {
}
