// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { describe, it, expect, vi } from 'vitest';
import {
  HookResult,
  QuestionHookResult,
  AskQuestionInteractionSpec,
  ToolCall,
  ToolResult,
} from '../types.js';
import type { Content } from '../types.js';
import {
  HookContext,
  SessionContext,
  TurnContext,
  OperationContext,
  InspectHook,
  DecideHook,
  TransformHook,
  OnSessionStartHook,
  OnSessionEndHook,
  PreTurnHook,
  PostTurnHook,
  PreToolCallDecideHook,
  PostToolCallHook,
  OnToolErrorHook,
  OnInteractionHook,
  OnCompactionHook,
  preTurn,
  preToolCallDecide,
  onInteraction,
  onCompaction,
  onSessionStart,
  onSessionEnd,
  postTurn,
  postToolCall,
  onToolError,
  HookRunner,
} from './hooks.js';

describe('Hooks Base Classes and Result Types', () => {
  it('should verify HookResult default values', () => {
    const res = new HookResult();
    expect(res.allow).toBe(true);
    expect(res.message).toBe('');
  });

  it('should verify InspectHook execution', async () => {
    let called = false;
    class DummyInspectHook extends InspectHook<any> {
      override async run(context: HookContext, data: any): Promise<void> {
        called = true;
      }
    }
    const hook = new DummyInspectHook();
    await hook.run(new HookContext(), {});
    expect(called).toBe(true);
  });

  it('should verify DecideHook execution', async () => {
    class DummyDecideHook extends DecideHook<any> {
      override async run(context: HookContext, data: any): Promise<HookResult> {
        return new HookResult(false, 'denied');
      }
    }
    const hook = new DummyDecideHook();
    const res = await hook.run(new HookContext(), {});
    expect(res.allow).toBe(false);
    expect(res.message).toBe('denied');
  });

  it('should verify TransformHook execution', async () => {
    class DummyTransformHook extends TransformHook<string, string> {
      override async run(context: HookContext, data: string): Promise<string> {
        return data + '_transformed';
      }
    }
    const hook = new DummyTransformHook();
    const res = await hook.run(new HookContext(), 'test');
    expect(res).toBe('test_transformed');
  });

  it('should verify default pass implementations do not raise', async () => {
    const inspect = new InspectHook<any>();
    const decide = new DecideHook<any>();
    const transform = new TransformHook<any, any>();

    const ctx = new HookContext();
    await expect(inspect.run(ctx, {})).resolves.toBeUndefined();
    await expect(decide.run(ctx, {})).resolves.toBeInstanceOf(HookResult);
    await expect(transform.run(ctx, 'foo')).resolves.toBe('foo');
  });
});

describe('HookContext Hierarchical State and Scoping', () => {
  it('should inherit state from parent contexts', () => {
    const session = new SessionContext();
    session.set('k1', 'v1');

    const turn = new TurnContext(session);
    turn.set('k2', 'v2');

    const op = new OperationContext(turn);
    op.set('k3', 'v3');

    expect(op.get('k3')).toBe('v3');
    expect(op.get('k2')).toBe('v2');
    expect(op.get('k1')).toBe('v1');
    expect(op.get('k4', 'default')).toBe('default');

    // Children details are not visible to parents
    expect(turn.get('k3')).toBeUndefined();
    expect(session.get('k2')).toBeUndefined();
  });
});

