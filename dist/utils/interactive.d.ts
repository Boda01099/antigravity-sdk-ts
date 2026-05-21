import { Agent } from '../agent.js';
import { ToolCall, HookResult, QuestionHookResult, AskQuestionInteractionSpec } from '../types.js';
import { PreToolCallDecideHook, OnInteractionHook, HookContext } from '../hooks/hooks.js';
export declare function asyncInput(prompt?: string): Promise<string>;
export declare const async_input: typeof asyncInput;
export declare class ToolConfirmationHook extends PreToolCallDecideHook {
    run(context: HookContext, data: ToolCall): Promise<HookResult>;
}
export declare function askUserHandler(tc: ToolCall): Promise<boolean>;
export declare const ask_user_handler: typeof askUserHandler;
export declare class AskQuestionHook extends OnInteractionHook {
    run(context: HookContext, data: AskQuestionInteractionSpec): Promise<QuestionHookResult>;
}
export declare function runInteractiveLoop(agent: Agent): Promise<void>;
export declare const run_interactive_loop: typeof runInteractiveLoop;
