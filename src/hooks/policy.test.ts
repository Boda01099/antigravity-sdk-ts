// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { describe, it, expect, vi } from 'vitest';
import { ToolCall, HookResult, BuiltinTools, ToolResult } from '../types.js';
import { HookContext, TurnContext, HookRunner } from './hooks.js';
import {
  allow,
  deny,
  askUser,
  allowAll,
  denyAll,
  safeDefaults,
  confirmRunCommand,
  workspaceOnly,
  enforce,
  Policy,
  Decision,
} from './policy.js';

function makeToolCall(name: string, args: Record<string, any> = {}): ToolCall {
  let canonicalPath: string | undefined;
  for (const pathKey of ['path', 'file_path', 'TargetFile', 'directory_path', 'filePath']) {
    if (pathKey in args && typeof args[pathKey] === 'string') {
      canonicalPath = args[pathKey];
      break;
    }
  }
  return new ToolCall(name, args, 'tc-1', canonicalPath);
}

describe('Policy Builder Helpers', () => {
  it('allow() should produce a Policy with decision=APPROVE', () => {
    const p = allow('read_file', { name: 'allow-read' });
    expect(p.tool).toBe('read_file');
    expect(p.decision).toBe(Decision.APPROVE);
    expect(p.when).toBeUndefined();
    expect(p.askUser).toBeUndefined();
    expect(p.name).toBe('allow-read');
  });

  it('deny() should produce a Policy with decision=DENY', () => {
    const p = deny('run_command', { name: 'block-cmd' });
    expect(p.tool).toBe('run_command');
    expect(p.decision).toBe(Decision.DENY);
    expect(p.name).toBe('block-cmd');
  });

  it('askUser() should produce a Policy with decision=ASK_USER and handler', () => {
    const handler = () => true;
    const p = askUser('run_command', { handler, name: 'confirm-cmd' });
    expect(p.tool).toBe('run_command');
    expect(p.decision).toBe(Decision.ASK_USER);
    expect(p.askUser).toBe(handler);
    expect(p.name).toBe('confirm-cmd');
  });

  it('allowAll() should create a wildcard APPROVE policy', () => {
    const p = allowAll();
    expect(p.tool).toBe('*');
    expect(p.decision).toBe(Decision.APPROVE);
    expect(p.name).toBe('allow_all');
  });

  it('denyAll() should create a wildcard DENY policy', () => {
    const p = denyAll();
    expect(p.tool).toBe('*');
    expect(p.decision).toBe(Decision.DENY);
    expect(p.name).toBe('deny_all');
  });
});

describe('Policy Startup Validation', () => {
  it('enforce() should throw when ASK_USER policy is missing a handler', () => {
    const badPolicy1 = new Policy({
      tool: 'run_command',
      decision: Decision.ASK_USER,
      name: 'oops',
    });
    expect(() => enforce([badPolicy1])).toThrowError("ASK_USER policy 'oops' is missing");

    const badPolicy2 = new Policy({
      tool: 'my_tool',
      decision: Decision.ASK_USER,
    });
    expect(() => enforce([badPolicy2])).toThrowError("ASK_USER policy 'my_tool' is missing");
  });
});

describe('Policy Priority Evaluation (6 levels)', () => {
  it('Level 1 (specific deny) should override Level 6 (wildcard allow)', async () => {
    const hook = enforce([allowAll(), deny('dangerous_tool')]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('dangerous_tool'));
    expect(result.allow).toBe(false);
  });

  it('Level 1 (specific deny) should override Level 3 (specific allow)', async () => {
    const hook = enforce([allow('run_command'), deny('run_command')]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('run_command'));
    expect(result.allow).toBe(false);
  });

  it('Level 2 (specific ask) should override Level 4 (wildcard deny)', async () => {
    const hook = enforce([denyAll(), askUser('run_command', { handler: () => true })]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('run_command'));
    expect(result.allow).toBe(true);
  });

  it('Level 3 (specific allow) should override Level 4 (wildcard deny) [deny-by-default exception]', async () => {
    const hook = enforce([denyAll(), allow('read_file')]);
    const ctx = new HookContext();

    const res1 = await hook.run(ctx, makeToolCall('read_file'));
    expect(res1.allow).toBe(true);

    const res2 = await hook.run(ctx, makeToolCall('run_command'));
    expect(res2.allow).toBe(false);
  });

  it('Level 4 (wildcard deny) should block unmatched tools', async () => {
    const hook = enforce([denyAll()]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('anything'));
    expect(result.allow).toBe(false);
  });

  it('Level 5 (wildcard ask) should apply to all tools', async () => {
    const hook = enforce([askUser('*', { handler: () => false })]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('any_tool'));
    expect(result.allow).toBe(false);
  });

  it('Level 6 (wildcard allow) should allow all tools', async () => {
    const hook = enforce([allowAll()]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('any_tool'));
    expect(result.allow).toBe(true);
  });
});

