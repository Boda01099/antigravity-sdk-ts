// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { ToolCall, ToolResult } from '../types.js';
import { ToolContext } from './toolContext.js';

/**
 * Helper to determine if a callable expects the ToolContext as its second argument.
 */
function expectsContext(fn: any): boolean {
  if (!fn) return false;

  // 1. Explicit properties on the function object itself
  if (fn.injectContext === true) return true;
  if (fn.injectContext === false) return false;

  // 2. Check function length (number of parameters).
  // If it's a tool that takes (args, ctx), its length is 2.
  if (typeof fn === 'function' && fn.length >= 2) {
    return true;
  }

  // 3. Fallback: Parse function source to see parameter names (e.g. for unminified local code)
  try {
    const fnStr = fn.toString().replace(/((\/\/.*$)|(\/\*[\s\S]*?\*\/))/gm, '');
    const paramsStr = fnStr.slice(fnStr.indexOf('(') + 1, fnStr.indexOf(')'));
    const params = paramsStr.split(',').map((s: string) => s.trim());
    if (params.includes('ctx') || params.includes('context')) {
      return true;
    }
  } catch (e) {
    // Ignore parsing errors
  }

  return false;
}

/**
 * Wrapper for callables with an explicit JSON Schema.
 */
export class ToolWithSchema {
  fn: Function;
  inputSchema: Record<string, any>;
  name: string;
  doc?: string;

  // Compatibility getters/setters for snake_case
  get input_schema(): Record<string, any> {
    return this.inputSchema;
  }

  get __name__(): string {
    return this.name;
  }

  get __doc__(): string | undefined {
    return this.doc;
  }

  constructor(fn: Function, inputSchema: Record<string, any>, name?: string, doc?: string) {
    this.fn = fn;
    this.inputSchema = inputSchema;
    this.name = name || fn.name || 'anonymous_tool';
    this.doc = doc || (fn as any).doc || (fn as any).description;
  }

  /**
   * Supports invoking the instance directly.
   */
  call(args: any, ctx?: ToolContext): any {
    return this.fn(args, ctx);
  }
}

/**
 * Registry and executor for in-process JS/TS tools.
 *
 * Tools are registered by name and executed on demand. Both sync and async
 * tools are supported. Tools that declare or request a ToolContext parameter
 * receive the context automatically at execution time.
 */
export class ToolRunner {
  private _tools: Record<string, any> = {};
  private _context: ToolContext | null = null;
  // Maps tool name -> whether it expects ToolContext injection
  private _contextParams: Record<string, boolean> = {};

  constructor(tools?: any[]) {
    if (tools) {
      for (const tool of tools) {
        this.register(tool);
      }
    }
  }

  /**
   * Sets the ToolContext for injection into tools that request it.
   */
  setContext(ctx: ToolContext): void {
    this._context = ctx;
  }

  // Compatibility alias
  set_context(ctx: ToolContext): void {
    this.setContext(ctx);
  }

  /**
   * Registers a tool by name.
   */
  register(tool: any, name?: string): void {
    let toolName = name;
    if (!toolName) {
      if (tool instanceof ToolWithSchema) {
        toolName = tool.name;
      } else {
        toolName = tool.name;
      }
    }

    if (!toolName) {
      throw new Error('Tool must have a name to be registered.');
    }

    if (this._tools[toolName]) {
      throw new Error(`Tool '${toolName}' is already registered.`);
    }

    this._tools[toolName] = tool;

    // Cache the context parameter expectation
    const targetFn = tool instanceof ToolWithSchema ? tool.fn : tool;
    if (expectsContext(targetFn)) {
      this._contextParams[toolName] = true;
    }
  }

  /**
   * Removes a tool by name.
   */
  unregister(name: string): void {
    if (!this._tools[name]) {
      throw new Error(`Tool '${name}' is not registered.`);
    }
    delete this._tools[name];
    delete this._contextParams[name];
  }

  /**
   * The names of all registered tools.
   */
  get toolNames(): string[] {
    return Object.keys(this._tools);
  }

  // Compatibility getter
  get tool_names(): string[] {
    return this.toolNames;
  }

  /**
   * Returns a copy of the registered tools dictionary.
   */
  get tools(): Record<string, any> {
    return { ...this._tools };
  }

  /**
   * Returns a callable with injectable params hidden from the signature.
   */
  getPublicCallable(toolName: string): any {
    if (!this._tools[toolName]) {
      throw new Error(`Tool '${toolName}' is not registered.`);
    }

    const tool = this._tools[toolName];
    const targetFn = tool instanceof ToolWithSchema ? tool.fn : tool;

    if (!this._contextParams[toolName]) {
      return tool;
    }

    // Return a proxy that hides context from length and calling signature
    const proxy = function (args: any) {
      return targetFn(args);
    };
    Object.defineProperty(proxy, 'name', { value: toolName, writable: false });
    return proxy;
  }

  // Compatibility alias
  get_public_callable(toolName: string): any {
    return this.getPublicCallable(toolName);
  }

  /**
   * Executes a registered tool by name.
   */
  async execute(toolName: string, args: Record<string, any> = {}): Promise<any> {
    if (!this._tools[toolName]) {
      throw new Error(`Tool '${toolName}' is not registered.`);
    }

    const tool = this._tools[toolName];
    const targetFn = tool instanceof ToolWithSchema ? tool.fn : tool;
    const isContextExpected = this._contextParams[toolName];

    let result;
    if (isContextExpected && this._context) {
      result = targetFn(args, this._context);
    } else {
      result = targetFn(args);
    }

    // Support generator and async generator functions by consuming them to completion
    if (result && typeof result === 'object') {
      if (typeof result[Symbol.iterator] === 'function' && typeof result.next === 'function') {
        const values = [];
        for (const val of result) {
          values.push(val);
        }
        return Promise.resolve(values);
      }
      if (
        typeof result[Symbol.asyncIterator] === 'function' ||
        (typeof result.next === 'function' && typeof result.then !== 'function')
      ) {
        const values = [];
        const iterator =
          typeof result[Symbol.asyncIterator] === 'function'
            ? result[Symbol.asyncIterator]()
            : result;
        while (true) {
          const nextResult = await iterator.next();
          if (nextResult.done) {
            break;
          }
          values.push(nextResult.value);
        }
        return values;
      }
    }

    return Promise.resolve(result);
  }

  /**
   * Executes a batch of tool calls concurrently and returns structured results.
   */
  async processToolCalls(toolCalls: ToolCall[]): Promise<ToolResult[]> {
    const promises = toolCalls.map(async (tc) => {
      try {
        const name = tc.name;
        if (!this._tools[name]) {
          return new ToolResult(name, {
            error: `Unknown tool: '${name}'`,
            id: tc.id,
          });
        }

        const args = tc.args || {};
        const result = await this.execute(name, args);
        return new ToolResult(name, {
          result,
          id: tc.id,
        });
      } catch (e: any) {
        return new ToolResult(tc.name, {
          error: e.message || String(e),
          exception: e instanceof Error ? e : new Error(String(e)),
          id: tc.id,
        });
      }
    });

    return Promise.all(promises);
  }

  // Compatibility alias
  async process_tool_calls(toolCalls: ToolCall[]): Promise<ToolResult[]> {
    return this.processToolCalls(toolCalls);
  }
}
