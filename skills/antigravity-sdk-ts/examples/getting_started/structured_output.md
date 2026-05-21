# Structured Output Guide

This guide shows how to configure the agent to output formatted data (JSON conforming to a schema) for robust downstream consumption.

## Configuration

Pass a JSON Schema object to `responseSchema` in the `LocalAgentConfig` options:

```typescript
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

// 1. Define the target output schema
const TaskSchema = {
  type: 'object',
  properties: {
    tasks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          priority: { type: 'string', enum: ['high', 'medium', 'low'] },
          dueDate: { type: 'string' },
        },
        required: ['title', 'priority'],
      },
    },
  },
  required: ['tasks'],
};

const config = new LocalAgentConfig({
  responseSchema: TaskSchema,
});

const agent = new Agent(config);
await agent.start();

try {
  const response = await agent.chat('Extract the todo list from these notes: "Need to deploy the server today, it is high priority. Also check logs by Friday (medium priority)."');
  
  // 2. Retrieve the parsed structured object directly from the response
  const structuredData = await response.structuredOutput();
  console.log(JSON.stringify(structuredData, null, 2));
} finally {
  await agent.close();
}
```

By specifying `responseSchema`, the underlying Gemini model is forced to output JSON matching the exact schema definition, allowing for reliable API integration and programmatic parsing.
