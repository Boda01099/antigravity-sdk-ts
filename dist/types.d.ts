export declare const DEFAULT_MODEL = "gemini-3.5-flash";
export declare const DEFAULT_IMAGE_GENERATION_MODEL = "gemini-3.1-flash-image-preview";
export declare enum ThinkingLevel {
    MINIMAL = "minimal",
    LOW = "low",
    MEDIUM = "medium",
    HIGH = "high"
}
export declare class GenerationConfig {
    thinkingLevel?: ThinkingLevel;
    constructor(init?: Partial<GenerationConfig>);
}
export declare class ModelEntry {
    name: string;
    apiKey?: string;
    generation: GenerationConfig;
    constructor(name: string, init?: Partial<Omit<ModelEntry, 'name'>>);
}
export declare function coerceModelEntry(v: ModelEntry | string): ModelEntry;
export declare class ModelConfig {
    default: ModelEntry;
    imageGeneration: ModelEntry;
    constructor(init?: {
        default?: ModelEntry | string;
        imageGeneration?: ModelEntry | string;
    });
}
export declare class GeminiConfig {
    apiKey?: string;
    models: ModelConfig;
    constructor(init?: Partial<GeminiConfig>);
}
export declare class SystemInstructionSection {
    content: string;
    title: string;
    constructor(content: string, title?: string);
}
export declare class CustomSystemInstructions {
    text: string;
    constructor(text: string);
}
export declare class TemplatedSystemInstructions {
    identity?: string;
    sections: SystemInstructionSection[];
    constructor(init?: Partial<TemplatedSystemInstructions>);
}
export type SystemInstructions = CustomSystemInstructions | TemplatedSystemInstructions;
export declare enum BuiltinTools {
    LIST_DIR = "list_directory",
    SEARCH_DIR = "search_directory",
    FIND_FILE = "find_file",
    VIEW_FILE = "view_file",
    CREATE_FILE = "create_file",
    EDIT_FILE = "edit_file",
    RUN_COMMAND = "run_command",
    ASK_QUESTION = "ask_question",
    START_SUBAGENT = "start_subagent",
    GENERATE_IMAGE = "generate_image",
    FINISH = "finish"
}
export declare namespace BuiltinTools {
    function readOnly(): BuiltinTools[];
    function nondestructive(): BuiltinTools[];
    function allTools(): BuiltinTools[];
    function fileTools(): BuiltinTools[];
    function none(): BuiltinTools[];
}
export declare class CapabilitiesConfig {
    enableSubagents: boolean;
    enabledTools?: BuiltinTools[];
    disabledTools?: BuiltinTools[];
    compactionThreshold?: number;
    imageModel: string;
    finishToolSchemaJson?: string;
    constructor(init?: Partial<CapabilitiesConfig>);
}
export interface McpStdioServer {
    type: 'stdio';
    command: string;
    args?: string[];
}
export interface McpSseServer {
    type: 'sse';
    url: string;
    headers?: Record<string, string>;
}
export interface McpStreamableHttpServer {
    type: 'http';
    url: string;
    headers?: Record<string, string>;
    timeout?: number;
    sseReadTimeout?: number;
    terminateOnClose?: boolean;
}
export type McpServerConfig = McpStdioServer | McpSseServer | McpStreamableHttpServer;
export declare class ToolCall {
    name: BuiltinTools | string;
    args: Record<string, any>;
    id?: string;
    canonicalPath?: string;
    constructor(name: BuiltinTools | string, args?: Record<string, any>, id?: string, canonicalPath?: string);
}
export declare class ToolResult {
    name: BuiltinTools | string;
    id?: string;
    result?: any;
    error?: string;
    exception?: Error;
    constructor(name: BuiltinTools | string, init?: Partial<Omit<ToolResult, 'name'>>);
}
export type PythonTool = (...args: any[]) => any;
export declare class UsageMetadata {
    promptTokenCount?: number;
    cachedContentTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
    totalTokenCount?: number;
    constructor(init?: Partial<UsageMetadata>);
}
export declare enum StepType {
    TEXT_RESPONSE = "TEXT_RESPONSE",
    TOOL_CALL = "TOOL_CALL",
    SYSTEM_MESSAGE = "SYSTEM_MESSAGE",
    COMPACTION = "COMPACTION",
    FINISH = "FINISH",
    UNKNOWN = "UNKNOWN"
}
export declare enum StepSource {
    SYSTEM = "SYSTEM",
    USER = "USER",
    MODEL = "MODEL",
    UNKNOWN = "UNKNOWN"
}
export declare enum StepTarget {
    USER = "TARGET_USER",
    ENVIRONMENT = "TARGET_ENVIRONMENT",
    UNSPECIFIED = "TARGET_UNSPECIFIED",
    UNKNOWN = "UNKNOWN"
}
export declare enum StepStatus {
    ACTIVE = "ACTIVE",
    DONE = "DONE",
    WAITING_FOR_USER = "WAITING_FOR_USER",
    ERROR = "ERROR",
    CANCELED = "CANCELED",
    UNKNOWN = "UNKNOWN"
}
export declare class Step {
    id: string;
    stepIndex: number;
    type: StepType;
    source: StepSource;
    target: StepTarget;
    status: StepStatus;
    content: string;
    contentDelta: string;
    thinking: string;
    thinkingDelta: string;
    toolCalls: ToolCall[];
    error: string;
    isCompleteResponse?: boolean;
    structuredOutput?: any;
    usageMetadata?: UsageMetadata;
    constructor(init?: Partial<Step>);
}
export declare class HookResult {
    allow: boolean;
    message: string;
    constructor(allow?: boolean, message?: string);
}
export declare class QuestionResponse {
    selectedOptionIds?: string[];
    freeformResponse: string;
    skipped: boolean;
    constructor(init?: Partial<QuestionResponse>);
}
export declare class QuestionHookResult {
    responses: QuestionResponse[];
    cancelled: boolean;
    constructor(responses: QuestionResponse[], cancelled?: boolean);
}
export interface AskQuestionOption {
    id: string;
    text: string;
}
export declare class AskQuestionEntry {
    question: string;
    options: AskQuestionOption[];
    isMultiSelect: boolean;
    constructor(question: string, options: AskQuestionOption[], isMultiSelect?: boolean);
}
export declare class AskQuestionInteractionSpec {
    questions: AskQuestionEntry[];
    constructor(questions: AskQuestionEntry[]);
}
export declare class AntigravityConnectionError extends Error {
    constructor(message: string);
}
export declare class AntigravityValidationError extends Error {
    errors: any[];
    constructor(message: string, errors?: any[]);
}
export declare enum TriggerDelivery {
    SEND_IMMEDIATELY = "send_immediately",
    WAIT_IDLE = "wait_idle"
}
export declare enum FileChangeKind {
    ADDED = "added",
    MODIFIED = "modified",
    DELETED = "deleted"
}
export declare class FileChange {
    kind: FileChangeKind;
    path: string;
    constructor(kind: FileChangeKind, path: string);
}
export declare abstract class StreamChunk {
    stepIndex: number;
    constructor(stepIndex: number);
}
export declare class Thought extends StreamChunk {
    text: string;
    signature?: Uint8Array;
    constructor(stepIndex: number, text: string, signature?: Uint8Array);
}
export declare class Text extends StreamChunk {
    text: string;
    constructor(stepIndex: number, text: string);
}
export declare class ChatResponse implements AsyncIterable<string> {
    private _chunkStream;
    private _conversation;
    private _bufferedChunks;
    private _isDone;
    private _streamError;
    private _pullPromise;
    constructor(chunkStream: AsyncIterator<StreamChunk | ToolCall | ToolResult>, conversation: any);
    chunks(): AsyncGenerator<StreamChunk | ToolCall | ToolResult, void, unknown>;
    [Symbol.asyncIterator](): AsyncIterator<string>;
    thoughts(): AsyncGenerator<string, void, unknown>;
    toolCalls(): AsyncGenerator<ToolCall, void, unknown>;
    resolve(): Promise<(StreamChunk | ToolCall | ToolResult)[]>;
    text(): Promise<string>;
    structuredOutput(): Promise<any>;
    get usageMetadata(): UsageMetadata | undefined;
}
export declare const SUPPORTED_IMAGE_MIMES: Set<string>;
export declare const SUPPORTED_DOCUMENT_MIMES: Set<string>;
export declare const SUPPORTED_AUDIO_MIMES: Set<string>;
export declare const SUPPORTED_VIDEO_MIMES: Set<string>;
export declare function guessMimeType(filePath: string): string | null;
export declare function readMediaFile(filePath: string): Uint8Array;
export declare abstract class BaseMedia {
    data: Uint8Array;
    mimeType: string;
    description?: string;
    path?: string;
    constructor(data: Uint8Array, mimeType: string, description?: string, filePath?: string);
    static fromFile(filePath: string, description?: string): Image | Document | Audio | Video;
}
export declare class Image extends BaseMedia {
    constructor(data: Uint8Array, mimeType: string, description?: string, filePath?: string);
}
export declare class Document extends BaseMedia {
    constructor(data: Uint8Array, mimeType: string, description?: string, filePath?: string);
}
export declare class Audio extends BaseMedia {
    constructor(data: Uint8Array, mimeType: string, description?: string, filePath?: string);
}
export declare class Video extends BaseMedia {
    constructor(data: Uint8Array, mimeType: string, description?: string, filePath?: string);
}
export type ContentPrimitive = string | Image | Document | Audio | Video;
export type Content = ContentPrimitive | ContentPrimitive[];
export declare function fromFile(filePath: string, description?: string): Image | Document | Audio | Video;
