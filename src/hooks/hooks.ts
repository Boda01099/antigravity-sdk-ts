// Copyright 2026 Boda
//
// Licensed under the MIT License.

import {
  HookResult,
  QuestionHookResult,
  AskQuestionInteractionSpec,
  ToolCall,
  ToolResult,
} from '../types.js';
import type { Content } from '../types.js';

// --- Contexts ---

export class HookContext {
  parent?: HookContext | null;
  private _store: Record<string, any> = {};

  constructor(parent?: HookContext | null) {
    this.parent = parent;
  }

  get(key: string, defaultValue?: any): any {
    if (key in this._store) {
      return this._store[key];
    }
    if (this.parent) {
      return this.parent.get(key, defaultValue);
    }
    return defaultValue;
  }

  set(key: string, value: any): void {
    this._store[key] = value;
  }
}

export class SessionContext extends HookContext {
  constructor() {
    super(null);
  }
}

export class TurnContext extends HookContext {
  constructor(sessionContext: SessionContext) {
    super(sessionContext);
  }
}

export class OperationContext extends HookContext {
  constructor(turnContext: TurnContext) {
    super(turnContext);
  }
}

// --- Base Hook Types ---

export class InspectHook<T> {
  async run(context: HookContext, data: T): Promise<void> {}
}

export class DecideHook<T> {
  async run(context: HookContext, data: T): Promise<HookResult> {
    return new HookResult(true);
  }
}

export class TransformHook<T, R> {
  async run(context: HookContext, data: T): Promise<R> {
    return data as unknown as R;
  }
}

// --- Concrete Hook Interfaces ---

export class OnSessionStartHook extends InspectHook<void> {}
export class OnSessionEndHook extends InspectHook<void> {}
export class PreTurnHook extends DecideHook<Content> {}
export class PostTurnHook extends InspectHook<string> {}
export class PreToolCallDecideHook extends DecideHook<ToolCall> {}
export class PostToolCallHook extends InspectHook<ToolResult> {}
export class OnToolErrorHook extends TransformHook<Error, any> {}
export class OnInteractionHook extends TransformHook<
  AskQuestionInteractionSpec,
  QuestionHookResult
> {}
export class OnCompactionHook extends InspectHook<any> {}

// --- Helper for Callable Hook Creation ---

function createCallableHook<T extends object, F extends Function>(
  hookInstance: T,
  callableFn: F,
): T & F {
  Object.setPrototypeOf(callableFn, Object.getPrototypeOf(hookInstance));
  Object.defineProperties(callableFn, Object.getOwnPropertyDescriptors(hookInstance));
  return callableFn as unknown as T & F;
}

// --- Higher-order wrappers ---

export function preTurn(
  fn: (data: Content, context: HookContext) => Promise<HookResult> | HookResult,
) {
  class PreTurnFunctionHook extends PreTurnHook {
    async run(context: HookContext, data: Content): Promise<HookResult> {
      return fn(data, context);
    }
  }
  return createCallableHook(
    new PreTurnFunctionHook(),
    async (data: Content, context?: HookContext) => fn(data, context || new HookContext()),
  );
}

export function preToolCallDecide(
  fn: (data: ToolCall, context: HookContext) => Promise<HookResult> | HookResult,
) {
  class PreToolCallDecideFunctionHook extends PreToolCallDecideHook {
    async run(context: HookContext, data: ToolCall): Promise<HookResult> {
      return fn(data, context);
    }
  }
  return createCallableHook(
    new PreToolCallDecideFunctionHook(),
    async (data: ToolCall, context?: HookContext) => fn(data, context || new HookContext()),
  );
}