describe('Dynamic Hook Helpers/Wrappers', () => {
  it('should verify preTurn wrapper instanceof and callability', async () => {
    const fn = vi.fn().mockImplementation(() => new HookResult(true));
    const hook = preTurn(fn);

    expect(hook).toBeInstanceOf(PreTurnHook);
    const res = await hook('my prompt');
    expect(res.allow).toBe(true);
    expect(fn).toHaveBeenCalledWith('my prompt', expect.any(HookContext));
  });

  it('should verify preToolCallDecide wrapper instanceof and callability', async () => {
    const fn = vi.fn().mockImplementation(() => new HookResult(false, 'no'));
    const hook = preToolCallDecide(fn);

    expect(hook).toBeInstanceOf(PreToolCallDecideHook);
    const tc = new ToolCall('test', {});
    const res = await hook(tc);
    expect(res.allow).toBe(false);
    expect(res.message).toBe('no');
    expect(fn).toHaveBeenCalledWith(tc, expect.any(HookContext));
  });

  it('should verify onInteraction wrapper instanceof and callability', async () => {
    const expectedRes = new QuestionHookResult([]);
    const fn = vi.fn().mockResolvedValue(expectedRes);
    const hook = onInteraction(fn);

    expect(hook).toBeInstanceOf(OnInteractionHook);
    const spec = new AskQuestionInteractionSpec([]);
    const res = await hook(spec);
    expect(res).toBe(expectedRes);
    expect(fn).toHaveBeenCalledWith(spec, expect.any(HookContext));
  });

  it('should verify onCompaction wrapper instanceof and callability', async () => {
    const fn = vi.fn();
    const hook = onCompaction(fn);

    expect(hook).toBeInstanceOf(OnCompactionHook);
    await hook({ comp: true });
    expect(fn).toHaveBeenCalledWith({ comp: true }, expect.any(HookContext));
  });

  it('should verify onSessionStart wrapper instanceof and callability', async () => {
    const fn = vi.fn();
    const hook = onSessionStart(fn);

    expect(hook).toBeInstanceOf(OnSessionStartHook);
    await hook();
    expect(fn).toHaveBeenCalledWith(expect.any(HookContext));
  });

  it('should verify onSessionEnd wrapper instanceof and callability', async () => {
    const fn = vi.fn();
    const hook = onSessionEnd(fn);

    expect(hook).toBeInstanceOf(OnSessionEndHook);
    await hook();
    expect(fn).toHaveBeenCalledWith(expect.any(HookContext));
  });

  it('should verify postTurn wrapper instanceof and callability', async () => {
    const fn = vi.fn();
    const hook = postTurn(fn);

    expect(hook).toBeInstanceOf(PostTurnHook);
    await hook('response');
    expect(fn).toHaveBeenCalledWith('response', expect.any(HookContext));
  });

  it('should verify postToolCall wrapper instanceof and callability', async () => {
    const fn = vi.fn();
    const hook = postToolCall(fn);

    expect(hook).toBeInstanceOf(PostToolCallHook);
    const tr = new ToolResult('test');
    await hook(tr);
    expect(fn).toHaveBeenCalledWith(tr, expect.any(HookContext));
  });

  it('should verify onToolError wrapper instanceof and callability', async () => {
    const fn = vi.fn().mockReturnValue('recovered');
    const hook = onToolError(fn);

    expect(hook).toBeInstanceOf(OnToolErrorHook);
    const err = new Error('boom');
    const res = await hook(err);
    expect(res).toBe('recovered');
    expect(fn).toHaveBeenCalledWith(err, expect.any(HookContext));
  });
});