describe('Policy Short-Circuit Behavior', () => {
  it('should evaluate only the first matching specific deny policy', async () => {
    let callCount = 0;
    const countingPred = () => {
      callCount++;
      return true;
    };

    const hook = enforce([
      deny('run_command', { when: countingPred, name: 'first' }),
      deny('run_command', { when: countingPred, name: 'second' }),
    ]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('run_command'));
    expect(result.allow).toBe(false);
    expect(callCount).toBe(1);
    expect(result.message).toContain('first');
  });

  it('should evaluate only the first matching specific allow policy', async () => {
    let callCount = 0;
    const countingPred = () => {
      callCount++;
      return true;
    };

    const hook = enforce([
      allow('read_file', { when: countingPred }),
      allow('read_file', { when: countingPred }),
    ]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('read_file'));
    expect(result.allow).toBe(true);
    expect(callCount).toBe(1);
  });

  it('should skip non-matching predicate and evaluate next policy', async () => {
    const hook = enforce([
      deny('run_command', { when: () => false, name: 'skip-me' }),
      deny('run_command', { when: () => true, name: 'catch-me' }),
    ]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('run_command'));
    expect(result.allow).toBe(false);
    expect(result.message).toContain('catch-me');
  });
});

describe('Predicates Evaluation', () => {
  it('should handle synchronous predicate returning true/false', async () => {
    const hook = enforce([
      deny('run_command', {
        when: (args) => args.CommandLine.startsWith('rm'),
      }),
    ]);
    const ctx = new HookContext();

    const res1 = await hook.run(ctx, makeToolCall('run_command', { CommandLine: 'rm -rf /' }));
    expect(res1.allow).toBe(false);

    const res2 = await hook.run(ctx, makeToolCall('run_command', { CommandLine: 'echo hi' }));
    expect(res2.allow).toBe(true);
  });

  it('should handle asynchronous predicate returning true/false', async () => {
    const isDangerous = async (args: any) => {
      return args.CommandLine.includes('rm');
    };

    const hook = enforce([deny('run_command', { when: isDangerous })]);
    const ctx = new HookContext();

    const res1 = await hook.run(ctx, makeToolCall('run_command', { CommandLine: 'rm -rf' }));
    expect(res1.allow).toBe(false);

    const res2 = await hook.run(ctx, makeToolCall('run_command', { CommandLine: 'echo' }));
    expect(res2.allow).toBe(true);
  });

  it('should handle parameterless predicate', async () => {
    const hook = enforce([deny('run_command', { when: () => true, name: 'no-args' })]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('run_command'));
    expect(result.allow).toBe(false);
    expect(result.message).toContain("Denied by policy 'no-args'");
  });

  it('should support proxy wrapping to expose both args and full ToolCall properties', async () => {
    const hook = enforce([
      deny('run_command', {
        when: (tc) => {
          // Verify we can access both ToolCall properties (e.g. name) AND args properties directly
          return tc.name === 'run_command' && tc.CommandLine.includes('rm');
        },
        name: 'proxy-verify',
      }),
    ]);

    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('run_command', { CommandLine: 'rm -rf' }));
    expect(result.allow).toBe(false);
    expect(result.message).toContain('proxy-verify');
  });

  it('should fail closed when predicate throws an exception', async () => {
    const hook = enforce([
      deny('run_command', {
        when: () => {
          throw new Error('boom');
        },
        name: 'broken-pred',
      }),
    ]);

    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('run_command'));
    expect(result.allow).toBe(false);
    expect(result.message).toContain('broken-pred');
    expect(result.message).toContain('boom');
  });

  it('should fail closed when allow policy predicate throws an exception', async () => {
    const hook = enforce([
      allow('run_command', {
        when: () => {
          throw new Error('boom');
        },
        name: 'broken-allow',
      }),
      allowAll(),
    ]);

    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('run_command'));
    expect(result.allow).toBe(false);
    expect(result.message).toContain('broken-allow');
    expect(result.message).toContain('boom');
  });
});

