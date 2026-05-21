import { HookResult, ToolCall } from '../types.js';
import { HookContext, PreToolCallDecideHook } from './hooks.js';
export type Predicate = (args: any) => boolean | Promise<boolean>;
export type AskUserHandler = (toolCall: ToolCall) => boolean | Promise<boolean>;
export declare enum Decision {
    APPROVE = "APPROVE",
    DENY = "DENY",
    ASK_USER = "ASK_USER"
}
export declare class Policy {
    tool: string;
    decision: Decision;
    when?: Predicate;
    askUser?: AskUserHandler;
    name: string;
    constructor(init: {
        tool: string;
        decision: Decision;
        when?: Predicate;
        askUser?: AskUserHandler;
        name?: string;
    });
}
export declare function allow(tool: string, options?: {
    when?: Predicate;
    name?: string;
}): Policy;
export declare function deny(tool: string, options?: {
    when?: Predicate;
    name?: string;
}): Policy;
export declare function askUser(tool: string, options: {
    handler: AskUserHandler;
    when?: Predicate;
    name?: string;
}): Policy;
export declare function allowAll(): Policy;
export declare function denyAll(): Policy;
export declare function safeDefaults(handler: AskUserHandler): Policy[];
export declare function confirmRunCommand(handler?: AskUserHandler): Policy[];
export declare function workspaceOnly(workspaces: string[]): Policy[];
export declare class PolicyDecideHook extends PreToolCallDecideHook {
    private _buckets;
    constructor(buckets: Policy[][]);
    private matchesTool;
    private evaluatePolicy;
    private apply;
    run(context: HookContext, data: ToolCall): Promise<HookResult>;
}
export declare function enforce(policies: Policy[]): PreToolCallDecideHook;
export declare const ask_user: typeof askUser;
export declare const allow_all: typeof allowAll;
export declare const deny_all: typeof denyAll;
export declare const safe_defaults: typeof safeDefaults;
export declare const confirm_run_command: typeof confirmRunCommand;
export declare const workspace_only: typeof workspaceOnly;