export function onInteraction(
  fn: (
    data: AskQuestionInteractionSpec,
    context: HookContext,
  ) => Promise<QuestionHookResult> | QuestionHookResult,
) {
  class OnInteractionFunctionHook extends OnInteractionHook {
    async run(context: HookContext, data: AskQuestionInteractionSpec): Promise<QuestionHookResult> {
      return fn(data, context);
    }
  }
  return createCallableHook(
    new OnInteractionFunctionHook(),
    async (data: AskQuestionInteractionSpec, context?: HookContext) =>
      fn(data, context || new HookContext()),
  );
}

export function onCompaction(fn: (data: any, context: HookContext) => Promise<void> | void) {
  class OnCompactionFunctionHook extends OnCompactionHook {
    async run(context: HookContext, data: any): Promise<void> {
      return fn(data, context);
    }
  }
  return createCallableHook(
    new OnCompactionFunctionHook(),
    async (data: any, context?: HookContext) => fn(data, context || new HookContext()),
  );
}

export function onSessionStart(fn: (context: HookContext) => Promise<void> | void) {
  class OnSessionStartFunctionHook extends OnSessionStartHook {
    async run(context: HookContext): Promise<void> {
      return fn(context);
    }
  }
  return createCallableHook(new OnSessionStartFunctionHook(), async (context?: HookContext) =>
    fn(context || new HookContext()),
  );
}

export function onSessionEnd(fn: (context: HookContext) => Promise<void> | void) {
  class OnSessionEndFunctionHook extends OnSessionEndHook {
    async run(context: HookContext): Promise<void> {
      return fn(context);
    }
  }
  return createCallableHook(new OnSessionEndFunctionHook(), async (context?: HookContext) =>
    fn(context || new HookContext()),
  );
}

export function postTurn(fn: (data: string, context: HookContext) => Promise<void> | void) {
  class PostTurnFunctionHook extends PostTurnHook {
    async run(context: HookContext, data: string): Promise<void> {
      return fn(data, context);
    }
  }
  return createCallableHook(
    new PostTurnFunctionHook(),
    async (data: string, context?: HookContext) => fn(data, context || new HookContext()),
  );
}

export function postToolCall(fn: (data: ToolResult, context: HookContext) => Promise<void> | void) {
  class PostToolCallFunctionHook extends PostToolCallHook {
    async run(context: HookContext, data: ToolResult): Promise<void> {
      return fn(data, context);
    }
  }
  return createCallableHook(
    new PostToolCallFunctionHook(),
    async (data: ToolResult, context?: HookContext) => fn(data, context || new HookContext()),
  );
}

export function onToolError(fn: (data: Error, context: HookContext) => Promise<any> | any) {
  class OnToolErrorFunctionHook extends OnToolErrorHook {
    async run(context: HookContext, data: Error): Promise<any> {
      return fn(data, context);
    }
  }
  return createCallableHook(
    new OnToolErrorFunctionHook(),
    async (data: Error, context?: HookContext) => fn(data, context || new HookContext()),
  );
}

// --- Hook Runner ---

