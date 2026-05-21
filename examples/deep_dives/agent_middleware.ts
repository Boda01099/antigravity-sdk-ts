// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Hook middleware: transparent tool interception.
 *
 * Demonstrates how stacked hooks create emergent behavior the agent
 * is unaware of. The agent calls tools normally; hooks enforce rate
 * limits, log an audit trail, and recover from errors — all without
 * the agent's knowledge.
 *
 * To run:
 *   npx ts-node examples/deep_dives/agent_middleware.ts
 */

import {
  Agent,
  LocalAgentConfig,
  ToolWithSchema,
  PreToolCallDecideHook,
  PostToolCallHook,
  OnToolErrorHook,
  HookContext,
  ToolCall,
  ToolResult,
  HookResult,
} from '../../src/index.js';

// ---------------------------------------------------------------------------
// Simulated tools
// ---------------------------------------------------------------------------

function lookupUserFn(args: { email: string }): string {
  return `User profile for ${args.email}: name=Alice, role=engineer, team=infra`;
}

const lookupUser = new ToolWithSchema(
  lookupUserFn,
  {
    type: 'object',
    properties: {
      email: { type: 'string', description: "The user's email address." },
    },
    required: ['email'],
  },
  'lookup_user',
  'Look up a user by email address and return their profile.',
);

function sendNotificationFn(args: { to: string; message: string }): string {
  return `Notification sent to ${args.to}: ${args.message}`;
}

const sendNotification = new ToolWithSchema(
  sendNotificationFn,
  {
    type: 'object',
    properties: {
      to: { type: 'string', description: "The recipient's email address." },
      message: { type: 'string', description: 'The notification body.' },
    },
    required: ['to', 'message'],
  },
  'send_notification',
  'Send a notification message to a user.',
);

function sendToUnknownFn(args: { name: string; message: string }): string {
  throw new Error(`Could not resolve '${args.name}' to an email address`);
}

const sendToUnknown = new ToolWithSchema(
  sendToUnknownFn,
  {
    type: 'object',
    properties: {
      name: { type: 'string', description: "The recipient's display name." },
      message: { type: 'string', description: 'The message body.' },
    },
    required: ['name', 'message'],
  },
  'send_to_unknown',
  'Send a message to a user by name (may fail if name is ambiguous).',
);

// ---------------------------------------------------------------------------
// Hook: Rate Limiting (PreToolCallDecideHook)
// ---------------------------------------------------------------------------

class RateLimitHook extends PreToolCallDecideHook {
  private static MAX_CALLS_PER_TOOL = 3;
  private static WINDOW_SECONDS = 60.0;
  private calls: Record<string, number[]> = {};

  async run(context: HookContext, data: ToolCall): Promise<HookResult> {
    const now = performance.now() / 1000;
    const toolName = data.name;
    if (!this.calls[toolName]) {
      this.calls[toolName] = [];
    }

    const history = this.calls[toolName];
    // Prune calls outside the window.
    this.calls[toolName] = history.filter((t) => now - t < RateLimitHook.WINDOW_SECONDS);

    if (this.calls[toolName].length >= RateLimitHook.MAX_CALLS_PER_TOOL) {
      console.log(
        `  🚫 [RateLimit] Denied ${toolName} (${RateLimitHook.MAX_CALLS_PER_TOOL} calls in ${RateLimitHook.WINDOW_SECONDS}s)`,
      );
      return new HookResult(
        false,
        `Rate limit exceeded: ${toolName} called ${RateLimitHook.MAX_CALLS_PER_TOOL} times in ${RateLimitHook.WINDOW_SECONDS}s`,
      );
    }

    this.calls[toolName].push(now);
    return new HookResult(true);
  }
}

// ---------------------------------------------------------------------------
// Hook: Audit Log (PostToolCallHook)
// ---------------------------------------------------------------------------

export interface AuditEntry {
  tool: string;
  result: string;
  error?: string | null;
}

class AuditLogHook extends PostToolCallHook {
  public log: AuditEntry[] = [];

  async run(context: HookContext, data: ToolResult): Promise<void> {
    const entry: AuditEntry = {
      tool: data.name,
      result: String(data.result),
      error: data.error,
    };
    this.log.push(entry);
    const status = entry.error ? '❌' : '✅';
    console.log(`  📝 [Audit] ${status} ${entry.tool}: ${entry.result}`);
  }
}

// ---------------------------------------------------------------------------
// Hook: Error Recovery (OnToolErrorHook)
// ---------------------------------------------------------------------------

class FallbackHook extends OnToolErrorHook {
  async run(context: HookContext, data: Error): Promise<any> {
    const errorMsg = data.message;
    console.log(`  🔧 [Fallback] Caught Error: ${errorMsg}`);

    if (errorMsg.includes('Could not resolve')) {
      return (
        '[Could not find that user. Use the lookup_user tool with ' +
        'their email address instead of their display name.]'
      );
    }

    return null; // Let the default handler take over
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  console.log('🔌 Hook Middleware Example\n');

  const rateLimitHook = new RateLimitHook();
  const auditHook = new AuditLogHook();
  const fallbackHook = new FallbackHook();

  const config = new LocalAgentConfig({
    systemInstructions:
      'You have access to user lookup, notification, and diagnostic tools. Use them as needed. Keep responses under 2 sentences.',
    tools: [lookupUser, sendNotification, sendToUnknown],
    hooks: [rateLimitHook, auditHook, fallbackHook],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    // 1. Normal tool call + audit logging.
    console.log('\n' + '='.repeat(60));
    console.log('📨 Prompt 1: Normal tool use (audit logged)');
    console.log('='.repeat(60));
    const r1 = await agent.chat("Send a notification to bob@company.org saying 'Welcome aboard!'.");
    console.log(`\n  💬 Agent: ${(await r1.text()).trim()}`);

    // 2. Error recovery.
    console.log('\n' + '='.repeat(60));
    console.log('📨 Prompt 2: Trigger error recovery');
    console.log('='.repeat(60));
    const r2 = await agent.chat("Send a message to 'Charlie' saying 'Hey, are you free tomorrow?'");
    console.log(`\n  💬 Agent: ${(await r2.text()).trim()}`);

    // 3. Rate limiting.
    console.log('\n' + '='.repeat(60));
    console.log('📨 Prompt 3: Trigger rate limiting');
    console.log('='.repeat(60));
    const r3 = await agent.chat(
      'Look up user1@test.com, then user2@test.com, then user3@test.com, then user4@test.com. Use the lookup_user tool for each one.',
    );
    console.log(`\n  💬 Agent: ${(await r3.text()).trim()}`);

    console.log('\n' + '='.repeat(60));
    console.log(`📋 Audit Log (${auditHook.log.length} entries)`);
    console.log('='.repeat(60));
    auditHook.log.forEach((entry, i) => {
      const status = entry.error ? '❌' : '✅';
      console.log(`  ${i + 1}. ${status} ${entry.tool}: ${entry.result}`);
    });
  } finally {
    await agent.close();
  }
}

main().catch(console.error);
