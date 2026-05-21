import { Step } from '../types.js';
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
export declare function compactHistory(history: Step[], options?: CompactorOptions): Step[];
