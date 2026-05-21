# Persona Configuration Guide

This guide describes how to configure agent personas and system instructions in the Google Antigravity SDK for TypeScript.

## Custom System Instructions

Pass a simple string for system instructions in `LocalAgentConfig`:

```typescript
import { Agent, LocalAgentConfig } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig({
  systemInstructions: 'You are an expert copywriter. Keep responses brief and punchy.',
});

const agent = new Agent(config);
// Use agent
```

## Templated System Instructions (Advanced)

If you want to modularize system instructions, you can construct a `TemplatedSystemInstructions` object containing multiple sections:

```typescript
import {
  Agent,
  LocalAgentConfig,
  TemplatedSystemInstructions,
  SystemInstructionSection,
} from 'antigravity-sdk-ts';

const instructions = new TemplatedSystemInstructions({
  identity: 'You are code-reviewer-agent.',
  sections: [
    new SystemInstructionSection(
      'Always check for memory leaks and path traversals.',
      'security_checks'
    ),
    new SystemInstructionSection(
      'Encourage clean TypeScript patterns and modern ESM syntax.',
      'style_guidelines'
    ),
  ],
});

const config = new LocalAgentConfig({
  systemInstructions: instructions,
});
```

Using sections helps organize instructions, making it easier to maintain and update complex agent personas over time.