describe('HookRunner Execution and Dispatching Flows', () => {
  it('should correctly report hasHooks property based on registrations', () => {
    const runner = new HookRunner();
    expect(runner.hasHooks).toBe(false);

    runner.registerHook(onSessionStart(() => {}));
    expect(runner.hasHooks).toBe(true);
  });

  it('should register all hook types correctly', () => {
    const runner = new HookRunner();
    const hStart = onSessionStart(() => {});
    const hEnd = onSessionEnd(() => {});
    const hPreTurn = preTurn(() => new HookResult());
    const hPostTurn = postTurn(() => {});
    const hPreTool = preToolCallDecide(() => new HookResult());
    const hPostTool = postToolCall(() => {});
    const hErr = onToolError(() => {});
    const hInt = onInteraction(() => new QuestionHookResult([]));
    const hComp = onCompaction(() => {});

    runner.registerHook(hStart);
    runner.registerHook(hEnd);
    runner.registerHook(hPreTurn);
    runner.registerHook(hPostTurn);
    runner.registerHook(hPreTool);
    runner.registerHook(hPostTool);
    runner.registerHook(hErr);
    runner.registerHook(hInt);
    runner.registerHook(hComp);

    expect(runner.onSessionStartHooks).toContain(hStart);
    expect(runner.onSessionEndHooks).toContain(hEnd);
    expect(runner.preTurnHooks).toContain(hPreTurn);
    expect(runner.postTurnHooks).toContain(hPostTurn);
    expect(runner.preToolCallDecideHooks).toContain(hPreTool);
    expect(runner.postToolCallHooks).toContain(hPostTool);
    expect(runner.onToolErrorHooks).toContain(hErr);
    expect(runner.onInteractionHooks).toContain(hInt);
    expect(runner.onCompactionHooks).toContain(hComp);
  });

  it('should raise an error when registering a non-hook object', () => {
    const runner = new HookRunner();
    expect(() => runner.registerHook('not-a-hook')).toThrowError('Unknown hook type');
  });

  it('should dispatch session start and end hooks', async () => {
    let startCalled = false;
    let endCalled = false;

    const runner = new HookRunner({
      onSessionStartHooks: [
        onSessionStart(() => {
          startCalled = true;
        }),
      ],
      onSessionEndHooks: [
        onSessionEnd(() => {
          endCalled = true;
        }),
      ],
    });

    await runner.dispatchSessionStart();
    await runner.dispatchSessionEnd();

    expect(startCalled).toBe(true);
    expect(endCalled).toBe(true);
  });

  it('should dispatch preTurn with allow and short-circuit on deny', async () => {
    let secondCalled = false;
    const runner = new HookRunner({
      preTurnHooks: [
        preTurn((prompt) => {
          return new HookResult(false, 'block');
        }),
        preTurn((prompt) => {
          secondCalled = true;
          return new HookResult(true);
        }),
      ],
    });

    const [res, turnCtx] = await runner.dispatchPreTurn('hello');
    expect(res.allow).toBe(false);
    expect(res.message).toBe('block');
    expect(turnCtx).toBeInstanceOf(TurnContext);
    expect(secondCalled).toBe(false);
  });

  it('should dispatch postTurn correctly', async () => {
    let captured: string | null = null;
    const runner = new HookRunner({
      postTurnHooks: [
        postTurn((resp) => {
          captured = resp;
        }),
      ],
    });

    await runner.dispatchPostTurn(new TurnContext(runner.sessionContext), 'my response');
    expect(captured).toBe('my response');
  });

  it('should dispatch preToolCall with allow and short-circuit on deny', async () => {
    let secondCalled = false;
    const runner = new HookRunner({
      preToolCallDecideHooks: [
        preToolCallDecide((tc) => new HookResult(false, 'denied tool')),
        preToolCallDecide((tc) => {
          secondCalled = true;
          return new HookResult(true);
        }),
      ],
    });

    const turnCtx = new TurnContext(runner.sessionContext);
    const tc = new ToolCall('test', {});
    const [res, , opCtx] = await runner.dispatchPreToolCall(turnCtx, tc);
    expect(res.allow).toBe(false);
    expect(res.message).toBe('denied tool');
    expect(opCtx).toBeInstanceOf(OperationContext);
    expect(secondCalled).toBe(false);
  });

  it('should dispatch postToolCall correctly', async () => {
    let captured: ToolResult | null = null;
    const runner = new HookRunner({
      postToolCallHooks: [
        postToolCall((tr) => {
          captured = tr;
        }),
      ],
    });

    const tr = new ToolResult('test');
    await runner.dispatchPostToolCall(
      new OperationContext(new TurnContext(runner.sessionContext)),
      tr,
    );
    expect(captured).toBe(tr);
  });

  it('should dispatch tool error and support recovery', async () => {
    const runner = new HookRunner({
      onToolErrorHooks: [
        onToolError((err) => {
          return 'recovered data';
        }),
      ],
    });

    const opCtx = new OperationContext(new TurnContext(runner.sessionContext));
    const [res, data] = await runner.dispatchOnToolError(opCtx, new Error('broke'));
    expect(res.allow).toBe(true);
    expect(data).toBe('recovered data');
  });

  it('should fail closed when onToolError hook throws an exception', async () => {
    const runner = new HookRunner({
      onToolErrorHooks: [
        onToolError((err) => {
          throw new Error('hook broke');
        }),
      ],
    });

    const opCtx = new OperationContext(new TurnContext(runner.sessionContext));
    const [res, data] = await runner.dispatchOnToolError(opCtx, new Error('broke'));
    expect(res.allow).toBe(false);
    expect(res.message).toContain('Error recovery failed: hook broke');
    expect(data).toBeNull();
  });

  it('should dispatch interaction and fallback if unhandled', async () => {
    const expectedRes = new QuestionHookResult([]);
    const runner1 = new HookRunner({
      onInteractionHooks: [
        onInteraction((spec) => {
          return expectedRes;
        }),
      ],
    });

    const turnCtx = new TurnContext(runner1.sessionContext);
    const spec = new AskQuestionInteractionSpec([]);
    const [res1, data1] = await runner1.dispatchInteraction(turnCtx, spec);
    expect(res1.allow).toBe(true);
    expect(data1).toBe(expectedRes);

    const runner2 = new HookRunner();
    const [res2, data2] = await runner2.dispatchInteraction(turnCtx, spec);
    expect(res2.allow).toBe(false);
    expect(res2.message).toBe('No interaction hook handled the request');
    expect(data2).toBeNull();
  });

  it('should dispatch compaction correctly', async () => {
    let captured: any = null;
    const runner = new HookRunner({
      onCompactionHooks: [
        onCompaction((data) => {
          captured = data;
        }),
      ],
    });

    const turnCtx = new TurnContext(runner.sessionContext);
    await runner.dispatchCompaction(turnCtx, { threshold: 1000 });
    expect(captured).toEqual({ threshold: 1000 });
  });
});

