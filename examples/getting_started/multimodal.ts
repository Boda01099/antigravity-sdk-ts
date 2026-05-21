// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Multimodal example for Google Antigravity SDK.
 *
 * This example demonstrates:
 * - Multimodal input: Passing images and documents to the agent.
 * - Multimodal output: Enabling the agent to generate images.
 *
 * To run:
 *   npx ts-node examples/getting_started/multimodal.ts
 */

import * as path from 'path';
import { fileURLToPath } from 'url';
import {
  Agent,
  LocalAgentConfig,
  CapabilitiesConfig,
  BuiltinTools,
  fromFile,
} from '../../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const resourcesDir = path.join(__dirname, '..', 'resources');
const imagePath = path.join(resourcesDir, 'example_image.png');
const docPath = path.join(resourcesDir, 'sample_doc.txt');

async function main(): Promise<void> {
  const config = new LocalAgentConfig();

  // Multimodal Input: Image
  console.log('  --- Multimodal Input: Image ---');
  let agent = new Agent(config);
  await agent.start();
  try {
    const image = fromFile(imagePath);
    const prompt = 'What is in this image?';
    console.log(`  User: ${prompt}`);
    const response = await agent.chat([prompt, image]);
    console.log(`  Agent: ${await response.text()}\n`);
  } finally {
    await agent.close();
  }

  // Multimodal Input: Document
  console.log('  --- Multimodal Input: Document ---');
  agent = new Agent(config);
  await agent.start();
  try {
    const doc = fromFile(docPath);
    const prompt = 'Summarize this document';
    console.log(`  User: ${prompt}`);
    const response = await agent.chat([prompt, doc]);
    console.log(`  Agent: ${await response.text()}\n`);
  } finally {
    await agent.close();
  }

  // Multimodal Output: Image Generation
  console.log('  --- Multimodal Output: Image Generation ---');
  const genConfig = new LocalAgentConfig({
    capabilities: new CapabilitiesConfig({
      enabledTools: [BuiltinTools.GENERATE_IMAGE],
    }),
  });

  const genAgent = new Agent(genConfig);
  await genAgent.start();
  try {
    const prompt =
      "Generate an image of a futuristic city, name it 'future_city'. " +
      'Please provide the file path to the generated image.';
    console.log(`  User: ${prompt}`);
    const response = await genAgent.chat(prompt);
    console.log(`  Agent: ${await response.text()}\n`);
  } finally {
    await genAgent.close();
  }
}

main().catch(console.error);