describe('ASK_USER Handler Invocation', () => {
  it('should allow tool when handler returns true', async () => {
    const hook = enforce([askUser('run_command', { handler: () => true })]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('run_command'));
    expect(result.allow).toBe(true);
  });

  it('should deny tool when handler returns false', async () => {
    const hook = enforce([askUser('run_command', { handler: () => false })]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('run_command'));
    expect(result.allow).toBe(false);
    expect(result.message).toContain('User denied');
  });

  it('should support asynchronous handler', async () => {
    const hook = enforce([
      askUser('run_command', {
        handler: async (tc) => tc.args.safe === true,
      }),
    ]);

    const ctx = new HookContext();
    const res1 = await hook.run(ctx, makeToolCall('run_command', { safe: true }));
    expect(res1.allow).toBe(true);

    const res2 = await hook.run(ctx, makeToolCall('run_command', { safe: false }));
    expect(res2.allow).toBe(false);
  });

  it('should fail closed when handler throws an exception', async () => {
    const hook = enforce([
      askUser('run_command', {
        handler: () => {
          throw new Error('handler broke');
        },
        name: 'broken-ask',
      }),
    ]);

    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('run_command'));
    expect(result.allow).toBe(false);
    expect(result.message).toContain('broken-ask');
    expect(result.message).toContain('handler broke');
  });

  it('should receive full ToolCall object in handler', async () => {
    const received: ToolCall[] = [];
    const hook = enforce([
      askUser('run_command', {
        handler: (tc) => {
          received.push(tc);
          return true;
        },
      }),
    ]);

    const ctx = new HookContext();
    const tc = makeToolCall('run_command', { CommandLine: 'echo' });
    await hook.run(ctx, tc);
    expect(received.length).toBe(1);
    expect(received[0]).toBe(tc);
  });
});

describe('Default Evaluation Behavior', () => {
  it('should allow tool call when no policy matches (open system)', async () => {
    const hook = enforce([deny('other_tool')]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('unrelated_tool'));
    expect(result.allow).toBe(true);
  });

  it('should allow all tool calls when policy list is empty', async () => {
    const hook = enforce([]);
    const ctx = new HookContext();
    const result = await hook.run(ctx, makeToolCall('any_tool'));
    expect(result.allow).toBe(true);
  });
});

