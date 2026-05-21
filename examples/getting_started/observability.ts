// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating observability features in Google Antigravity SDK.
 *
 * This example shows how to:
 * - Use hooks to create a basic audit log of tool calls.
 * - Access token usage metadata, including thinking tokens.
 *
 * To run:
 *   npx ts-node examples/getting_started/observability.ts
 */

import { Agent, LocalAgentConfig, ToolWithSchema, postToolCall } from '../../src/index.js';

// A simple tool to demonstrate tool call hooks
function getWeatherFn(args: { location: string }): string {
  return `The weather in ${args.location} is sunny.`;
}

const getWeather = new ToolWithSchema(
  getWeatherFn,
  {
    type: 'object',
    properties: {
      location: {
        type: 'string',
        description: 'The location to get weather for.',
      },
    },
    required: ['location'],
  },
  'get_weather',
  'Gets the weather for a location.',
);

// Use a hook to create a simple audit log for tool calls
const auditLogToolCall = postToolCall((data: any) => {
  console.log(`\n  [AUDIT] Tool execution completed. Result: ${JSON.stringify(data)}`);
});

async function main(): Promise<void> {
  console.log('  --- Observability Example ---\n');

  const config = new LocalAgentConfig({
    tools: [getWeather],
    hooks: [auditLogToolCall],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    const prompt = 'What is the weather in Seattle?';
    console.log(`  User: ${prompt}`);

    const response = await agent.chat(prompt);

    // Stream the response to stdout
    process.stdout.write('  Agent: ');
    for await (const chunk of response) {
      process.stdout.write(chunk);
    }
    console.log();

    // Access token usage
    const usage = agent.conversation.totalUsage;
    console.log('\n  --- Token Usage ---');
    console.log(`  Prompt tokens: ${usage.promptTokenCount}`);
    console.log(`  Output tokens: ${usage.candidatesTokenCount}`);
    console.log(`  Thinking tokens: ${usage.thoughtsTokenCount}`);
    console.log(`  Total tokens: ${usage.totalTokenCount}`);
  } finally {
    await agent.close();
  }
}

main().catch(console.error);
