// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Agent example that maintains docstrings in TypeScript/JavaScript/Python files.
 *
 * To run:
 *   npx ts-node examples/deep_dives/docstring_maintenance_agent.ts [directory] [--prompt "custom prompt"]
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
    'Audit all TypeScript files in the target directory and ensure all public' +
    ' symbols have Google-style JSDoc docstrings. Add or update docstrings as' +
    ' needed.';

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

  // Define policies: allow read, list, and edit source files within targetDir.
  function isAllowedSourceFile(toolArgs: any): boolean {
    let filePath = toolArgs.path || toolArgs.file_path || toolArgs.filePath || '';
    if (!filePath) {
      return false;
    }
    if (filePath.startsWith('file://')) {
      filePath = filePath.substring(7);
    }
    const absPath = path.resolve(filePath);
    const isSupportedExtension =
      absPath.endsWith('.ts') || absPath.endsWith('.js') || absPath.endsWith('.py');
    return isSupportedExtension && absPath.startsWith(targetDir);
  }

  const policies = [
    allow(BuiltinTools.VIEW_FILE),
    allow(BuiltinTools.LIST_DIR),
    allow(BuiltinTools.SEARCH_DIR),
    allow(BuiltinTools.FIND_FILE),
    allow(BuiltinTools.EDIT_FILE, {
      when: isAllowedSourceFile,
      name: 'allow-edit-source-only-in-target',
    }),
    deny('*', { name: 'deny-all-else' }),
  ];

  const systemInstructions =
    'You are an expert Technical Writer and Docstring Maintenance Agent for' +
    ' the Google Antigravity SDK. Your goal is to ensure that 100% of the' +
    ' public code (classes, functions, public methods) is covered by' +
    ' high-quality docstrings following the Google JavaScript/TypeScript Style' +
    ' Guide.\n\nGuidelines:\n1. **Focus**: Audit all source files in the' +
    ' target directory. Identify public symbols lacking docstrings or having' +
    ' incomplete docstrings.\n2. **Style**: Use JSDoc style for docstrings.' +
    ' Include tags like @param, @returns, and @throws where' +
    ' applicable.\n3. **Safety**: You are ONLY allowed to add or update' +
    ' docstrings. Do NOT modify any implementation code, logic, or variable' +
    ' definitions. Your edits must be strictly limited to docstring' +
    ' blocks.\n4. **Action**: Apply fixes directly to files within the' +
    ' target directory. You are ONLY allowed to edit files within the' +
    ' target directory. The target directory is: ' +
    targetDir +
    '\n5. **Branding**: Always use \'Google Antigravity SDK\' instead of' +
    ' \'Antigravity SDK\' when referring to the SDK.';

  console.log('Creating Docstring Maintenance Agent...');
  const capabilities = new CapabilitiesConfig({
    disabledTools: [
      BuiltinTools.CREATE_FILE,
      BuiltinTools.RUN_COMMAND,
      BuiltinTools.ASK_QUESTION,
      BuiltinTools.START_SUBAGENT,
      BuiltinTools.GENERATE_IMAGE,
      BuiltinTools.FINISH,
    ],
  });

  const config = new LocalAgentConfig({
    systemInstructions,
    policies,
    hooks: [new PrintToolCallHook()],
    capabilities,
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
