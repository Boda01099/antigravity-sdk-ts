// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Agent example that maintains documentation.
 *
 * To run:
 *   npx ts-node examples/deep_dives/doc_maintenance_agent.ts [directory] [--prompt "custom prompt"]
 */

import * as path from 'path';
import {
  Agent,
  LocalAgentConfig,
  PreToolCallDecideHook,
  HookContext,
  ToolCall,
  HookResult,
  BuiltinTools,
  CapabilitiesConfig,
  allow,
  deny,
} from '../../src/index.js';

const TOOL_NAME_MAPPING: Record<string, string> = {
  [BuiltinTools.VIEW_FILE]: 'Viewing Files',
  [BuiltinTools.LIST_DIR]: 'Listing Directory',
  [BuiltinTools.SEARCH_DIR]: 'Searching Directory',
  [BuiltinTools.FIND_FILE]: 'Finding Files',
  [BuiltinTools.EDIT_FILE]: 'Editing Files',
};

class PrintToolCallHook extends PreToolCallDecideHook {
  async run(context: HookContext, data: ToolCall): Promise<HookResult> {
    const plainName = TOOL_NAME_MAPPING[data.name] || data.name;

    // Try to find a path-like argument
    let pathArg = '';
    if (data.args) {
      for (const key of ['file_path', 'path', 'directory_path', 'filePath', 'directoryPath']) {
        if (key in data.args) {
          pathArg = data.args[key];
          break;
        }
      }
    }

    if (pathArg) {
      if (pathArg.startsWith('file://')) {
        pathArg = pathArg.substring(7);
      }
      console.log(`${plainName}: ${pathArg}`);
    } else {
      console.log(`${plainName} with arguments:`, data.args);
    }

    return new HookResult(true);
  }
}

async function main(): Promise<void> {
  let targetDir = process.cwd();
  let prompt =
    'Check all documentation in the target directory and ensure it' +
    ' matches the code. Fix any discrepancies you find.';

  // Simple custom argv parsing
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--prompt' && i + 1 < args.length) {
      prompt = args[i + 1];
      i++;
    } else if (!args[i].startsWith('--')) {
      targetDir = args[i];
    }
  }

  targetDir = path.resolve(targetDir);
  console.log(`Target directory: ${targetDir}`);

  // Define policies: allow reading, list, and edit MD files only within targetDir.
  function isAllowedMdFile(toolArgs: any): boolean {
    let filePath = toolArgs.path || toolArgs.file_path || toolArgs.filePath || '';
    if (!filePath) {
      return false;
    }
    if (filePath.startsWith('file://')) {
      filePath = filePath.substring(7);
    }
    const absPath = path.resolve(filePath);
    return absPath.endsWith('.md') && absPath.startsWith(targetDir);
  }

  const policies = [
    allow(BuiltinTools.VIEW_FILE),
    allow(BuiltinTools.LIST_DIR),
    allow(BuiltinTools.SEARCH_DIR),
    allow(BuiltinTools.FIND_FILE),
    allow(BuiltinTools.EDIT_FILE, {
      when: isAllowedMdFile,
      name: 'allow-edit-md-only-in-target',
    }),
    deny('*', { name: 'deny-all-else' }),
  ];

  const systemInstructions =
    'You are an expert Technical Writer and Documentation Agent for the' +
    ' Google Antigravity SDK. Your goal is to create and maintain' +
    ' high-quality documentation surfaced to third-party' +
    ' developers.\n\nGuidelines:\n1. **Audience**: Write for external' +
    ' developers. Assume they know nothing about Google-internal' +
    ' infrastructure. Use clear, professional, and accessible language.' +
    ' Avoid internal jargon.\n2. **Focus & Coverage**: Prioritize the public' +
    ' API surface. You must ensure that 100% of the public Python code' +
    ' (classes, functions, public methods) is covered by high-quality' +
    ' documentation. This includes detailed docstrings (Google style) and' +
    ' inclusion in relevant markdown guides.\n3. **Examples**: Create and' +
    ' maintain realistic \'Hello World\' and usage examples for all featured' +
    ' capabilities. All code snippets in documentation MUST be complete,' +
    ' copy-pasteable, and verified against the actual code or unit tests. Do' +
    ' not use trivial System Instructions like \'You are a helpful' +
    ' assistant.\' in examples.\n4. **Verification**: When adding or updating' +
    ' documentation containing code snippets, verify that the snippets' +
    ' accurately reflect the current API usage by cross-referencing with' +
    ' source code and unit tests.\n5. **Terminology**: Always use \'Layer\'' +
    ' instead of \'Tier\' to refer to SDK architecture layers, and always use' +
    ' \'Google Antigravity SDK\' instead of \'Antigravity SDK\' to refer to the' +
    ' SDK.\n6. **Action**: Read the source code in the project directory and' +
    ' ensure the corresponding README.md and guide files are accurate and' +
    ' up-to-date. Apply fixes directly to .md files within the target' +
    ' directory. You are ONLY allowed to edit .md files within the target' +
    ' directory. The target directory is: ' +
    targetDir;

  console.log('Creating Doc Maintenance Agent...');
  const config = new LocalAgentConfig({
    systemInstructions,
    policies,
    hooks: [new PrintToolCallHook()],
    capabilities: new CapabilitiesConfig({
      enabledTools: [
        BuiltinTools.VIEW_FILE,
        BuiltinTools.LIST_DIR,
        BuiltinTools.SEARCH_DIR,
        BuiltinTools.FIND_FILE,
        BuiltinTools.EDIT_FILE,
      ],
    }),
    workspaces: [targetDir],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    console.log('\nStreaming agent output:');
    const response = await agent.chat(prompt);
    for await (const chunk of response) {
      process.stdout.write(chunk);
    }
    console.log();
  } finally {
    await agent.close();
  }
}

main().catch(console.error);
