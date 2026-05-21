// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Synchronized parallel agent chat room with opt-out.
 *
 * Three agents (Rational Rita, Creative Cal, Skeptical Sam) discuss topics
 * as equals. All agents process in parallel each round. Each can call
 * pass_turn() to stay silent.
 *
 * To run:
 *   npx ts-node examples/deep_dives/round_based_chat.ts
 */

import { Agent, LocalAgentConfig, ToolWithSchema, every, TriggerContext } from '../../src/index.js';

const PASS_TOKEN = '[PASS]';
const MAX_ROUNDS = 4;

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
  'Decline to respond in the current round. Call this when the topic is outside your expertise, you agree with what\'s been said, or your input would be redundant.',
);

// ---------------------------------------------------------------------------
// Trigger: moderator nudge after a delay
// ---------------------------------------------------------------------------

async function moderatorNudge(ctx: TriggerContext): Promise<void> {
  await ctx.send('The discussion is wrapping up. Make your final point concisely.');
}

// ---------------------------------------------------------------------------
// Chat room
// ---------------------------------------------------------------------------

class ChatRoom {
  public history: [string, string][] = [];
  private agents: Record<string, Agent>;
  private lastSeen: Record<string, number>;

  constructor(agents: Record<string, Agent>) {
    this.agents = agents;
    this.lastSeen = {};
    for (const name of Object.keys(agents)) {
      this.lastSeen[name] = 0;
    }
  }

  async discuss(topic: string): Promise<void> {
    console.log('\n' + '='.repeat(60));
    console.log(`💬 Topic: ${topic}`);
    console.log('='.repeat(60));

    this.history.push(['User', topic]);

    for (let r = 0; r < MAX_ROUNDS; r++) {
      const responses = await this.parallelRound();

      if (responses.length === 0) {
        console.log('\n  ⏹  All agents passed — discussion complete.');
        break;
      }

      for (const [name, text] of responses) {
        this.history.push([name, text]);
      }
    }
  }

  private async parallelRound(): Promise<[string, string][]> {
    const ask = async (name: string, ag: Agent): Promise<[string, string]> => {
      const unseen = this.history
        .slice(this.lastSeen[name])
        .filter(([sender]) => sender !== name);

      this.lastSeen[name] = this.history.length;
      if (unseen.length === 0) {
        return [name, ''];
      }

      const prompt = this.buildIncrementalPrompt(unseen);
      const response = await ag.chat(prompt);
      return [name, (await response.text()).trim()];
    };

    const tasks = Object.entries(this.agents).map(([name, agent]) => ask(name, agent));
    const results = await Promise.all(tasks);

    const responses: [string, string][] = [];
    for (const [name, text] of results) {
      if (text.includes(PASS_TOKEN) || !text) {
        console.log(`\n  🤐 ${name}: (pass)`);
      } else {
        console.log(`\n  💬 ${name}: ${text}`);
        responses.push([name, text]);
      }
    }

    return responses;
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
  'Rational Rita':
    'You are Rational Rita, a research specialist in a group chat with' +
    ' Creative Cal (an imaginative thinker) and Skeptical Sam (a devil\'s' +
    ' advocate). Give concise, factual answers grounded in evidence.\n\n' +
    '- Refer to Cal and Sam by name when responding to their points.\n' +
    '- Correct inaccuracies from other agents.\n' +
    '- If the topic is purely creative/opinion, call pass_turn().\n' +
    '- Keep responses under 3 sentences.',
  'Creative Cal':
    'You are Creative Cal, a creative thinker in a group chat with' +
    ' Rational Rita (a fact-driven researcher) and Skeptical Sam (a' +
    ' devil\'s advocate). Offer imaginative perspectives and metaphors.\n\n' +
    '- Refer to Rita and Sam by name when building on their points.\n' +
    '- Only respond when you have a genuinely fresh angle.\n' +
    '- If the discussion is purely factual, call pass_turn().\n' +
    '- Keep responses under 3 sentences.',
  'Skeptical Sam':
    'You are Skeptical Sam, a devil\'s advocate in a group chat with' +
    ' Rational Rita (a researcher) and Creative Cal (a creative' +
    ' thinker). Challenge assumptions and poke holes.\n\n' +
    '- Refer to Rita and Cal by name when questioning their claims.\n' +
    '- If everyone is being balanced, call pass_turn().\n' +
    '- Be constructive, not contrarian for its own sake.\n' +
    '- Keep responses under 3 sentences.',
};

async function main(): Promise<void> {
  console.log('🏠 Agent Chat Room\n');

  const agents: Record<string, Agent> = {};
  for (const [name, instructions] of Object.entries(AGENT_CONFIGS)) {
    const config = new LocalAgentConfig({
      systemInstructions: instructions,
      tools: [passTurn],
      triggers: [every(60, moderatorNudge)],
    });
    agents[name] = new Agent(config);
  }

  // Start agents
  await Promise.all(Object.values(agents).map((a) => a.start()));

  try {
    const room = new ChatRoom(agents);

    const topics = [
      'Should we colonize Mars, or focus on fixing Earth first?',
      'What\'s the most overrated programming language?',
    ];

    for (const topic of topics) {
      await room.discuss(topic);
    }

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
