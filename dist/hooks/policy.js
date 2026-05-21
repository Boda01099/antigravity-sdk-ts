// Copyright 2026 Boda
//
// Licensed under the MIT License.
import * as path from 'path';
import { HookResult, ToolCall, BuiltinTools } from '../types.js';
import { HookContext, PreToolCallDecideHook } from './hooks.js';
const _WILDCARD = '*';
export var Decision;
(function (Decision) {
    Decision["APPROVE"] = "APPROVE";
    Decision["DENY"] = "DENY";
    Decision["ASK_USER"] = "ASK_USER";
})(Decision || (Decision = {}));
export class Policy {
    tool;
    decision;
    when;
    askUser;
    name;
    constructor(init) {
        this.tool = init.tool;
        this.decision = init.decision;
        this.when = init.when;
        this.askUser = init.askUser;
        this.name = init.name || '';
    }
}
// ---------------------------------------------------------------------------
// Builder helpers
// ---------------------------------------------------------------------------
export function allow(tool, options) {
    return new Policy({
        tool,
        decision: Decision.APPROVE,
        when: options?.when,
        name: options?.name || '',
    });
}
export function deny(tool, options) {
    return new Policy({
        tool,
        decision: Decision.DENY,
        when: options?.when,
        name: options?.name || '',
    });
}
export function askUser(tool, options) {
    return new Policy({
        tool,
        decision: Decision.ASK_USER,
        when: options.when,
        askUser: options.handler,
        name: options.name || '',
    });
}
export function allowAll() {
    return allow(_WILDCARD, { name: 'allow_all' });
}
export function denyAll() {
    return deny(_WILDCARD, { name: 'deny_all' });
}
export function safeDefaults(handler) {
    return [...BuiltinTools.readOnly().map((t) => allow(t)), askUser(_WILDCARD, { handler })];
}
export function confirmRunCommand(handler) {
    if (handler !== undefined) {
        return [
            askUser(BuiltinTools.RUN_COMMAND, {
                handler,
                name: 'confirm_run_command',
            }),
            allow(_WILDCARD, { name: 'confirm_run_command' }),
        ];
    }
    return [
        deny(BuiltinTools.RUN_COMMAND, { name: 'confirm_run_command' }),
        allow(_WILDCARD, { name: 'confirm_run_command' }),
    ];
}
export function workspaceOnly(workspaces) {
    const absWorkspaces = workspaces.map((ws) => path.resolve(ws));
    const fileTools = BuiltinTools.fileTools();
    const outsideWorkspace = (tc) => {
        const filePath = tc.canonicalPath || '';
        if (!filePath) {
            return false;
        }
        const absPath = path.resolve(filePath);
        return !absWorkspaces.some((ws) => absPath === ws || absPath.startsWith(ws + path.sep));
    };
    return fileTools.map((tool) => deny(tool, { when: outsideWorkspace, name: 'workspace_only' }));
}
// ---------------------------------------------------------------------------
// Priority bucket indices (lower = higher priority)
// ---------------------------------------------------------------------------
const LEVEL_SPECIFIC_DENY = 0;
const LEVEL_SPECIFIC_ASK = 1;
const LEVEL_SPECIFIC_ALLOW = 2;
const LEVEL_WILDCARD_DENY = 3;
const LEVEL_WILDCARD_ASK = 4;
const LEVEL_WILDCARD_ALLOW = 5;
const NUM_LEVELS = 6;
const DECISION_TO_SPECIFIC_LEVEL = {
    [Decision.DENY]: LEVEL_SPECIFIC_DENY,
    [Decision.ASK_USER]: LEVEL_SPECIFIC_ASK,
    [Decision.APPROVE]: LEVEL_SPECIFIC_ALLOW,
};
const DECISION_TO_WILDCARD_LEVEL = {
    [Decision.DENY]: LEVEL_WILDCARD_DENY,
    [Decision.ASK_USER]: LEVEL_WILDCARD_ASK,
    [Decision.APPROVE]: LEVEL_WILDCARD_ALLOW,
};
function bucketIndex(p) {
    if (p.tool === _WILDCARD) {
        return DECISION_TO_WILDCARD_LEVEL[p.decision];
    }
    return DECISION_TO_SPECIFIC_LEVEL[p.decision];
}
// ---------------------------------------------------------------------------
// Evaluation helpers
// ---------------------------------------------------------------------------
async function evaluatePredicate(policy, toolCall) {
    if (!policy.when) {
        return true;
    }
    const proxy = new Proxy(toolCall, {
        get(target, prop) {
            if (prop in target) {
                return target[prop];
            }
            return target.args[prop];
        },
    });
    let rawResult;
    if (policy.when.length === 0) {
        rawResult = policy.when({});
    }
    else {
        rawResult = policy.when(proxy);
    }
    return Boolean(await rawResult);
}
// ---------------------------------------------------------------------------
// Hook implementation
// ---------------------------------------------------------------------------
export class PolicyDecideHook extends PreToolCallDecideHook {
    _buckets;
    constructor(buckets) {
        super();
        this._buckets = buckets;
    }
    matchesTool(p, toolName) {
        return p.tool === _WILDCARD || p.tool === toolName;
    }
    async evaluatePolicy(p, toolCall) {
        if (!this.matchesTool(p, toolCall.name)) {
            return null;
        }
        try {
            if (!(await evaluatePredicate(p, toolCall))) {
                return null;
            }
            return await this.apply(p, toolCall);
        }
        catch (e) {
            console.error(`Exception during policy ${p.name || p.tool} evaluation — failing closed.`, e);
            return new HookResult(false, `Policy evaluation failed for policy '${p.name || p.tool}': ${e.message || e}`);
        }
    }
    async apply(p, toolCall) {
        const label = p.name || p.tool;
        if (p.decision === Decision.DENY) {
            return new HookResult(false, `Denied by policy '${label}'.`);
        }
        if (p.decision === Decision.APPROVE) {
            return new HookResult(true);
        }
        // ASK_USER
        if (!p.askUser) {
            return new HookResult(false, `Internal policy error: ASK_USER policy '${label}' is missing an askUser handler.`);
        }
        try {
            const approved = await p.askUser(toolCall);
            if (approved) {
                return new HookResult(true);
            }
            return new HookResult(false, `User denied tool '${toolCall.name}' (policy '${label}').`);
        }
        catch (e) {
            return new HookResult(false, `Policy evaluation failed for policy '${label}': ${e.message || e}`);
        }
    }
    async run(context, data) {
        const toolCall = data;
        try {
            for (const bucket of this._buckets) {
                for (const p of bucket) {
                    const result = await this.evaluatePolicy(p, toolCall);
                    if (result !== null) {
                        return result;
                    }
                }
            }
        }
        catch (e) {
            console.error('Unexpected exception in policy hook — failing closed.', e);
            return new HookResult(false, `Internal policy error: ${e.message || e}`);
        }
        // No policy matched — default open.
        return new HookResult(true);
    }
}
// ---------------------------------------------------------------------------
// Public factory
// ---------------------------------------------------------------------------
export function enforce(policies) {
    // Startup validation.
    for (const p of policies) {
        if (p.decision === Decision.ASK_USER && !p.askUser) {
            throw new Error(`ASK_USER policy '${p.name || p.tool}' is missing an ask_user handler. Provide one via policy.askUser(tool, handler=...).`);
        }
    }
    // Build priority buckets, preserving registration order within each.
    const buckets = Array.from({ length: NUM_LEVELS }, () => []);
    for (const p of policies) {
        buckets[bucketIndex(p)].push(p);
    }
    return new PolicyDecideHook(buckets);
}
// ---------------------------------------------------------------------------
// Compatibility aliases for snake_case
// ---------------------------------------------------------------------------
export const ask_user = askUser;
export const allow_all = allowAll;
export const deny_all = denyAll;
export const safe_defaults = safeDefaults;
export const confirm_run_command = confirmRunCommand;
export const workspace_only = workspaceOnly;
