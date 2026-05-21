import { ToolCall, ToolResult } from '../types.js';
import { ToolContext } from './toolContext.js';
/**
 * Wrapper for callables with an explicit JSON Schema.
 */
export declare class ToolWithSchema {
    fn: Function;
    inputSchema: Record<string, any>;
    name: string;
    doc?: string;
    get input_schema(): Record<string, any>;
    get __name__(): string;
    get __doc__(): string | undefined;
    constructor(fn: Function, inputSchema: Record<string, any>, name?: string, doc?: string);
    /**
     * Supports invoking the instance directly.
     */
    call(args: any, ctx?: ToolContext): any;
}
/**
 * Registry and executor for in-process JS/TS tools.
 *
 * Tools are registered by name and executed on demand. Both sync and async
 * tools are supported. Tools that declare or request a ToolContext parameter
 * receive the context automatically at execution time.
 */
export declare class ToolRunner {
    private _tools;
    private _context;
    private _contextParams;
    constructor(tools?: any[]);
    /**
     * Sets the ToolContext for injection into tools that request it.
     */
    setContext(ctx: ToolContext): void;
    set_context(ctx: ToolContext): void;
    /**
     * Registers a tool by name.
     */
    register(tool: any, name?: string): void;
    /**
     * Removes a tool by name.
     */
    unregister(name: string): void;
    /**
     * The names of all registered tools.
     */
    get toolNames(): string[];
    get tool_names(): string[];
    /**
     * Returns a copy of the registered tools dictionary.
     */
    get tools(): Record<string, any>;
    /**
     * Returns a callable with injectable params hidden from the signature.
     */
    getPublicCallable(toolName: string): any;
    get_public_callable(toolName: string): any;
    /**
     * Executes a registered tool by name.
     */
    execute(toolName: string, args?: Record<string, any>): Promise<any>;
    /**
     * Executes a batch of tool calls concurrently and returns structured results.
     */
    processToolCalls(toolCalls: ToolCall[]): Promise<ToolResult[]>;
    process_tool_calls(toolCalls: ToolCall[]): Promise<ToolResult[]>;
}
