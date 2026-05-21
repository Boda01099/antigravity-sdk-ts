import { HookResult, QuestionHookResult, AskQuestionInteractionSpec, ToolCall, ToolResult } from '../types.js';
import type { Content } from '../types.js';
export declare class HookContext {
    parent?: HookContext | null;
    private _store;
    constructor(parent?: HookContext | null);
    get(key: string, defaultValue?: any): any;
    set(key: string, value: any): void;
}
export declare class SessionContext extends HookContext {
    constructor();
}
export declare class TurnContext extends HookContext {
    constructor(sessionContext: SessionContext);
}
export declare class OperationContext extends HookContext {
    constructor(turnContext: TurnContext);
}
export declare class InspectHook<T> {
    run(context: HookContext, data: T): Promise<void>;
}
export declare class DecideHook<T> {
    run(context: HookContext, data: T): Promise<HookResult>;
}
export declare class TransformHook<T, R> {
    run(context: HookContext, data: T): Promise<R>;
}
export declare class OnSessionStartHook extends InspectHook<void> {
}
export declare class OnSessionEndHook extends InspectHook<void> {
}
export declare class PreTurnHook extends DecideHook<Content> {
}
export declare class PostTurnHook extends InspectHook<string> {
}
export declare class PreToolCallDecideHook extends DecideHook<ToolCall> {
}
export declare class PostToolCallHook extends InspectHook<ToolResult> {
}
export declare class OnToolErrorHook extends TransformHook<Error, any> {
}
export declare class OnInteractionHook extends TransformHook<AskQuestionInteractionSpec, QuestionHookResult> {
}
export declare class OnCompactionHook extends InspectHook<any> {
}
export declare function preTurn(fn: (data: Content, context: HookContext) => Promise<HookResult> | HookResult): {
    run(context: HookContext, data: Content): Promise<HookResult>;
} & ((data: Content, context?: HookContext) => Promise<HookResult>);
export declare function preToolCallDecide(fn: (data: ToolCall, context: HookContext) => Promise<HookResult> | HookResult): {
    run(context: HookContext, data: ToolCall): Promise<HookResult>;
} & ((data: ToolCall, context?: HookContext) => Promise<HookResult>);
export declare function onInteraction(fn: (data: AskQuestionInteractionSpec, context: HookContext) => Promise<QuestionHookResult> | QuestionHookResult): {
    run(context: HookContext, data: AskQuestionInteractionSpec): Promise<QuestionHookResult>;
} & ((data: AskQuestionInteractionSpec, context?: HookContext) => Promise<QuestionHookResult>);
export declare function onCompaction(fn: (data: any, context: HookContext) => Promise<void> | void): {
    run(context: HookContext, data: any): Promise<void>;
} & ((data: any, context?: HookContext) => Promise<void>);
export declare function onSessionStart(fn: (context: HookContext) => Promise<void> | void): {
    run(context: HookContext): Promise<void>;
} & ((context?: HookContext) => Promise<void>);
export declare function onSessionEnd(fn: (context: HookContext) => Promise<void> | void): {
    run(context: HookContext): Promise<void>;
} & ((context?: HookContext) => Promise<void>);
export declare function postTurn(fn: (data: string, context: HookContext) => Promise<void> | void): {
    run(context: HookContext, data: string): Promise<void>;
} & ((data: string, context?: HookContext) => Promise<void>);
export declare function postToolCall(fn: (data: ToolResult, context: HookContext) => Promise<void> | void): {
    run(context: HookContext, data: ToolResult): Promise<void>;
} & ((data: ToolResult, context?: HookContext) => Promise<void>);
export declare function onToolError(fn: (data: Error, context: HookContext) => Promise<any> | any): {
    run(context: HookContext, data: Error): Promise<any>;
} & ((data: Error, context?: HookContext) => Promise<any>);
export declare class HookRunner {
    private _onSessionStartHooks;
    private _onSessionEndHooks;
    private _preTurnHooks;
    private _postTurnHooks;
    private _preToolCallDecideHooks;
    private _postToolCallHooks;
    private _onToolErrorHooks;
    private _onInteractionHooks;
    private _onCompactionHooks;
    sessionContext: SessionContext;
    constructor(init?: {
        onSessionStartHooks?: OnSessionStartHook[];
        onSessionEndHooks?: OnSessionEndHook[];
        preTurnHooks?: PreTurnHook[];
        postTurnHooks?: PostTurnHook[];
        preToolCallDecideHooks?: PreToolCallDecideHook[];
        postToolCallHooks?: PostToolCallHook[];
        onToolErrorHooks?: OnToolErrorHook[];
        onInteractionHooks?: OnInteractionHook[];
        onCompactionHooks?: OnCompactionHook[];
    });
    get hasHooks(): boolean;
    get onSessionStartHooks(): OnSessionStartHook[];
    get onSessionEndHooks(): OnSessionEndHook[];
    get preTurnHooks(): PreTurnHook[];
    get postTurnHooks(): PostTurnHook[];
    get preToolCallDecideHooks(): PreToolCallDecideHook[];
    get postToolCallHooks(): PostToolCallHook[];
    get onToolErrorHooks(): OnToolErrorHook[];
    get onInteractionHooks(): OnInteractionHook[];
    get onCompactionHooks(): OnCompactionHook[];
    registerHook(hook: any): void;
    dispatchSessionStart(): Promise<void>;
    dispatchSessionEnd(): Promise<void>;
    dispatchPreTurn(prompt: Content | null): Promise<[HookResult, TurnContext]>;
    dispatchPostTurn(turnContext: TurnContext, response: string): Promise<void>;
    dispatchPreToolCall(turnContext: TurnContext, toolCall: ToolCall): Promise<[HookResult, ToolCall, OperationContext]>;
    dispatchPostToolCall(opContext: OperationContext, result: ToolResult): Promise<void>;
    dispatchOnToolError(opContext: OperationContext, error: Error): Promise<[HookResult, any]>;
    dispatchInteraction(turnContext: TurnContext, interactionSpec: AskQuestionInteractionSpec): Promise<[HookResult, QuestionHookResult | null, OperationContext]>;
    dispatchCompaction(turnContext: TurnContext, data: any): Promise<void>;
    get has_hooks(): boolean;
    get on_session_start_hooks(): OnSessionStartHook[];
    get on_session_end_hooks(): OnSessionEndHook[];
    get pre_turn_hooks(): PreTurnHook[];
    get post_turn_hooks(): PostTurnHook[];
    get pre_tool_call_decide_hooks(): PreToolCallDecideHook[];
    get post_tool_call_hooks(): PostToolCallHook[];
    get on_tool_error_hooks(): OnToolErrorHook[];
    get on_interaction_hooks(): OnInteractionHook[];
    get on_compaction_hooks(): OnCompactionHook[];
    get session_context(): SessionContext;
    register_hook(hook: any): void;
    dispatch_session_start(): Promise<void>;
    dispatch_session_end(): Promise<void>;
    dispatch_pre_turn(prompt: Content | null): Promise<[HookResult, TurnContext]>;
    dispatch_post_turn(turnContext: TurnContext, response: string): Promise<void>;
    dispatch_pre_tool_call(turnContext: TurnContext, toolCall: ToolCall): Promise<[HookResult, ToolCall, OperationContext]>;
    dispatch_post_tool_call(opContext: OperationContext, result: ToolResult): Promise<void>;
    dispatch_on_tool_error(opContext: OperationContext, error: Error): Promise<[HookResult, any]>;
    dispatch_interaction(turnContext: TurnContext, interactionSpec: AskQuestionInteractionSpec): Promise<[HookResult, QuestionHookResult | null, OperationContext]>;
    dispatch_compaction(turnContext: TurnContext, data: any): Promise<void>;
}
export declare const pre_turn: typeof preTurn;
export declare const pre_tool_call_decide: typeof preToolCallDecide;
export declare const on_interaction: typeof onInteraction;
export declare const on_compaction: typeof onCompaction;
export declare const on_session_start: typeof onSessionStart;
export declare const on_session_end: typeof onSessionEnd;
export declare const post_turn: typeof postTurn;
export declare const post_tool_call: typeof postToolCall;
export declare const on_tool_error: typeof onToolError;
