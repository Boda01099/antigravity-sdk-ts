// Copyright 2026 Boda
//
// Licensed under the MIT License.
import * as fs from 'fs';
import * as path from 'path';
import { _read_file_safely } from './utils/files.js';
export const DEFAULT_MODEL = 'gemini-3.5-flash';
export const DEFAULT_IMAGE_GENERATION_MODEL = 'gemini-3.1-flash-image-preview';
// =============================================================================
// Config types
// =============================================================================
export var ThinkingLevel;
(function (ThinkingLevel) {
    ThinkingLevel["MINIMAL"] = "minimal";
    ThinkingLevel["LOW"] = "low";
    ThinkingLevel["MEDIUM"] = "medium";
    ThinkingLevel["HIGH"] = "high";
})(ThinkingLevel || (ThinkingLevel = {}));
export class GenerationConfig {
    thinkingLevel;
    constructor(init) {
        this.thinkingLevel = init?.thinkingLevel;
    }
}
export class ModelEntry {
    name;
    apiKey;
    generation;
    constructor(name, init) {
        this.name = name;
        this.apiKey = init?.apiKey;
        this.generation = init?.generation ?? new GenerationConfig();
    }
}
export function coerceModelEntry(v) {
    if (typeof v === 'string') {
        return new ModelEntry(v);
    }
    return v;
}
export class ModelConfig {
    default;
    imageGeneration;
    constructor(init) {
        this.default = init?.default ? coerceModelEntry(init.default) : new ModelEntry(DEFAULT_MODEL);
        this.imageGeneration = init?.imageGeneration
            ? coerceModelEntry(init.imageGeneration)
            : new ModelEntry(DEFAULT_IMAGE_GENERATION_MODEL);
    }
}
export class GeminiConfig {
    apiKey;
    models;
    constructor(init) {
        this.apiKey = init?.apiKey;
        this.models = init?.models ?? new ModelConfig();
    }
}
export class SystemInstructionSection {
    content;
    title;
    constructor(content, title = 'user_system_instructions') {
        this.content = content;
        this.title = title;
    }
}
export class CustomSystemInstructions {
    text;
    constructor(text) {
        this.text = text;
    }
}
export class TemplatedSystemInstructions {
    identity;
    sections;
    constructor(init) {
        this.identity = init?.identity;
        this.sections = init?.sections ?? [];
    }
}
export var BuiltinTools;
(function (BuiltinTools) {
    BuiltinTools["LIST_DIR"] = "list_directory";
    BuiltinTools["SEARCH_DIR"] = "search_directory";
    BuiltinTools["FIND_FILE"] = "find_file";
    BuiltinTools["VIEW_FILE"] = "view_file";
    BuiltinTools["CREATE_FILE"] = "create_file";
    BuiltinTools["EDIT_FILE"] = "edit_file";
    BuiltinTools["RUN_COMMAND"] = "run_command";
    BuiltinTools["ASK_QUESTION"] = "ask_question";
    BuiltinTools["START_SUBAGENT"] = "start_subagent";
    BuiltinTools["GENERATE_IMAGE"] = "generate_image";
    BuiltinTools["FINISH"] = "finish";
})(BuiltinTools || (BuiltinTools = {}));
(function (BuiltinTools) {
    function readOnly() {
        return [
            BuiltinTools.LIST_DIR,
            BuiltinTools.SEARCH_DIR,
            BuiltinTools.FIND_FILE,
            BuiltinTools.VIEW_FILE,
            BuiltinTools.FINISH,
        ];
    }
    BuiltinTools.readOnly = readOnly;
    function nondestructive() {
        return [
            BuiltinTools.LIST_DIR,
            BuiltinTools.SEARCH_DIR,
            BuiltinTools.FIND_FILE,
            BuiltinTools.VIEW_FILE,
            BuiltinTools.CREATE_FILE,
            BuiltinTools.EDIT_FILE,
            BuiltinTools.ASK_QUESTION,
            BuiltinTools.START_SUBAGENT,
            BuiltinTools.GENERATE_IMAGE,
            BuiltinTools.FINISH,
        ];
    }
    BuiltinTools.nondestructive = nondestructive;
    function allTools() {
        return Object.values(BuiltinTools);
    }
    BuiltinTools.allTools = allTools;
    function fileTools() {
        return [BuiltinTools.VIEW_FILE, BuiltinTools.CREATE_FILE, BuiltinTools.EDIT_FILE];
    }
    BuiltinTools.fileTools = fileTools;
    function none() {
        return [];
    }
    BuiltinTools.none = none;
})(BuiltinTools || (BuiltinTools = {}));
export class CapabilitiesConfig {
    enableSubagents;
    enabledTools;
    disabledTools;
    compactionThreshold;
    imageModel;
    finishToolSchemaJson;
    constructor(init) {
        this.enableSubagents = init?.enableSubagents ?? true;
        this.enabledTools = init?.enabledTools;
        this.disabledTools = init?.disabledTools;
        this.compactionThreshold = init?.compactionThreshold;
        this.imageModel = init?.imageModel ?? 'gemini-3.1-flash-image-preview';
        this.finishToolSchemaJson = init?.finishToolSchemaJson;
        if (this.enabledTools !== undefined && this.disabledTools !== undefined) {
            throw new Error('enabledTools and disabledTools should be mutually exclusive.');
        }
    }
}
// =============================================================================
// Tool types
// =============================================================================
export class ToolCall {
    name;
    args;
    id;
    canonicalPath;
    constructor(name, args = {}, id, canonicalPath) {
        this.name = name;
        this.args = args;
        this.id = id;
        this.canonicalPath = canonicalPath;
    }
}
export class ToolResult {
    name;
    id;
    result;
    error;
    exception;
    constructor(name, init) {
        this.name = name;
        this.id = init?.id;
        this.result = init?.result;
        this.error = init?.error;
        this.exception = init?.exception;
    }
}
// =============================================================================
// Step types
// =============================================================================
export class UsageMetadata {
    promptTokenCount;
    cachedContentTokenCount;
    candidatesTokenCount;
    thoughtsTokenCount;
    totalTokenCount;
    constructor(init) {
        this.promptTokenCount = init?.promptTokenCount;
        this.cachedContentTokenCount = init?.cachedContentTokenCount;
        this.candidatesTokenCount = init?.candidatesTokenCount;
        this.thoughtsTokenCount = init?.thoughtsTokenCount;
        this.totalTokenCount = init?.totalTokenCount;
    }
}
export var StepType;
(function (StepType) {
    StepType["TEXT_RESPONSE"] = "TEXT_RESPONSE";
    StepType["TOOL_CALL"] = "TOOL_CALL";
    StepType["SYSTEM_MESSAGE"] = "SYSTEM_MESSAGE";
    StepType["COMPACTION"] = "COMPACTION";
    StepType["FINISH"] = "FINISH";
    StepType["UNKNOWN"] = "UNKNOWN";
})(StepType || (StepType = {}));
export var StepSource;
(function (StepSource) {
    StepSource["SYSTEM"] = "SYSTEM";
    StepSource["USER"] = "USER";
    StepSource["MODEL"] = "MODEL";
    StepSource["UNKNOWN"] = "UNKNOWN";
})(StepSource || (StepSource = {}));
export var StepTarget;
(function (StepTarget) {
    StepTarget["USER"] = "TARGET_USER";
    StepTarget["ENVIRONMENT"] = "TARGET_ENVIRONMENT";
    StepTarget["UNSPECIFIED"] = "TARGET_UNSPECIFIED";
    StepTarget["UNKNOWN"] = "UNKNOWN";
})(StepTarget || (StepTarget = {}));
export var StepStatus;
(function (StepStatus) {
    StepStatus["ACTIVE"] = "ACTIVE";
    StepStatus["DONE"] = "DONE";
    StepStatus["WAITING_FOR_USER"] = "WAITING_FOR_USER";
    StepStatus["ERROR"] = "ERROR";
    StepStatus["CANCELED"] = "CANCELED";
    StepStatus["UNKNOWN"] = "UNKNOWN";
})(StepStatus || (StepStatus = {}));
export class Step {
    id;
    stepIndex;
    type;
    source;
    target;
    status;
    content;
    contentDelta;
    thinking;
    thinkingDelta;
    toolCalls;
    error;
    isCompleteResponse;
    structuredOutput;
    usageMetadata;
    constructor(init) {
        this.id = init?.id ?? '';
        this.stepIndex = init?.stepIndex ?? 0;
        this.type = init?.type ?? StepType.UNKNOWN;
        this.source = init?.source ?? StepSource.UNKNOWN;
        this.target = init?.target ?? StepTarget.UNKNOWN;
        this.status = init?.status ?? StepStatus.UNKNOWN;
        this.content = init?.content ?? '';
        this.contentDelta = init?.contentDelta ?? '';
        this.thinking = init?.thinking ?? '';
        this.thinkingDelta = init?.thinkingDelta ?? '';
        this.toolCalls = init?.toolCalls ?? [];
        this.error = init?.error ?? '';
        this.isCompleteResponse = init?.isCompleteResponse;
        this.structuredOutput = init?.structuredOutput;
        this.usageMetadata = init?.usageMetadata;
    }
}
// =============================================================================
// Hook types
// =============================================================================
export class HookResult {
    allow;
    message;
    constructor(allow = true, message = '') {
        this.allow = allow;
        this.message = message;
    }
}
export class QuestionResponse {
    selectedOptionIds;
    freeformResponse;
    skipped;
    constructor(init) {
        this.selectedOptionIds = init?.selectedOptionIds;
        this.freeformResponse = init?.freeformResponse ?? '';
        this.skipped = init?.skipped ?? false;
    }
}
export class QuestionHookResult {
    responses;
    cancelled;
    constructor(responses, cancelled = false) {
        this.responses = responses;
        this.cancelled = cancelled;
    }
}
export class AskQuestionEntry {
    question;
    options;
    isMultiSelect;
    constructor(question, options, isMultiSelect = false) {
        this.question = question;
        this.options = options;
        this.isMultiSelect = isMultiSelect;
    }
}
export class AskQuestionInteractionSpec {
    questions;
    constructor(questions) {
        this.questions = questions;
    }
}
// =============================================================================
// Error types
// =============================================================================
export class AntigravityConnectionError extends Error {
    constructor(message) {
        super(message);
        this.name = 'AntigravityConnectionError';
    }
}
export class AntigravityValidationError extends Error {
    errors;
    constructor(message, errors = []) {
        super(message);
        this.name = 'AntigravityValidationError';
        this.errors = errors;
    }
}
export var TriggerDelivery;
(function (TriggerDelivery) {
    TriggerDelivery["SEND_IMMEDIATELY"] = "send_immediately";
    TriggerDelivery["WAIT_IDLE"] = "wait_idle";
})(TriggerDelivery || (TriggerDelivery = {}));
export var FileChangeKind;
(function (FileChangeKind) {
    FileChangeKind["ADDED"] = "added";
    FileChangeKind["MODIFIED"] = "modified";
    FileChangeKind["DELETED"] = "deleted";
})(FileChangeKind || (FileChangeKind = {}));
export class FileChange {
    kind;
    path;
    constructor(kind, path) {
        this.kind = kind;
        this.path = path;
    }
}
// =============================================================================
// Response types
// =============================================================================
export class StreamChunk {
    stepIndex;
    constructor(stepIndex) {
        this.stepIndex = stepIndex;
    }
}
export class Thought extends StreamChunk {
    text;
    signature;
    constructor(stepIndex, text, signature) {
        super(stepIndex);
        this.text = text;
        this.signature = signature;
    }
}
export class Text extends StreamChunk {
    text;
    constructor(stepIndex, text) {
        super(stepIndex);
        this.text = text;
    }
}
export class ChatResponse {
    _chunkStream;
    _conversation;
    _bufferedChunks = [];
    _isDone = false;
    _streamError = null;
    _pullPromise = null;
    constructor(chunkStream, conversation) {
        this._chunkStream = chunkStream;
        this._conversation = conversation;
    }
    async *chunks() {
        let pos = 0;
        while (true) {
            if (pos < this._bufferedChunks.length) {
                yield this._bufferedChunks[pos];
                pos++;
            }
            else if (this._isDone) {
                if (this._streamError) {
                    throw this._streamError;
                }
                return;
            }
            else {
                if (!this._pullPromise) {
                    this._pullPromise = (async () => {
                        try {
                            const res = await this._chunkStream.next();
                            if (res.done) {
                                this._isDone = true;
                            }
                            else {
                                this._bufferedChunks.push(res.value);
                            }
                        }
                        catch (err) {
                            this._isDone = true;
                            this._streamError = err;
                            throw err;
                        }
                        finally {
                            this._pullPromise = null;
                        }
                    })();
                }
                await this._pullPromise;
            }
        }
    }
    async *[Symbol.asyncIterator]() {
        for await (const chunk of this.chunks()) {
            if (chunk instanceof Text) {
                yield chunk.text;
            }
        }
    }
    async *thoughts() {
        for await (const chunk of this.chunks()) {
            if (chunk instanceof Thought) {
                yield chunk.text;
            }
        }
    }
    async *toolCalls() {
        for await (const chunk of this.chunks()) {
            if (chunk instanceof ToolCall) {
                yield chunk;
            }
        }
    }
    async resolve() {
        const list = [];
        for await (const chunk of this.chunks()) {
            list.push(chunk);
        }
        return list;
    }
    async text() {
        const chunks = await this.resolve();
        return chunks
            .filter((c) => c instanceof Text)
            .map((c) => c.text)
            .join('');
    }
    async structuredOutput() {
        if (!this._isDone) {
            await this.resolve();
        }
        return this._conversation.getLastStructuredOutput();
    }
    get usageMetadata() {
        return this._conversation.lastTurnUsage;
    }
}
// =============================================================================
// Input Content Primitives
// =============================================================================
export const SUPPORTED_IMAGE_MIMES = new Set([
    'image/bmp',
    'image/jpeg',
    'image/png',
    'image/webp',
]);
export const SUPPORTED_DOCUMENT_MIMES = new Set([
    'application/pdf',
    'application/json',
    'text/css',
    'text/csv',
    'text/html',
    'text/javascript',
    'text/plain',
    'text/rtf',
    'text/xml',
]);
export const SUPPORTED_AUDIO_MIMES = new Set([
    'audio/wav',
    'audio/mp3',
    'audio/aac',
    'audio/ogg',
    'audio/flac',
    'audio/opus',
    'audio/mpeg',
    'audio/m4a',
    'audio/l16',
]);
export const SUPPORTED_VIDEO_MIMES = new Set([
    'video/3gpp',
    'video/avi',
    'video/mp4',
    'video/mpeg',
    'video/mpg',
    'video/quicktime',
    'video/webm',
    'video/wmv',
    'video/x-flv',
]);
export function guessMimeType(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const extensionMap = {
        // Images
        '.bmp': 'image/bmp',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.webp': 'image/webp',
        // Documents
        '.pdf': 'application/pdf',
        '.json': 'application/json',
        '.css': 'text/css',
        '.csv': 'text/csv',
        '.html': 'text/html',
        '.htm': 'text/html',
        '.js': 'text/javascript',
        '.mjs': 'text/javascript',
        '.txt': 'text/plain',
        '.rtf': 'text/rtf',
        '.xml': 'text/xml',
        // Audio
        '.wav': 'audio/wav',
        '.mp3': 'audio/mp3',
        '.aac': 'audio/aac',
        '.ogg': 'audio/ogg',
        '.flac': 'audio/flac',
        '.opus': 'audio/opus',
        '.mpeg': 'audio/mpeg',
        '.m4a': 'audio/m4a',
        '.l16': 'audio/l16',
        // Video
        '.3gp': 'video/3gpp',
        '.avi': 'video/avi',
        '.mp4': 'video/mp4',
        '.mpg': 'video/mpeg',
        '.mov': 'video/quicktime',
        '.webm': 'video/webm',
        '.wmv': 'video/wmv',
        '.flv': 'video/x-flv',
    };
    return extensionMap[ext] || null;
}
export function readMediaFile(filePath) {
    return new Uint8Array(_read_file_safely(filePath));
}
export class BaseMedia {
    data;
    mimeType;
    description;
    path;
    constructor(data, mimeType, description, filePath) {
        this.data = data;
        this.mimeType = mimeType;
        this.description = description;
        this.path = filePath;
    }
    static fromFile(filePath, description) {
        return fromFile(filePath, description);
    }
}
export class Image extends BaseMedia {
    constructor(data, mimeType, description, filePath) {
        super(data, mimeType, description, filePath);
        if (!SUPPORTED_IMAGE_MIMES.has(mimeType)) {
            throw new Error(`Unsupported Image MIME type: '${mimeType}'`);
        }
    }
}
export class Document extends BaseMedia {
    constructor(data, mimeType, description, filePath) {
        super(data, mimeType, description, filePath);
        if (!SUPPORTED_DOCUMENT_MIMES.has(mimeType)) {
            throw new Error(`Unsupported Document MIME type: '${mimeType}'`);
        }
    }
}
export class Audio extends BaseMedia {
    constructor(data, mimeType, description, filePath) {
        super(data, mimeType, description, filePath);
        if (!SUPPORTED_AUDIO_MIMES.has(mimeType)) {
            throw new Error(`Unsupported Audio MIME type: '${mimeType}'`);
        }
    }
}
export class Video extends BaseMedia {
    constructor(data, mimeType, description, filePath) {
        super(data, mimeType, description, filePath);
        if (!SUPPORTED_VIDEO_MIMES.has(mimeType)) {
            throw new Error(`Unsupported Video MIME type: '${mimeType}'`);
        }
    }
}
export function fromFile(filePath, description) {
    const resolvedPath = path.resolve(filePath);
    const data = readMediaFile(resolvedPath);
    const mimeType = guessMimeType(resolvedPath);
    if (!mimeType) {
        throw new Error(`Could not infer a valid MIME type for extension: '${path.extname(resolvedPath)}'`);
    }
    if (SUPPORTED_IMAGE_MIMES.has(mimeType)) {
        return new Image(data, mimeType, description, resolvedPath);
    }
    if (SUPPORTED_DOCUMENT_MIMES.has(mimeType)) {
        return new Document(data, mimeType, description, resolvedPath);
    }
    if (SUPPORTED_AUDIO_MIMES.has(mimeType)) {
        return new Audio(data, mimeType, description, resolvedPath);
    }
    if (SUPPORTED_VIDEO_MIMES.has(mimeType)) {
        return new Video(data, mimeType, description, resolvedPath);
    }
    throw new Error(`Unsupported MIME type: '${mimeType}'`);
}