describe('Convenience Presets', () => {
  it('safeDefaults() should allow read-only tools and ask for others', async () => {
    let handlerCalled = false;
    const policies = safeDefaults((tc) => {
      handlerCalled = true;
      return true;
    });

    const hook = enforce(policies);
    const ctx = new HookContext();

    for (const tool of ['list_directory', 'search_directory', 'find_file', 'view_file', 'finish']) {
      const result = await hook.run(ctx, makeToolCall(tool));
      expect(result.allow).toBe(true);
    }

    const res = await hook.run(ctx, makeToolCall('run_command'));
    expect(res.allow).toBe(true);
    expect(handlerCalled).toBe(true);
  });

  it('confirmRunCommand() should deny run_command and allow other tools by default', async () => {
    const policies = confirmRunCommand();
    const hook = enforce(policies);
    const ctx = new HookContext();

    const resCommand = await hook.run(ctx, makeToolCall('run_command'));
    expect(resCommand.allow).toBe(false);
    expect(resCommand.message).toContain('confirm_run_command');

    for (const tool of ['view_file', 'create_file', 'edit_file']) {
      const result = await hook.run(ctx, makeToolCall(tool));
      expect(result.allow).toBe(true);
    }
  });

  it('confirmRunCommand(handler) should trigger ASK_USER for run_command', async () => {
    let handlerCalled = false;
    const policies = confirmRunCommand(() => {
      handlerCalled = true;
      return true;
    });

    const hook = enforce(policies);
    const ctx = new HookContext();

    const res = await hook.run(ctx, makeToolCall('run_command'));
    expect(res.allow).toBe(true);
    expect(handlerCalled).toBe(true);
  });

  describe('workspaceOnly()', () => {
    it('should allow file tools inside workspace paths', async () => {
      const policies = workspaceOnly(['/tmp/workspace']);
      const hook = enforce(policies);
      const ctx = new HookContext();

      const res = await hook.run(
        ctx,
        makeToolCall('view_file', { path: '/tmp/workspace/foo.txt' }),
      );
      expect(res.allow).toBe(true);
    });

    it('should deny file tools outside workspace paths', async () => {
      const policies = workspaceOnly(['/tmp/workspace']);
      const hook = enforce(policies);
      const ctx = new HookContext();

      const res1 = await hook.run(ctx, makeToolCall('view_file', { path: '/etc/passwd' }));
      expect(res1.allow).toBe(false);
      expect(res1.message).toContain('workspace_only');

      const res2 = await hook.run(ctx, makeToolCall('create_file', { TargetFile: '/etc/evil.sh' }));
      expect(res2.allow).toBe(false);

      const res3 = await hook.run(ctx, makeToolCall('edit_file', { file_path: '/etc/passwd' }));
      expect(res3.allow).toBe(false);
    });

    it('should allow non-file tools even when path is outside workspace', async () => {
      const policies = workspaceOnly(['/tmp/workspace']);
      const hook = enforce(policies);
      const ctx = new HookContext();

      const res = await hook.run(ctx, makeToolCall('run_command', { path: '/etc/passwd' }));
      expect(res.allow).toBe(true);
    });

    it('should allow file tool when path arg is missing', async () => {
      const policies = workspaceOnly(['/tmp/workspace']);
      const hook = enforce(policies);
      const ctx = new HookContext();

      const res = await hook.run(ctx, makeToolCall('view_file'));
      expect(res.allow).toBe(true);
    });

    it('should support multiple workspaces', async () => {
      const policies = workspaceOnly(['/tmp/ws1', '/tmp/ws2']);
      const hook = enforce(policies);
      const ctx = new HookContext();

      const res1 = await hook.run(ctx, makeToolCall('view_file', { path: '/tmp/ws1/a.txt' }));
      expect(res1.allow).toBe(true);

      const res2 = await hook.run(ctx, makeToolCall('view_file', { path: '/tmp/ws2/b.txt' }));
      expect(res2.allow).toBe(true);
    });

    it('should prevent path prefix attack', async () => {
      const policies = workspaceOnly(['/tmp/workspace']);
      const hook = enforce(policies);
      const ctx = new HookContext();

      const res = await hook.run(
        ctx,
        makeToolCall('view_file', { path: '/tmp/workspace-evil/a.txt' }),
      );
      expect(res.allow).toBe(false);
    });

    it('should allow exact workspace path', async () => {
      const policies = workspaceOnly(['/tmp/workspace']);
      const hook = enforce(policies);
      const ctx = new HookContext();

      const res = await hook.run(ctx, makeToolCall('view_file', { path: '/tmp/workspace' }));
      expect(res.allow).toBe(true);
    });
  });
});

describe('Integration with HookRunner', () => {
  it('should successfully enforce policies when dispatched through HookRunner', async () => {
    const hook = enforce([denyAll(), allow('read_file')]);
    const runner = new HookRunner({ preToolCallDecideHooks: [hook] });
    const turnCtx = new TurnContext(runner.sessionContext);

    const [res1] = await runner.dispatchPreToolCall(turnCtx, makeToolCall('read_file'));
    expect(res1.allow).toBe(true);

    const [res2] = await runner.dispatchPreToolCall(turnCtx, makeToolCall('run_command'));
    expect(res2.allow).toBe(false);
  });
});