describe('HookRunner snake_case Parity', () => {
  it('should support all snake_case properties and getters', () => {
    const runner = new HookRunner();
    expect(runner.has_hooks).toBe(false);
    expect(runner.on_session_start_hooks).toEqual([]);
    expect(runner.on_session_end_hooks).toEqual([]);
    expect(runner.pre_turn_hooks).toEqual([]);
    expect(runner.post_turn_hooks).toEqual([]);
    expect(runner.pre_tool_call_decide_hooks).toEqual([]);
    expect(runner.post_tool_call_hooks).toEqual([]);
    expect(runner.on_tool_error_hooks).toEqual([]);
    expect(runner.on_interaction_hooks).toEqual([]);
    expect(runner.on_compaction_hooks).toEqual([]);
    expect(runner.session_context).toBe(runner.sessionContext);
  });

  it('should support register_hook and dispatch functions', async () => {
    let sessionStarted = false;
    let turnPreTurn = false;
    const runner = new HookRunner();

    runner.register_hook(
      onSessionStart(() => {
        sessionStarted = true;
      }),
    );
    runner.register_hook(
      preTurn(() => {
        turnPreTurn = true;
        return new HookResult(true);
      }),
    );

    expect(runner.has_hooks).toBe(true);

    await runner.dispatch_session_start();
    expect(sessionStarted).toBe(true);

    const [res, turnCtx] = await runner.dispatch_pre_turn('prompt');
    expect(res.allow).toBe(true);
    expect(turnPreTurn).toBe(true);
    expect(turnCtx).toBeInstanceOf(TurnContext);
  });
});
