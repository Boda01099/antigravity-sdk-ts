// Copyright 2026 Boda
//
// Licensed under the MIT License.

/**
 * Example demonstrating native structured output from an agent.
 *
 * This example shows how to configure the agent to return a structured JSON payload
 * instead of raw conversational text.
 */

import { Agent, LocalAgentConfig, ToolWithSchema, denyAll, allow } from '../../src/index.js';

// Define the response JSON schema
const MeetingSummarySchema = {
  type: 'object',
  properties: {
    actionItems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          assignee: { type: 'string' },
          task: { type: 'string' },
          deadline: { type: 'string' },
        },
        required: ['assignee', 'task', 'deadline'],
      },
    },
  },
  required: ['actionItems'],
};

// A custom tool that retrieves unstructured text data
function fetchNotesFn(args: { meetingId: string }): string {
  if (args.meetingId === 'meeting-2026-05') {
    return (
      'Discussed launch timeline for project X. Alice agreed to update' +
      ' the textproto tests by Monday. Bob mentioned he will run the final' +
      ' E2E benchmarks tomorrow. I will push the release build once the' +
      ' tests are green.'
    );
  }
  return 'Error: Meeting notes not found.';
}

const fetchNotes = new ToolWithSchema(
  fetchNotesFn,
  {
    type: 'object',
    properties: {
      meetingId: { type: 'string' },
    },
    required: ['meetingId'],
  },
  'fetch_unstructured_meeting_notes',
  'Retrieves the raw unstructured notes for a given meeting ID.',
);

async function main(): Promise<void> {
  const config = new LocalAgentConfig({
    tools: [fetchNotes],
    responseSchema: MeetingSummarySchema,
    policies: [
      denyAll(),
      allow('fetch_unstructured_meeting_notes'),
    ],
  });

  const agent = new Agent(config);
  await agent.start();

  try {
    const prompt =
      'Use the fetch_unstructured_meeting_notes tool to retrieve notes for' +
      ' \'meeting-2026-05\' and return the meeting summary matching the schema.' +
      ' Ensure each action item includes assignee, task, and deadline.';

    console.log('\n  Sending prompt to agent...');
    const response = await agent.chat(prompt);

    console.log('\n  Extracting structured meeting action items...');
    const data = await response.structuredOutput();

    if (!data) {
      console.log('\n  Failed to extract structured summary natively.');
      console.log(`  Final Text Response: ${await response.text()}`);
      return;
    }

    console.log('\n  === Structured Meeting Action Items ===');
    for (const item of data.actionItems || []) {
      console.log(`  - Assignee: ${item.assignee}`);
      console.log(`    Task:     ${item.task}`);
      console.log(`    Deadline: ${item.deadline}\n`);
    }
  } finally {
    await agent.close();
  }
}

main().catch(console.error);
