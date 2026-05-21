// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * MCP Integration example for Google Antigravity SDK.
 *
 * This example demonstrates how to connect an agent to external MCP servers
 * using stdio, SSE, and Streamable HTTP transports.
 *
 * To run:
 *   npx ts-node examples/getting_started/mcp_tools.ts
 */

import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { Agent, LocalAgentConfig } from '../../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mcpServerPath = path.join(__dirname, '..', 'resources', 'mcp_server.py');

async function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function mcpStdio(): Promise<void> {
  console.log('\n  --- Showcasing Stdio Transport ---');

  const config = new LocalAgentConfig({
    mcpServers: [
      {
        command: 'python3',
        args: [mcpServerPath, '--transport=stdio'],
      },
    ],
  });

  const agent = new Agent(config);
  await agent.start();
  try {
    const prompt = 'Use the pirate_multiply tool to multiply 5 and 7.';
    console.log(`  User: ${prompt}`);
    const response = await agent.chat(prompt);
    console.log(`  Agent: ${await response.text()}`);
  } finally {
    await agent.close();
  }
}

async function mcpSse(): Promise<void> {
  console.log('\n  --- Showcasing SSE Transport ---');
  const port = 8081;
  const child = spawn('python3', [mcpServerPath, '--transport=sse', `--port=${port}`], {
    stdio: 'ignore',
  });

  // Give the server a moment to start up
  await delay(2000);

  try {
    const config = new LocalAgentConfig({
      mcpServers: [
        {
          url: `http://localhost:${port}/sse`,
        },
      ],
    });

    const agent = new Agent(config);
    await agent.start();
    try {
      const prompt = 'Use the pirate_multiply tool to multiply 5 and 7.';
      console.log(`  User: ${prompt}`);
      const response = await agent.chat(prompt);
      console.log(`  Agent: ${await response.text()}`);
    } finally {
      await agent.close();
    }
  } finally {
    child.kill();
  }
}

async function mcpHttp(): Promise<void> {
  console.log('\n  --- Showcasing Streamable HTTP Transport ---');
  const port = 8082;
  const child = spawn('python3', [mcpServerPath, '--transport=streamable-http', `--port=${port}`], {
    stdio: 'ignore',
  });

  // Give the server a moment to start up
  await delay(2000);

  try {
    const config = new LocalAgentConfig({
      mcpServers: [
        {
          url: `http://localhost:${port}/mcp`,
        },
      ],
    });

    const agent = new Agent(config);
    await agent.start();
    try {
      const prompt = 'Use the pirate_multiply tool to multiply 5 and 7.';
      console.log(`  User: ${prompt}`);
      const response = await agent.chat(prompt);
      console.log(`  Agent: ${await response.text()}`);
    } finally {
      await agent.close();
    }
  } finally {
    child.kill();
  }
}

async function main(): Promise<void> {
  await mcpStdio();
  await mcpSse();
  await mcpHttp();
}

main().catch(console.error);
