// Copyright 2026 Boda
//
// Licensed under the MIT License.
import { HookResult, QuestionHookResult, AskQuestionInteractionSpec, ToolCall, ToolResult, } from '../types.js';
// --- Contexts ---
export class HookContext {
    parent;
    _store = {};
    constructor(parent) {
        this.parent = parent;
    }
    get(key, defaultValue) {
        if (key in this._store) {
            return this._store[key];
        }
        if (this.parent) {
            return this.parent.get(key, defaultValue);
        }
        return defaultValue;
    }
    set(key, value) {
        this._store[key] = value;
    }
}
export class SessionContext extends HookContext {
    constructor() {
        super(null);
    }
}
export class TurnContext extends HookContext {
    constructor(sessionContext) {
        super(sessionContext);
    }
}
export class OperationContext extends HookContext {
    constructor(turnContext) {
        super(turnContext);
    }
}
// --- Base Hook Types ---
export class InspectHook {
    async run(context, data) { }
}
export class DecideHook {
    async run(context, data) {
        return new HookResult(true);
    }
}
export class TransformHook {
    async run(context, data) {
        return data;
    }
}
// --- Concrete Hook Interfaces ---
export class OnSessionStartHook extends InspectHook {
}
export class OnSessionEndHook extends InspectHook {
}
export class PreTurnHook extends DecideHook {
}
export class PostTurnHook extends InspectHook {
}
export class PreToolCallDecideHook extends DecideHook {
}
export class PostToolCallHook extends InspectHook {
}
export class OnToolErrorHook extends TransformHook {
}
export class OnInteractionHook extends TransformHook {
}
export class OnCompactionHook extends InspectHook {
}
// --- Helper for Callable Hook Creation ---
function createCallableHook(hookInstance, callableFn) {
    Object.setPrototypeOf(callableFn, Object.getPrototypeOf(hookInstance));
    Object.defineProperties(callableFn, Object.getOwnPropertyDescriptors(hookInstance));
    return callableFn;
}
// --- Higher-order wrappers ---
export function preTurn(fn) {
    class PreTurnFunctionHook extends PreTurnHook {
        async run(context, data) {
            return fn(data, context);
        }
    }
    return createCallableHook(new PreTurnFunctionHook(), async (data, context) => fn(data, context || new HookContext()));
}
export function preToolCallDecide(fn) {
    class PreToolCallDecideFunctionHook extends PreToolCallDecideHook {
        async run(context, data) {
            return fn(data, context);
        }
    }
    return createCallableHook(new PreToolCallDecideFunctionHook(), async (data, context) => fn(data, context || new HookContext()));
}
export function onInteraction(fn) {
    class OnInteractionFunctionHook extends OnInteractionHook {
        async run(context, data) {
            return fn(data, context);
        }
    }
    return createCallableHook(new OnInteractionFunctionHook(), async (data, context) => fn(data, context || new HookContext()));
}
export function onCompaction(fn) {
    class OnCompactionFunctionHook extends OnCompactionHook {
        async run(context, data) {
            return fn(data, context);
        }
    }
    return createCallableHook(new OnCompactionFunctionHook(), async (data, context) => fn(data, context || new HookContext()));
}
export function onSessionStart(fn) {
    class OnSessionStartFunctionHook extends OnSessionStartHook {
        async run(context) {
            return fn(context);
        }
    }
    return createCallableHook(new OnSessionStartFunctionHook(), async (context) => fn(context || new HookContext()));
}
export function onSessionEnd(fn) {
    class OnSessionEndFunctionHook extends OnSessionEndHook {
        async run(context) {
            return fn(context);
        }
    }
    return createCallableHook(new OnSessionEndFunctionHook(), async (context) => fn(context || new HookContext()));
}
export function postTurn(fn) {
    class PostTurnFunctionHook extends PostTurnHook {
        async run(context, data) {
            return fn(data, context);
        }
    }
    return createCallableHook(new PostTurnFunctionHook(), async (data, context) => fn(data, context || new HookContext()));
}
export function postToolCall(fn) {
    class PostToolCallFunctionHook extends PostToolCallHook {
        async run(context, data) {
            return fn(data, context);
        }
    }
    return createCallableHook(new PostToolCallFunctionHook(), async (data, context) => fn(data, context || new HookContext()));
}
export function onToolError(fn) {
    class OnToolErrorFunctionHook extends OnToolErrorHook {
        async run(context, data) {
            return fn(data, context);
        }
    }
    return createCallableHook(new OnToolErrorFunctionHook(), async (data, context) => fn(data, context || new HookContext()));
}
// --- Hook Runner ---
export class HookRunner {
    _onSessionStartHooks = [];
    _onSessionEndHooks = [];
    _preTurnHooks = [];
    _postTurnHooks = [];
    _preToolCallDecideHooks = [];
    _postToolCallHooks = [];
    _onToolErrorHooks = [];
    _onInteractionHooks = [];
    _onCompactionHooks = [];
    sessionContext;
    constructor(init) {
        this._onSessionStartHooks = init?.onSessionStartHooks || [];
        this._onSessionEndHooks = init?.onSessionEndHooks || [];
        this._preTurnHooks = init?.preTurnHooks || [];
        this._postTurnHooks = init?.postTurnHooks || [];
        this._preToolCallDecideHooks = init?.preToolCallDecideHooks || [];
        this._postToolCallHooks = init?.postToolCallHooks || [];
        this._onToolErrorHooks = init?.onToolErrorHooks || [];
        this._onInteractionHooks = init?.onInteractionHooks || [];
        this._onCompactionHooks = init?.onCompactionHooks || [];
        this.sessionContext = new SessionContext();
    }
    get hasHooks() {
        return (this._onSessionStartHooks.length > 0 ||
            this._onSessionEndHooks.length > 0 ||
            this._preTurnHooks.length > 0 ||
            this._postTurnHooks.length > 0 ||
            this._preToolCallDecideHooks.length > 0 ||
            this._postToolCallHooks.length > 0 ||
            this._onToolErrorHooks.length > 0 ||
            this._onInteractionHooks.length > 0 ||
            this._onCompactionHooks.length > 0);
    }
    get onSessionStartHooks() {
        return [...this._onSessionStartHooks];
    }
    get onSessionEndHooks() {
        return [...this._onSessionEndHooks];
    }
    get preTurnHooks() {
        return [...this._preTurnHooks];
    }
    get postTurnHooks() {
        return [...this._postTurnHooks];
    }
    get preToolCallDecideHooks() {
        return [...this._preToolCallDecideHooks];
    }
    get postToolCallHooks() {
        return [...this._postToolCallHooks];
    }
    get onToolErrorHooks() {
        return [...this._onToolErrorHooks];
    }
    get onInteractionHooks() {
        return [...this._onInteractionHooks];
    }
    get onCompactionHooks() {
        return [...this._onCompactionHooks];
    }
    registerHook(hook) {
        if (hook instanceof OnSessionStartHook) {
            this._onSessionStartHooks.push(hook);
        }
        else if (hook instanceof OnSessionEndHook) {
            this._onSessionEndHooks.push(hook);
        }
        else if (hook instanceof PreTurnHook) {
            this._preTurnHooks.push(hook);
        }
        else if (hook instanceof PostTurnHook) {
            this._postTurnHooks.push(hook);
        }
        else if (hook instanceof PreToolCallDecideHook) {
            this._preToolCallDecideHooks.push(hook);
        }
        else if (hook instanceof PostToolCallHook) {
            this._postToolCallHooks.push(hook);
        }
        else if (hook instanceof OnToolErrorHook) {
            this._onToolErrorHooks.push(hook);
        }
        else if (hook instanceof OnInteractionHook) {
            this._onInteractionHooks.push(hook);
        }
        else if (hook instanceof OnCompactionHook) {
            this._onCompactionHooks.push(hook);
        }
        else {
            throw new Error(`Unknown hook type: ${hook ? hook.constructor?.name : typeof hook}`);
        }
    }
    async dispatchSessionStart() {
        for (const hook of this._onSessionStartHooks) {
            await hook.run(this.sessionContext);
        }
    }
    async dispatchSessionEnd() {
        for (const hook of this._onSessionEndHooks) {
            await hook.run(this.sessionContext);
        }
    }
    async dispatchPreTurn(prompt) {
        const turnContext = new TurnContext(this.sessionContext);
        const normalizedPrompt = prompt === null ? '' : prompt;
        for (const hook of this._preTurnHooks) {
            const res = await hook.run(turnContext, normalizedPrompt);
            if (!res.allow) {
                return [res, turnContext];
            }
        }
        return [new HookResult(true), turnContext];
    }
    async dispatchPostTurn(turnContext, response) {
        for (const hook of this._postTurnHooks) {
            await hook.run(turnContext, response);
        }
    }
    async dispatchPreToolCall(turnContext, toolCall) {
        const opContext = new OperationContext(turnContext);
        for (const hook of this._preToolCallDecideHooks) {
            const res = await hook.run(opContext, toolCall);
            if (!res.allow) {
                return [res, toolCall, opContext];
            }
        }
        return [new HookResult(true), toolCall, opContext];
    }
    async dispatchPostToolCall(opContext, result) {
        for (const hook of this._postToolCallHooks) {
            await hook.run(opContext, result);
        }
    }
    async dispatchOnToolError(opContext, error) {
        for (const hook of this._onToolErrorHooks) {
            try {
                const res = await hook.run(opContext, error);
                if (res !== undefined && res !== null) {
                    return [new HookResult(true), res];
                }
            }
            catch (e) {
                console.error('Critical failure in OnToolErrorHook', e);
                return [new HookResult(false, `Error recovery failed: ${e.message || e}`), null];
            }
        }
        return [new HookResult(false), null];
    }
    async dispatchInteraction(turnContext, interactionSpec) {
        const opContext = new OperationContext(turnContext);
        for (const hook of this._onInteractionHooks) {
            const res = await hook.run(opContext, interactionSpec);
            if (res !== undefined && res !== null) {
                return [new HookResult(true), res, opContext];
            }
        }
        return [new HookResult(false, 'No interaction hook handled the request'), null, opContext];
    }
    async dispatchCompaction(turnContext, data) {
        const opContext = new OperationContext(turnContext);
        for (const hook of this._onCompactionHooks) {
            await hook.run(opContext, data);
        }
    }
    // --- snake_case compatibility aliases ---
    get has_hooks() {
        return this.hasHooks;
    }
    get on_session_start_hooks() {
        return this.onSessionStartHooks;
    }
    get on_session_end_hooks() {
        return this.onSessionEndHooks;
    }
    get pre_turn_hooks() {
        return this.preTurnHooks;
    }
    get post_turn_hooks() {
        return this.postTurnHooks;
    }
    get pre_tool_call_decide_hooks() {
        return this.preToolCallDecideHooks;
    }
    get post_tool_call_hooks() {
        return this.postToolCallHooks;
    }
    get on_tool_error_hooks() {
        return this.onToolErrorHooks;
    }
    get on_interaction_hooks() {
        return this.onInteractionHooks;
    }
    get on_compaction_hooks() {
        return this.onCompactionHooks;
    }
    get session_context() {
        return this.sessionContext;
    }
    register_hook(hook) {
        this.registerHook(hook);
    }
    async dispatch_session_start() {
        return this.dispatchSessionStart();
    }
    async dispatch_session_end() {
        return this.dispatchSessionEnd();
    }
    async dispatch_pre_turn(prompt) {
        return this.dispatchPreTurn(prompt);
    }
    async dispatch_post_turn(turnContext, response) {
        return this.dispatchPostTurn(turnContext, response);
    }
    async dispatch_pre_tool_call(turnContext, toolCall) {
        return this.dispatchPreToolCall(turnContext, toolCall);
    }
    async dispatch_post_tool_call(opContext, result) {
        return this.dispatchPostToolCall(opContext, result);
    }
    async dispatch_on_tool_error(opContext, error) {
        return this.dispatchOnToolError(opContext, error);
    }
    async dispatch_interaction(turnContext, interactionSpec) {
        return this.dispatchInteraction(turnContext, interactionSpec);
    }
    async dispatch_compaction(turnContext, data) {
        return this.dispatchCompaction(turnContext, data);
    }
}
// ---------------------------------------------------------------------------
// Compatibility aliases for snake_case
// ---------------------------------------------------------------------------
export const pre_turn = preTurn;
export const pre_tool_call_decide = preToolCallDecide;
export const on_interaction = onInteraction;
export const on_compaction = onCompaction;
export const on_session_start = onSessionStart;
export const on_session_end = onSessionEnd;
export const post_turn = postTurn;
export const post_tool_call = postToolCall;
export const on_tool_error = onToolError;
