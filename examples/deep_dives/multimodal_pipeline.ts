// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Multimodal input and output with the Agent API.
 *
 * Demonstrates a generator/discriminator pipeline using two independent
 * Agent instances:
 *
 *   1. **Generator** — creates an image using the built-in generate_image
 *      tool and saves it to disk.
 *
 *   2. **Discriminator** — a completely separate Agent with no shared
 *      history. Receives only the raw image bytes (no filename) via
 *      multimodal Content input and describes what it sees.
 *
 * To run:
 *   npx ts-node examples/deep_dives/multimodal_pipeline.ts
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  Agent,
  LocalAgentConfig,
  CapabilitiesConfig,
  BuiltinTools,
  allow,
  Text,
  ToolCall,
  Image,
} from '../../src/index.js';

function header(title: string): void {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`  ${title}`);
  console.log('='.repeat(60));
}

async function streamResponse(response: any): Promise<void> {
  for await (const chunk of response.chunks()) {
    if (chunk instanceof Text) {
      process.stdout.write(chunk.text);
    } else if (chunk instanceof ToolCall) {
      console.log(`\n  [tool] ${chunk.name}(${JSON.stringify(chunk.args)})`);
    }
  }
  console.log();
}

function findGeneratedImage(name: string): string | null {
  const base = path.join(os.homedir(), '.gemini/antigravity/brain');
  if (!fs.existsSync(base) || !fs.statSync(base).isDirectory()) {
    return null;
  }

  const results: { filePath: string; mtime: number }[] = [];

  function walk(dir: string) {
    const list = fs.readdirSync(dir);
    for (const file of list) {
      const filePath = path.join(dir, file);
      const stat = fs.statSync(filePath);
      if (stat.isDirectory()) {
        walk(filePath);
      } else if (file.startsWith(name) && file.endsWith('.png')) {
        results.push({ filePath, mtime: stat.mtimeMs });
      }
    }
  }

  try {
    walk(base);
  } catch (err) {
    console.error('Error walking brain directory:', err);
  }

  if (results.length > 0) {
    results.sort((a, b) => b.mtime - a.mtime);
    return results[0].filePath;
  }

  return null;
}

async function main(): Promise<void> {
  // ----------------------------------------------------------------
  // Phase 1: Generator — create an image
  // ----------------------------------------------------------------
  header('Phase 1: Generator — creating image');

  const genConfig = new LocalAgentConfig({
    systemInstructions:
      'You are an image generation assistant. When asked to ' +
      'generate an image, use the \'generate_image\' tool. After ' +
      'the image is created, tell the user the image name and ' +
      'a one-line confirmation. Do not describe the image.',
    capabilities: new CapabilitiesConfig({
      enabledTools: [BuiltinTools.GENERATE_IMAGE],
    }),
    policies: [allow(BuiltinTools.GENERATE_IMAGE, { name: 'allow-gen' })],
  });

  const prompt =
    'Generate an image of a white and orange Birman cat sitting ' +
    'in front of a fish-shaped birthday cake with lit candles. ' +
    'Name it \'birman_birthday\'.';
  console.log(`>>> ${prompt}\n`);

  const generator = new Agent(genConfig);
  await generator.start();
  try {
    const response = await generator.chat(prompt);
    await streamResponse(response);
  } finally {
    await generator.close();
  }

  // ----------------------------------------------------------------
  // Phase 2: Discriminator — describe the generated image
  // ----------------------------------------------------------------
  header('Phase 2: Discriminator — describing image');

  const imagePath = findGeneratedImage('birman_birthday');
  if (!imagePath) {
    console.error('ERROR: Could not find generated image on disk.');
    console.error('The generate_image tool saves images as <name>_<ts>.png');
    console.error('under ~/.gemini/antigravity/brain/<conversation>/');
    return;
  }

  console.log(`  Found image: ${imagePath}`);
  console.log(`  Size: ${fs.statSync(imagePath).size.toLocaleString()} bytes`);

  const discConfig = new LocalAgentConfig({
    systemInstructions:
      'You are a visual analysis assistant. You will receive ' +
      'an image with no prior context. Describe exactly what ' +
      'you see: subject matter, colors, lighting, mood, and ' +
      'any notable details. Be specific and vivid.',
  });

  // Load raw bytes
  const imageBuffer = fs.readFileSync(imagePath);
  const image = new Image(new Uint8Array(imageBuffer), 'image/png');
  const discPrompt = ['What do you see in this image? Describe it in detail.', image];
  console.log('>>> Sending raw image bytes to fresh agent...\n');

  const discriminator = new Agent(discConfig);
  await discriminator.start();
  try {
    const response = await discriminator.chat(discPrompt);
    await streamResponse(response);
  } finally {
    await discriminator.close();
  }
}

main().catch(console.error);
