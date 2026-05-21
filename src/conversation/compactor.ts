// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { Step, StepType, StepSource, StepTarget, StepStatus } from '../types.js';

export interface CompactorOptions {
  keepFirstN?: number;
  keepLastN?: number;
}

/**
 * Compacts the conversation history to keep the model's context within bounds.
 * Retains the first N steps (often containing baseline setup or system instructions)
 * and the last M steps (retaining active turn-taking context), substituting the
 * middle steps with a singular COMPACTION placeholder step.
 */
export function compactHistory(history: Step[], options: CompactorOptions = {}): Step[] {
  const keepFirstN = options.keepFirstN ?? 1;
  const keepLastN = options.keepLastN ?? 4;

  if (history.length <= keepFirstN + keepLastN + 1) {
    // History is too short to compact meaningfully.
    return history;
  }

  const firstSteps = history.slice(0, keepFirstN);
  const lastSteps = history.slice(history.length - keepLastN);

  // Compute a descriptive compaction summary
  const compactedCount = history.length - (keepFirstN + keepLastN);
  const compactionStep = new Step({
    id: `compaction:${Date.now()}`,
    stepIndex: firstSteps.length > 0 ? firstSteps[firstSteps.length - 1].stepIndex + 1 : 0,
    type: StepType.COMPACTION,
    source: StepSource.SYSTEM,
    target: StepTarget.UNSPECIFIED,
    status: StepStatus.DONE,
    content: `[System Compaction: ${compactedCount} intermediate steps compacted to conserve context token limits.]`,
    thinking: '',
  });

  // Re-index remaining steps to ensure clean sequence numbering
  const newHistory = [...firstSteps, compactionStep, ...lastSteps];
  newHistory.forEach((step, idx) => {
    step.stepIndex = idx;
  });

  return newHistory;
}
