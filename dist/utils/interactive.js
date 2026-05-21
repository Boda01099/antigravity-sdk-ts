// Copyright 2026 Boda
//
// Licensed under the MIT License.
import * as readline from 'readline/promises';
import { stdin as input, stdout as output } from 'process';
import { Agent } from '../agent.js';
import { ToolCall, QuestionResponse, HookResult, QuestionHookResult, AskQuestionInteractionSpec, BuiltinTools, } from '../types.js';
import { PreToolCallDecideHook, OnInteractionHook, HookContext } from '../hooks/hooks.js';
import * as policy from '../hooks/policy.js';
let rlInterface = null;
function getReadLine() {
    if (!rlInterface) {
        rlInterface = readline.createInterface({ input, output });
    }
    return rlInterface;
}
export async function asyncInput(prompt = '') {
    const rl = getReadLine();
    return new Promise((resolve, reject) => {
        const onSigInt = () => {
            reject(new Error('SIGINT'));
        };
        rl.once('SIGINT', onSigInt);
        rl.question(prompt)
            .then((answer) => {
            rl.removeListener('SIGINT', onSigInt);
            resolve(answer);
        })
            .catch((err) => {
            rl.removeListener('SIGINT', onSigInt);
            reject(err);
        });
    });
}
export const async_input = asyncInput;
export class ToolConfirmationHook extends PreToolCallDecideHook {
    async run(context, data) {
        console.log(`\nTool execution requested: ${data.name}`);
        if (data.args) {
            console.log(`Arguments: ${JSON.stringify(data.args, null, 2)}`);
        }
        try {
            const ans = await asyncInput('Allow execution? (y/n) [n]: ');
            if (ans.trim().toLowerCase() === 'y' || ans.trim().toLowerCase() === 'yes') {
                return new HookResult(true);
            }
        }
        catch (e) {
            // EOF / SIGINT
        }
        return new HookResult(false, 'User denied tool call.');
    }
}
export async function askUserHandler(tc) {
    console.log(`\nPolicy check: Tool execution requested: ${tc.name}`);
    if (tc.args) {
        console.log(`Arguments: ${JSON.stringify(tc.args, null, 2)}`);
    }
    try {
        const ans = await asyncInput('Allow execution? (y/n) [n]: ');
        return ans.trim().toLowerCase() === 'y' || ans.trim().toLowerCase() === 'yes';
    }
    catch (e) {
        return false;
    }
}
export const ask_user_handler = askUserHandler;
export class AskQuestionHook extends OnInteractionHook {
    async run(context, data) {
        const questions = data.questions || [];
        const responses = [];
        try {
            for (const q of questions) {
                console.log(`\nQuestion: ${q.question}`);
                const options = q.options || [];
                options.forEach((opt, idx) => {
                    console.log(`  ${idx + 1}. ${opt.text}`);
                });
                const ans = (await asyncInput('Response: ')).trim();
                if (!ans) {
                    responses.push(new QuestionResponse({ skipped: true }));
                    continue;
                }
                // Try to match by option number
                let matchedId;
                if (options.length > 0) {
                    try {
                        const selectedIdx = parseInt(ans, 10) - 1;
                        if (selectedIdx >= 0 && selectedIdx < options.length) {
                            matchedId = options[selectedIdx].id;
                        }
                    }
                    catch (e) { }
                    // Try to match by exact option text or ID
                    if (!matchedId) {
                        for (const opt of options) {
                            if (ans.toLowerCase() === opt.text.toLowerCase() ||
                                ans.toLowerCase() === opt.id.toLowerCase()) {
                                matchedId = opt.id;
                                break;
                            }
                        }
                    }
                }
                if (matchedId) {
                    responses.push(new QuestionResponse({ selectedOptionIds: [matchedId] }));
                }
                else {
                    responses.push(new QuestionResponse({ freeformResponse: ans }));
                }
            }
        }
        catch (e) {
            return new QuestionHookResult(responses, true);
        }
        return new QuestionHookResult(responses);
    }
}
function upgradeToInteractiveConfirmation(agent) {
    const config = agent._config;
    if (!config || !config.policies) {
        return;
    }
    const upgraded = [];
    for (const p of config.policies) {
        if (p instanceof policy.Policy &&
            p.tool === BuiltinTools.RUN_COMMAND &&
            p.decision === policy.Decision.DENY &&
            !p.when) {
            // Replace bare deny(run_command) with ask_user(run_command)
            upgraded.push(policy.askUser(BuiltinTools.RUN_COMMAND, {
                handler: askUserHandler,
                name: p.name || 'interactive_confirm',
            }));
        }
        else {
            upgraded.push(p);
        }
    }
    config.policies = upgraded;
    const newHook = policy.enforce(upgraded);
    const runner = agent._hookRunner;
    if (!runner) {
        throw new Error('Agent must be started before upgrading policies.');
    }
    const hooksList = runner._preToolCallDecideHooks;
    if (Array.isArray(hooksList)) {
        for (let i = 0; i < hooksList.length; i++) {
            if (hooksList[i] instanceof policy.PolicyDecideHook) {
                hooksList[i] = newHook;
                return;
            }
        }
        hooksList.push(newHook);
    }
}
export async function runInteractiveLoop(agent) {
    if (!agent.isStarted) {
        throw new Error("Agent session not started. Use 'async with Agent(...)' or start().");
    }
    agent.registerHook(new AskQuestionHook());
    upgradeToInteractiveConfirmation(agent);
    console.log("Starting interactive loop. Type 'exit' or 'quit' to end.");
    try {
        while (true) {
            const userInputRaw = await asyncInput('User: ');
            const userInput = userInputRaw.trim();
            if (!userInput) {
                continue;
            }
            if (userInput.toLowerCase() === 'exit' || userInput.toLowerCase() === 'quit') {
                console.log('Goodbye!');
                break;
            }
            await agent.conversation.send(userInput);
            for await (const step of agent.conversation.receiveSteps()) {
                if (step.isCompleteResponse) {
                    console.log(`Agent: ${step.content}`);
                }
            }
        }
    }
    catch (err) {
        console.log('\nGoodbye!');
    }
    finally {
        if (rlInterface) {
            rlInterface.close();
            rlInterface = null;
        }
    }
}
export const run_interactive_loop = runInteractiveLoop;
