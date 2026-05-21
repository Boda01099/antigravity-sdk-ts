// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating custom tools and stateful tools with ToolContext.
 *
 * This example shows:
 * 1. How to define a custom tool with schema.
 * 2. How to define a stateful tool using ToolContext to maintain state across turns.
 */

import { Agent, LocalAgentConfig, ToolWithSchema, ToolContext, denyAll, allow } from '../../src/index.js';

// 1. Define a simple tool function
function lookupFruitSkuFn(args: { fruitName: string }): string {
  const skus: Record<string, string> = {
    apple: 'SKU-APP-123',
    banana: 'SKU-BAN-456',
    orange: 'SKU-ORA-789',
  };
  let name = args.fruitName.toLowerCase();
  if (name.endsWith('s') && !skus[name]) {
    name = name.slice(0, -1);
  }
  const sku = skus[name] || 'SKU-GEN-000';
  return `SKU for ${args.fruitName} is ${sku}. Order ID for restocking: ORD-${sku}-NEW`;
}

// 1b. Wrap it in a ToolWithSchema to expose description & arguments schema to the agent
const lookupFruitSku = new ToolWithSchema(
  lookupFruitSkuFn,
  {
    type: 'object',
    properties: {
      fruitName: {
        type: 'string',
        description: 'The name of the fruit to lookup.',
      },
    },
    required: ['fruitName'],
  },
  'lookup_fruit_sku',
  'Looks up the SKU for a given fruit.',
);

// 2. Define a stateful tool function
function recordFruitFn(args: { sku: string; count: number }, ctx: ToolContext): string {
  // Retrieve current state or initialize if not present
  const currentCounts = ctx.getState<Record<string, number>>('fruit_counts') || {};

  // Update state
  currentCounts[args.sku] = (currentCounts[args.sku] || 0) + args.count;
  ctx.setState('fruit_counts', currentCounts);

  const total = currentCounts[args.sku];
  return `Recorded ${args.count} units for ${args.sku}. Total count is now ${total}.`;
}

// 2b. Wrap in ToolWithSchema and ensure we tag it so it knows to expect ToolContext
const recordFruit = new ToolWithSchema(
  recordFruitFn,
  {
    type: 'object',
    properties: {
      sku: {
        type: 'string',
        description: 'The SKU of the fruit.',
      },
      count: {
        type: 'integer',
        description: 'The number of fruits to record.',
      },
    },
    required: ['sku', 'count'],
  },
  'record_fruit',
  'Records the count of fruits by SKU.',
);

async function main(): Promise<void> {
  const config = new LocalAgentConfig({
    tools: [lookupFruitSku, recordFruit],
    systemInstructions:
      'You keep track of fruit inventory. To record fruits, you MUST first look up the fruit\'s SKU using lookup_fruit_sku, and then use that SKU with record_fruit.',
    policies: [
      denyAll(),
      allow('lookup_fruit_sku'),
      allow('record_fruit'),
    ],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    console.log('  === Custom Tools Demo ===');

    // Test simple tool
    const prompt1 = 'What is the SKU for apples? We need to order more.';
    console.log(`\n  User: ${prompt1}`);
    const response1 = await agent.chat(prompt1);
    console.log(`  Agent: ${await response1.text()}`);

    // Test stateful tool
    console.log('\n  === Stateful Tool (Fruit Counter) Demo ===');

    const turns = [
      'I have 5 apples.',
      'And I just got 3 bananas.',
      'Oh, and another 2 apples.',
    ];

    for (const userInput of turns) {
      console.log(`\n  User: ${userInput}`);
      const response = await agent.chat(userInput);
      console.log(`  Agent: ${await response.text()}`);
    }
  } finally {
    await agent.close();
  }
}

main().catch(console.error);
