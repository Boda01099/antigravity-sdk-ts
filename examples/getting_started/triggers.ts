// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating background triggers in Google Antigravity SDK.
 */

import { Agent, LocalAgentConfig, TriggerContext } from '../../src/index.js';
import { every } from '../../src/index.js';

// ==============================================================================
// 1. PERIODIC TRIGGER EXAMPLE: Customer Support Ticket Queue
// ==============================================================================

let ticketCounter = 0;
let standbyActive = false;

async function pollQueueCallback(ctx: TriggerContext): Promise<void> {
  if (!standbyActive) {
    return;
  }

  ticketCounter++;

  if (ticketCounter === 2) {
    console.log('\n  [TRIGGER EVENT] Alert! New ticket detected in the queue...');
    await ctx.send(
      '[SYSTEM ALERT] New critical ticket assigned: b/98765. Title: Database Connection Leak in Prod.'
    );
  }
}

async function runPeriodicTriggerExample(): Promise<void> {
  console.log('  === Support Queue Trigger Demo ===');
  console.log('  Creating agent and starting session...');

  ticketCounter = 0;
  standbyActive = false;

  // Poll support queue every 1 second
  const queueTrigger = every(1, pollQueueCallback);

  const config = new LocalAgentConfig({
    systemInstructions:
      'You are a system operations and support assistant. You monitor a ' +
      'queue of incoming support tickets. When the user asks for updates, ' +
      'you must check and report any tickets that came in from the ' +
      'background system alert trigger.',
    triggers: [queueTrigger],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    const prompt1 = 'Your task will be to standby and simply let me know if there are any critical tickets received.';
    console.log(`\n  User: ${prompt1}`);
    const response1 = await agent.chat(prompt1);
    console.log(`  Agent: ${await response1.text()}`);

    standbyActive = true;

    console.log('\n  Sleeping for 5 seconds. A new ticket will be simulated in the background...');
    await new Promise((resolve) => setTimeout(resolve, 5000));

    const prompt2 = "I'm back. Did anything critical come in while I was working?";
    console.log(`\n  User: ${prompt2}`);
    const response2 = await agent.chat(prompt2);
    console.log(`  Agent: ${await response2.text()}`);

    console.log('\n  Ending session. Background triggers will stop automatically.');
  } finally {
    await agent.close();
  }
}

// ==============================================================================
// 2. CUSTOM TRIGGER EXAMPLE: CI/CD Webhook Alert Listener
// ==============================================================================

let webhookActive = false;

async function webhookListener(ctx: TriggerContext): Promise<void> {
  console.log('\n  [WEBHOOK TRIGGER] Custom Webhook listener started...');

  let tick = 0;
  while (!ctx.isCancelled) {
    await ctx.sleep(1000); // Sleep for 1 second

    if (!webhookActive) {
      continue;
    }

    tick++;
    if (tick === 3) {
      console.log("\n  [WEBHOOK TRIGGER] Event received: 'AppBuild-42' status FAILED.");
      await ctx.send(
        "[WEBHOOK ALERT] CI/CD Build Pipeline 'AppBuild-42' FAILED on branch 'main'. Reason: Lint errors in routes.py."
      );
    }
  }
}

async function runCustomTriggerExample(): Promise<void> {
  console.log('  === Custom Webhook Trigger Demo ===');
  console.log('  Creating agent and starting session...');

  webhookActive = false;

  const config = new LocalAgentConfig({
    systemInstructions:
      'You are a CI/CD operations assistant. You monitor pipeline status ' +
      'via an external webhook trigger. When the user asks for updates, ' +
      'you must check and report any failures that came in from the ' +
      'webhook alert trigger.',
    triggers: [webhookListener],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    const prompt1 = 'Your task will be to standby and simply let me know if there are any critical pipeline webhook alerts received.';
    console.log(`\n  User: ${prompt1}`);
    const response1 = await agent.chat(prompt1);
    console.log(`  Agent: ${await response1.text()}`);

    webhookActive = true;

    console.log('\n  Sleeping for 5 seconds. A pipeline failure will be simulated in the background...');
    await new Promise((resolve) => setTimeout(resolve, 5000));

    const prompt2 = "I'm back. Any updates on my builds?";
    console.log(`\n  User: ${prompt2}`);
    const response2 = await agent.chat(prompt2);
    console.log(`  Agent: ${await response2.text()}`);

    console.log('\n  Ending session. Background triggers will stop automatically.');
  } finally {
    await agent.close();
  }
}

async function main(): Promise<void> {
  await runPeriodicTriggerExample();
  console.log('\n' + '='.repeat(60) + '\n');
  await runCustomTriggerExample();
}

main().catch(console.error);
