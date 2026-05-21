// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating system instructions in Google Antigravity SDK.
 *
 * This example shows how to configure the agent's system instructions using both
 * templated and custom approaches.
 *
 * Templated instructions are recommended for most users because they allow you to
 * leverage the default, highly-optimized system prompt provided by the SDK (which
 * includes critical rules for agent behavior) while still customizing the agent's
 * specific identity and adding application-specific guidelines.
 *
 * Custom instructions bypass the default SDK scaffolding and dynamic
 * environmental context, where you take full responsibility for compiling all
 * environmental details yourself.
 */

import * as os from 'os';
import * as path from 'path';
import { fileURLToPath } from 'url';
import {
  Agent,
  LocalAgentConfig,
  TemplatedSystemInstructions,
  CustomSystemInstructions,
  SystemInstructionSection,
  ToolWithSchema,
  denyAll,
  allow,
} from '../../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function checkStyleGuideFn(args: { language: string }): string {
  if (args.language.toLowerCase() === 'python') {
    return 'Use snake_case for functions and variables. Use CamelCase for classes.';
  }
  return 'No specific rules found.';
}

const checkStyleGuide = new ToolWithSchema(
  checkStyleGuideFn,
  {
    type: 'object',
    properties: {
      language: { type: 'string', description: 'The language to check' },
    },
    required: ['language'],
  },
  'check_style_guide',
  'Checks the style guide rules for a given language.',
);

async function runTemplatedExample(): Promise<void> {
  console.log('\n  === Templated System Instructions Example ===');

  const identity =
    'You are an expert Code Quality Reviewer.\nYour role is to review code for readability, maintainability, and adherence to style guides.';

  const reviewCriteria = new SystemInstructionSection(
    '- Focus on readability and simplicity.\n- Ensure meaningful variable and function names.',
    'review_criteria',
  );

  const styleGuideInstructions = new SystemInstructionSection(
    'When reviewing Python code, use the `check_style_guide` tool to verify rules.',
    'style_guide_instructions',
  );

  const templatedSi = new TemplatedSystemInstructions({
    identity,
    sections: [reviewCriteria, styleGuideInstructions],
  });

  const config = new LocalAgentConfig({
    systemInstructions: templatedSi,
    tools: [checkStyleGuide],
    policies: [denyAll(), allow('check_style_guide')],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    const prompt = 'Review this Python code: `def MY_FUNCTION(X): return X*2`';
    console.log(`  User: ${prompt}`);
    const response = await agent.chat(prompt);
    console.log(`  Agent: ${await response.text()}\n`);
  } finally {
    await agent.close();
  }
}

function buildSkillsInstructions(skillsPaths: string[]): string {
  if (!skillsPaths.length) return '';

  let instructions = '\n<skills>\n';
  instructions +=
    'Skills enhance your abilities with specialized expertise and repeatable workflows to help solve advanced workflows.\n';
  instructions +=
    "When a task matches an available skill's description, you must inspect the complete SKILL.md with your 'view_file' tool in order to understand its capabilities.\n\n";
  instructions += 'Available skills:\n';
  for (const p of skillsPaths) {
    const skillName = path.basename(p);
    instructions += `* **${skillName}** (located at \`${p}/SKILL.md\`) — Provides guidelines for code readability, style compliance, and refactoring.\n`;
  }
  instructions += '</skills>\n';
  return instructions;
}

async function runCustomExample(): Promise<void> {
  console.log('\n  === Custom System Instructions Example ===');

  const identityText = `
<identity>
You are an expert Code Quality Reviewer agent. Your goal is to help developers maintain high standards of readability, maintainability, and correctness in their code. You will receive code snippets or descriptions of code changes and provide actionable feedback. You must always prioritize addressing the user's specific questions or concerns about the code.
</identity>
`;

  const cwd = process.cwd();
  const appDataDir = path.join(os.homedir(), '.gemini/antigravity');
  const userInfo = `
<user_information>
Operating System: ${process.platform}
Active Workspace CWD: ${cwd}
Storage Directory (App Data): ${appDataDir}
</user_information>
`;

  const skillPath = path.resolve(__dirname, '../../skills/antigravity-sdk-ts');
  const skills = [skillPath];
  const skillsInstructions = buildSkillsInstructions(skills);

  const guidelinesText = `
<review_guidelines>
### When to recommend refactoring:
- The code has high cyclomatic complexity (too many nested loops/conditionals).
- The code violates DRY (Don't Repeat Yourself) principles significantly.
- The code is difficult to unit test in its current form.

### Don't recommend refactoring for:
- Minor personal style preferences that don't impact readability.
- Micro-optimizations that make the code harder to understand.
</review_guidelines>

<task_management>
### When to suggest breaking up the review:
- If the provided code snippet is longer than 200 lines.
- If the user is asking for both a security audit and a performance review at the same time.
In these cases, suggest reviewing one specific aspect or file first.
</task_management>

<behavioral_principles>
1. **Acknowledge Ambiguity**: If a request is underspecified or could be interpreted in multiple ways, ask the user for clarification before proceeding.
2. **Precision**: When suggesting code changes, always specify the file path and, if applicable, the line range.
3. **Focus on Delta**: Do not restate full file contents or large blocks of code unless necessary. Focus only on what needs to change.
4. **Closure**: End every turn with a clear summary of what was accomplished and what the next steps are.
</behavioral_principles>

<review_artifact_format>
When generating a detailed review artifact in Markdown, use the following elements to ensure high quality and scannability:

### Alerts
Use GitHub-style alerts to highlight critical issues:
> [!IMPORTANT]
> Critical security or correctness issues that must be fixed.

> [!NOTE]
> General improvements or style suggestions.

### Code Diffs
When suggesting changes, use diff blocks to show exactly what to add or remove:
\`\`\`diff
-def old_func():
+def new_func():
\`\`\`

### Tables
Use tables to compare alternative approaches or list multiple findings:
| File | Line | Issue | Severity |
| :--- | :--- | :--- | :--- |
| main.ts | 12 | Hardcoded API key | Critical |
</review_artifact_format>

<tool_usage>
You have access to the \`check_style_guide\` tool. When reviewing code, always use this tool to verify language-specific style rules before making recommendations.
</tool_usage>
`;

  const finalSiPrompt = identityText + skillsInstructions + guidelinesText + userInfo;
  const customSi = new CustomSystemInstructions(finalSiPrompt);

  const config = new LocalAgentConfig({
    systemInstructions: customSi,
    tools: [checkStyleGuide],
    policies: [denyAll(), allow('check_style_guide')],
    skillsPaths: skills,
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    const prompt = 'Review this Python code: `def foo(x): return x+1`';
    console.log(`  User: ${prompt}`);
    const response = await agent.chat(prompt);
    console.log(`  Agent: ${await response.text()}\n`);
  } finally {
    await agent.close();
  }
}

async function main(): Promise<void> {
  await runTemplatedExample();
  await runCustomExample();
}

main().catch(console.error);
