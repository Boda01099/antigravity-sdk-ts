# Custom Tools Example

This example demonstrates how to write and register custom tools for the agent in TypeScript, including stateful tools using `ToolContext`.

## Schema Wrapper

In TypeScript/JavaScript, functions do not preserve types at runtime. To register a custom tool, use the `ToolWithSchema` wrapper:

```typescript
import { ToolWithSchema } from 'antigravity-sdk-ts';

// 1. Define the tool execution function
function lookupFruitSkuFn(args: { fruitName: string }): string {
  const skus: Record<string, string> = {
    apple: 'SKU-APP-123',
    banana: 'SKU-BAN-456',
  };
  return `SKU is ${skus[args.fruitName.toLowerCase()] || 'SKU-GEN-000'}`;
}

// 2. Wrap it with schema and metadata
const lookupFruitSku = new ToolWithSchema(
  lookupFruitSkuFn,
  {
    type: 'object',
    properties: {
      fruitName: {
        type: 'string',
        description: 'The name of the fruit to look up.',
      },
    },
    required: ['fruitName'],
  },
  'lookup_fruit_sku', // Tool name
  'Looks up the SKU for a given fruit.' // Description
);
```

## Stateful Tools with ToolContext

To maintain state across turns, write a tool that accepts the `ToolContext` as the second argument:

```typescript
import { ToolWithSchema, ToolContext } from 'antigravity-sdk-ts';

function recordFruitFn(args: { sku: string; count: number }, ctx: ToolContext): string {
  // Retrieve current state from the conversation context
  const currentCounts = ctx.getState<Record<string, number>>('fruit_counts') || {};

  // Update state
  currentCounts[args.sku] = (currentCounts[args.sku] || 0) + args.count;
  ctx.setState('fruit_counts', currentCounts);

  return `Recorded ${args.count} units. Total count is now ${currentCounts[args.sku]}.`;
}

const recordFruit = new ToolWithSchema(
  recordFruitFn,
  {
    type: 'object',
    properties: {
      sku: { type: 'string' },
      count: { type: 'integer' },
    },
    required: ['sku', 'count'],
  },
  'record_fruit',
  'Records the count of fruits.'
);
```

## Registering Custom Tools

Provide tools in the `tools` array when creating `LocalAgentConfig`:

```typescript
import { Agent, LocalAgentConfig, policy } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig({
  tools: [lookupFruitSku, recordFruit],
  policies: [
    policy.denyAll(),
    policy.allow('lookup_fruit_sku'),
    policy.allow('record_fruit'),
  ],
});

const agent = new Agent(config);
await agent.start();

try {
  const response = await agent.chat('I have 5 apples.');
  console.log(await response.text());
} finally {
  await agent.close();
}
```