export class HookRunner {
  private _onSessionStartHooks: OnSessionStartHook[] = [];
  private _onSessionEndHooks: OnSessionEndHook[] = [];
  private _preTurnHooks: PreTurnHook[] = [];
  private _postTurnHooks: PostTurnHook[] = [];
  private _preToolCallDecideHooks: PreToolCallDecideHook[] = [];
  private _postToolCallHooks: PostToolCallHook[] = [];
  private _onToolErrorHooks: OnToolErrorHook[] = [];
  private _onInteractionHooks: OnInteractionHook[] = [];
  private _onCompactionHooks: OnCompactionHook[] = [];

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
  }) {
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

  get hasHooks(): boolean {
    return (
      this._onSessionStartHooks.length > 0 ||
      this._onSessionEndHooks.length > 0 ||
      this._preTurnHooks.length > 0 ||
      this._postTurnHooks.length > 0 ||
      this._preToolCallDecideHooks.length > 0 ||
      this._postToolCallHooks.length > 0 ||
      this._onToolErrorHooks.length > 0 ||
      this._onInteractionHooks.length > 0 ||
      this._onCompactionHooks.length > 0
    );
  }

  get onSessionStartHooks(): OnSessionStartHook[] {
    return [...this._onSessionStartHooks];
  }

  get onSessionEndHooks(): OnSessionEndHook[] {
    return [...this._onSessionEndHooks];
  }

  get preTurnHooks(): PreTurnHook[] {
    return [...this._preTurnHooks];
  }

  get postTurnHooks(): PostTurnHook[] {
    return [...this._postTurnHooks];
  }

  get preToolCallDecideHooks(): PreToolCallDecideHook[] {
    return [...this._preToolCallDecideHooks];
  }

  get postToolCallHooks(): PostToolCallHook[] {
    return [...this._postToolCallHooks];
  }

  get onToolErrorHooks(): OnToolErrorHook[] {
    return [...this._onToolErrorHooks];
  }

  get onInteractionHooks(): OnInteractionHook[] {
    return [...this._onInteractionHooks];
  }

  get onCompactionHooks(): OnCompactionHook[] {
    return [...this._onCompactionHooks];
  }

  registerHook(hook: any): void {
    if (hook instanceof OnSessionStartHook) {
      this._onSessionStartHooks.push(hook);
    } else if (hook instanceof OnSessionEndHook) {
      this._onSessionEndHooks.push(hook);
    } else if (hook instanceof PreTurnHook) {
      this._preTurnHooks.push(hook);
    } else if (hook instanceof PostTurnHook) {
      this._postTurnHooks.push(hook);
    } else if (hook instanceof PreToolCallDecideHook) {
      this._preToolCallDecideHooks.push(hook);
    } else if (hook instanceof PostToolCallHook) {
      this._postToolCallHooks.push(hook);
    } else if (hook instanceof OnToolErrorHook) {
      this._onToolErrorHooks.push(hook);
    } else if (hook instanceof OnInteractionHook) {
      this._onInteractionHooks.push(hook);
    } else if (hook instanceof OnCompactionHook) {
      this._onCompactionHooks.push(hook);
    } else {
      throw new Error(`Unknown hook type: ${hook ? hook.constructor?.name : typeof hook}`);
    }
  }

  async dispatchSessionStart(): Promise<void> {
    for (const hook of this._onSessionStartHooks) {
      await hook.run(this.sessionContext);
    }
  }

  async dispatchSessionEnd(): Promise<void> {
    for (const hook of this._onSessionEndHooks) {
      await hook.run(this.sessionContext);
    }
  }

  async dispatchPreTurn(prompt: Content | null): Promise<[HookResult, TurnContext]> {
    const turnContext = new TurnContext(this.sessionContext);
    const normalizedPrompt: Content = prompt === null ? '' : prompt;
    for (const hook of this._preTurnHooks) {
      const res = await hook.run(turnContext, normalizedPrompt);
      if (!res.allow) {
        return [res, turnContext];
      }
    }
    return [new HookResult(true), turnContext];
  }

  async dispatchPostTurn(turnContext: TurnContext, response: string): Promise<void> {
    for (const hook of this._postTurnHooks) {
      await hook.run(turnContext, response);
    }
  }

  async dispatchPreToolCall(
    turnContext: TurnContext,
    toolCall: ToolCall,
  ): Promise<[HookResult, ToolCall, OperationContext]> {
    const opContext = new OperationContext(turnContext);
    for (const hook of this._preToolCallDecideHooks) {
      const res = await hook.run(opContext, toolCall);
      if (!res.allow) {
        return [res, toolCall, opContext];
      }
    }
    return [new HookResult(true), toolCall, opContext];
  }

  async dispatchPostToolCall(opContext: OperationContext, result: ToolResult): Promise<void> {
    for (const hook of this._postToolCallHooks) {
      await hook.run(opContext, result);
    }
  }

  async dispatchOnToolError(opContext: OperationContext, error: Error): Promise<[HookResult, any]> {
    for (const hook of this._onToolErrorHooks) {
      try {
        const res = await hook.run(opContext, error);
        if (res !== undefined && res !== null) {
          return [new HookResult(true), res];
        }
      } catch (e: any) {
        console.error('Critical failure in OnToolErrorHook', e);
        return [new HookResult(false, `Error recovery failed: ${e.message || e}`), null];
      }
    }
    return [new HookResult(false), null];
  }

  async dispatchInteraction(
    turnContext: TurnContext,
    interactionSpec: AskQuestionInteractionSpec,
  ): Promise<[HookResult, QuestionHookResult | null, OperationContext]> {
    const opContext = new OperationContext(turnContext);
    for (const hook of this._onInteractionHooks) {
      const res = await hook.run(opContext, interactionSpec);
      if (res !== undefined && res !== null) {
        return [new HookResult(true), res, opContext];
      }
    }
    return [new HookResult(false, 'No interaction hook handled the request'), null, opContext];
  }

  async dispatchCompaction(turnContext: TurnContext, data: any): Promise<void> {
    const opContext = new OperationContext(turnContext);
    for (const hook of this._onCompactionHooks) {
      await hook.run(opContext, data);
    }
  }

  // --- snake_case compatibility aliases ---
  get has_hooks(): boolean {
    return this.hasHooks;
  }

  get on_session_start_hooks(): OnSessionStartHook[] {
    return this.onSessionStartHooks;
  }

  get on_session_end_hooks(): OnSessionEndHook[] {
    return this.onSessionEndHooks;
  }

  get pre_turn_hooks(): PreTurnHook[] {
    return this.preTurnHooks;
  }

  get post_turn_hooks(): PostTurnHook[] {
    return this.postTurnHooks;
  }

  get pre_tool_call_decide_hooks(): PreToolCallDecideHook[] {
    return this.preToolCallDecideHooks;
  }

  get post_tool_call_hooks(): PostToolCallHook[] {
    return this.postToolCallHooks;
  }

  get on_tool_error_hooks(): OnToolErrorHook[] {
    return this.onToolErrorHooks;
  }

  get on_interaction_hooks(): OnInteractionHook[] {
    return this.onInteractionHooks;
  }

  get on_compaction_hooks(): OnCompactionHook[] {
    return this.onCompactionHooks;
  }

  get session_context(): SessionContext {
    return this.sessionContext;
  }

  register_hook(hook: any): void {
    this.registerHook(hook);
  }

  async dispatch_session_start(): Promise<void> {
    return this.dispatchSessionStart();
  }

  async dispatch_session_end(): Promise<void> {
    return this.dispatchSessionEnd();
  }

  async dispatch_pre_turn(prompt: Content | null): Promise<[HookResult, TurnContext]> {
    return this.dispatchPreTurn(prompt);
  }

  async dispatch_post_turn(turnContext: TurnContext, response: string): Promise<void> {
    return this.dispatchPostTurn(turnContext, response);
  }

  async dispatch_pre_tool_call(
    turnContext: TurnContext,
    toolCall: ToolCall,
  ): Promise<[HookResult, ToolCall, OperationContext]> {
    return this.dispatchPreToolCall(turnContext, toolCall);
  }

  async dispatch_post_tool_call(opContext: OperationContext, result: ToolResult): Promise<void> {
    return this.dispatchPostToolCall(opContext, result);
  }

  async dispatch_on_tool_error(
    opContext: OperationContext,
    error: Error,
  ): Promise<[HookResult, any]> {
    return this.dispatchOnToolError(opContext, error);
  }

  async dispatch_interaction(
    turnContext: TurnContext,
    interactionSpec: AskQuestionInteractionSpec,
  ): Promise<[HookResult, QuestionHookResult | null, OperationContext]> {
    return this.dispatchInteraction(turnContext, interactionSpec);
  }

  async dispatch_compaction(turnContext: TurnContext, data: any): Promise<void> {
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
