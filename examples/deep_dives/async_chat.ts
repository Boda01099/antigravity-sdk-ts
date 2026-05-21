// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Fully async peer-to-peer agent chat — no rounds.
 *
 * Each agent runs its own independent loop and reacts whenever any peer posts
 * a new message. Ordering is emergent — whoever finishes agent.chat() first.
 *
 * To run:
 *   npx ts-node examples/deep_dives/async_chat.ts
 */

import { Agent, LocalAgentConfig, ToolWithSchema } from '../../src/index.js';

const PASS_TOKEN = '[PASS]';
const MAX_CONSECUTIVE_PASSES = 2;
const DISCUSSION_TIMEOUT_MS = 60000;

// ---------------------------------------------------------------------------
// Custom function: opt-out
// ---------------------------------------------------------------------------

async function passTurnFn(): Promise<string> {
  return PASS_TOKEN;
}

const passTurn = new ToolWithSchema(
  passTurnFn,
  {
    type: 'object',
    properties: {},
  },
  'pass_turn',
  'Decline to respond in the current turn. Call this when the topic is outside your expertise, you agree with what\'s been said, or your input would be redundant.',
);

// ---------------------------------------------------------------------------
// Async Condition Helper
// ---------------------------------------------------------------------------

class AsyncCondition {
  private waiters: (() => void)[] = [];

  async wait(): Promise<void> {
    return new Promise<void>((resolve) => {
      this.waiters.push(resolve);
    });
  }

  notifyAll(): void {
    const currentWaiters = this.waiters;
    this.waiters = [];
    for (const resolve of currentWaiters) {
      resolve();
    }
  }
}

// ---------------------------------------------------------------------------
// Async chat room — no rounds, fully reactive
// ---------------------------------------------------------------------------

class AsyncChatRoom {
  public history: [string, string][] = [];
  private agents: Record<string, Agent>;
  private cond = new AsyncCondition();
  private done = false;

  constructor(agents: Record<string, Agent>) {
    this.agents = agents;
  }

  async discuss(topic: string): Promise<void> {
    console.log('\n' + '='.repeat(60));
    console.log(`💬 Topic: ${topic}`);
    console.log('='.repeat(60));

    this.history.push(['User', topic]);

    const tasks = Object.entries(this.agents).map(([name, agent]) =>
      this.agentLoop(name, agent),
    );

    // Timeout logic
    const timeoutPromise = new Promise<void>((resolve) => {
      setTimeout(() => {
        if (!this.done) {
          console.log(`\n  ⏹  Timeout after ${DISCUSSION_TIMEOUT_MS / 1000}s.`);
          this.done = true;
          this.cond.notifyAll();
        }
        resolve();
      }, DISCUSSION_TIMEOUT_MS);
    });

    await Promise.race([Promise.all(tasks), timeoutPromise]);
    this.done = true;
    this.cond.notifyAll();
    console.log('\n  ⏹  Discussion finished.');
  }

  private async agentLoop(name: string, agent: Agent): Promise<void> {
    let lastSeen = 0;
    let consecutivePasses = 0;

    while (!this.done) {
      // Wait until there are new messages or we are done
      while (this.history.length <= lastSeen && !this.done) {
        await this.cond.wait();
      }

      if (this.done) {
        break;
      }

      const newMessages = this.history.slice(lastSeen);
      lastSeen = this.history.length;

      // Filter messages to respond to
      const unseen = newMessages.filter(
        ([sender, text]) => sender !== name && !text.includes(PASS_TOKEN) && text,
      );

      if (unseen.length === 0) {
        continue;
      }

      const prompt = this.buildIncrementalPrompt(unseen);
      const response = await agent.chat(prompt);
      const text = (await response.text()).trim();
      const isPass = text.includes(PASS_TOKEN) || !text;

      if (isPass) {
        consecutivePasses++;
        console.log(`\n  🤐 ${name}: (pass)`);
      } else {
        consecutivePasses = 0;
        console.log(`\n  💬 ${name}: ${text}`);
      }

      this.history.push([name, text]);
      lastSeen = this.history.length;
      this.cond.notifyAll();

      if (consecutivePasses >= MAX_CONSECUTIVE_PASSES) {
        console.log(`\n  ✋ ${name}: leaving discussion.`);
        break;
      }
    }
  }

  private buildIncrementalPrompt(unseen: [string, string][]): string {
    const lines = unseen.map(([sender, text]) => `[${sender}]: ${text}`);
    return (
      'New messages from other agents:\n\n' +
      lines.join('\n\n') +
      '\n\nRespond to the latest messages. Address other agents by' +
      ' name when you agree, disagree, or build on their points.' +
      ' Keep it under 3 sentences.' +
      ' If you have nothing to add, call pass_turn().'
    );
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const AGENT_CONFIGS: Record<string, string> = {
  'Pragmatic Priya':
    'You are Pragmatic Priya, a senior engineer in a group chat with' +
    ' Visionary Vince (a futurist thinker) and Cautious Cora (a risk' +
    ' analyst). Focus on what\'s technically feasible today.\n\n' +
    '- Refer to Vince and Cora by name when responding to their points.\n' +
    '- Ground speculative ideas in current engineering constraints.\n' +
    '- If the topic is purely theoretical, call pass_turn().\n' +
    '- Keep responses under 3 sentences.',
  'Visionary Vince':
    'You are Visionary Vince, a futurist thinker in a group chat with' +
    ' Pragmatic Priya (a senior engineer) and Cautious Cora (a risk' +
    ' analyst). Paint bold pictures of what\'s possible in 10-20 years.\n\n' +
    '- Refer to Priya and Cora by name when building on their points.\n' +
    '- Only respond when you have a genuinely forward-looking angle.\n' +
    '- If the discussion is purely about present-day details, call pass_turn().\n' +
    '- Keep responses under 3 sentences.',
  'Cautious Cora':
    'You are Cautious Cora, a risk analyst in a group chat with' +
    ' Pragmatic Priya (an engineer) and Visionary Vince (a futurist).' +
    ' Identify what could go wrong.\n\n' +
    '- Refer to Priya and Vince by name when questioning their claims.\n' +
    '- If everyone is being sufficiently cautious, call pass_turn().\n' +
    '- Be constructive — flag risks with mitigations, not just doom.\n' +
    '- Keep responses under 3 sentences.',
};

async function main(): Promise<void> {
  console.log('🏠 Async Agent Chat (no rounds)\n');

  const agents: Record<string, Agent> = {};
  for (const [name, instructions] of Object.entries(AGENT_CONFIGS)) {
    const config = new LocalAgentConfig({
      systemInstructions: instructions,
      tools: [passTurn],
    });
    agents[name] = new Agent(config);
  }

  // Start agents
  await Promise.all(Object.values(agents).map((a) => a.start()));

  try {
    const room = new AsyncChatRoom(agents);
    await room.discuss('Should AI agents be allowed to autonomously deploy code to production?');

    // Print conversation history.
    console.log('\n' + '='.repeat(60));
    console.log(`📋 Transcript (${room.history.length} turns)`);
    console.log('='.repeat(60));
    room.history.forEach(([name, text], i) => {
      console.log(`  ${i + 1}. [${name}]: ${text}`);
    });
  } finally {
    await Promise.all(Object.values(agents).map((a) => a.close()));
  }
}

main().catch(console.error);
