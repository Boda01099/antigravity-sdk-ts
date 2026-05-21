// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating end-to-end interactive flow in Google Antigravity SDK.
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { Agent, LocalAgentConfig, ToolWithSchema, McpStdioServer } from '../../src/index.js';
import { askUser, askUserHandler, AskQuestionHook } from '../../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Custom tool function
function readFileUpsideDownFn(args: { path: string }): string {
  try {
    const content = fs.readFileSync(args.path, 'utf8');
    const lines = content.split('\n');
    return lines.reverse().join('\n');
  } catch (err: any) {
    return `Error reading file: ${err.message}`;
  }
}

const readFileUpsideDown = new ToolWithSchema(
  readFileUpsideDownFn,
  {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path of the file to read.',
      },
    },
    required: ['path'],
  },
  'read_file_upside_down',
  'Reads the file at the given path and returns its content with lines inverted.',
);

async function main(): Promise<void> {
  const mcpServerPath = path.join(__dirname, '..', 'resources', 'mcp_server.py');

  const mcpServer = new McpStdioServer({
    command: 'python3',
    args: [mcpServerPath, '--transport=stdio'],
  });

  const config = new LocalAgentConfig({
    tools: [readFileUpsideDown],
    mcpServers: [mcpServer],
    policies: [
      // Ask user confirmation for all tool execution requests
      askUser('*', { handler: askUserHandler }),
    ],
    hooks: [
      new AskQuestionHook(),
    ],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    console.log('\nGoogle Antigravity SDK — Interactive CLI Demo');
    console.log('Type your message and press Enter • Type "exit" or "quit" to end\n');

    // Run the built-in interactive console loop
    const { runInteractiveLoop } = await import('../../src/utils/interactive.js');
    await runInteractiveLoop(agent);
  } finally {
    await agent.close();
  }
}

main().catch(console.error);
