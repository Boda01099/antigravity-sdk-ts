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

export enum ThinkingLevel {
  MINIMAL = 'minimal',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
}

export class GenerationConfig {
  thinkingLevel?: ThinkingLevel;

  constructor(init?: Partial<GenerationConfig>) {
    this.thinkingLevel = init?.thinkingLevel;
  }
}

export class ModelEntry {
  name: string;
  apiKey?: string;
  generation: GenerationConfig;

  constructor(name: string, init?: Partial<Omit<ModelEntry, 'name'>>) {
    this.name = name;
    this.apiKey = init?.apiKey;
    this.generation = init?.generation ?? new GenerationConfig();
  }
}

export function coerceModelEntry(v: ModelEntry | string): ModelEntry {
  if (typeof v === 'string') {
    return new ModelEntry(v);
  }
  return v;
}

export class ModelConfig {
  default: ModelEntry;
  imageGeneration: ModelEntry;

  constructor(init?: { default?: ModelEntry | string; imageGeneration?: ModelEntry | string }) {
    this.default = init?.default ? coerceModelEntry(init.default) : new ModelEntry(DEFAULT_MODEL);
    this.imageGeneration = init?.imageGeneration
      ? coerceModelEntry(init.imageGeneration)
      : new ModelEntry(DEFAULT_IMAGE_GENERATION_MODEL);
  }
}

export class GeminiConfig {
  apiKey?: string;
  models: ModelConfig;

  constructor(init?: Partial<GeminiConfig>) {
    this.apiKey = init?.apiKey;
    this.models = init?.models ?? new ModelConfig();
  }
}

export class SystemInstructionSection {
  content: string;
  title: string;

  constructor(content: string, title = 'user_system_instructions') {
    this.content = content;
    this.title = title;
  }
}

export class CustomSystemInstructions {
  text: string;

  constructor(text: string) {
    this.text = text;
  }
}

export class TemplatedSystemInstructions {
  identity?: string;
  sections: SystemInstructionSection[];

  constructor(init?: Partial<TemplatedSystemInstructions>) {
    this.identity = init?.identity;
    this.sections = init?.sections ?? [];
  }
}

export type SystemInstructions = CustomSystemInstructions | TemplatedSystemInstructions;

export enum BuiltinTools {
  LIST_DIR = 'list_directory',
  SEARCH_DIR = 'search_directory',
  FIND_FILE = 'find_file',
  VIEW_FILE = 'view_file',
  CREATE_FILE = 'create_file',
  EDIT_FILE = 'edit_file',
  RUN_COMMAND = 'run_command',
  ASK_QUESTION = 'ask_question',
  START_SUBAGENT = 'start_subagent',
  GENERATE_IMAGE = 'generate_image',
  FINISH = 'finish',
}

export namespace BuiltinTools {
  export function readOnly(): BuiltinTools[] {
    return [
      BuiltinTools.LIST_DIR,
      BuiltinTools.SEARCH_DIR,
      BuiltinTools.FIND_FILE,
      BuiltinTools.VIEW_FILE,
      BuiltinTools.FINISH,
    ];
  }

  export function nondestructive(): BuiltinTools[] {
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

  export function allTools(): BuiltinTools[] {
    return Object.values(BuiltinTools) as BuiltinTools[];
  }

  export function fileTools(): BuiltinTools[] {
    return [BuiltinTools.VIEW_FILE, BuiltinTools.CREATE_FILE, BuiltinTools.EDIT_FILE];
  }

  export function none(): BuiltinTools[] {
    return [];
  }
}

export class CapabilitiesConfig {
  enableSubagents: boolean;
  enabledTools?: BuiltinTools[];
  disabledTools?: BuiltinTools[];
  compactionThreshold?: number;
  imageModel: string;
  finishToolSchemaJson?: string;

  constructor(init?: Partial<CapabilitiesConfig>) {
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

// =============================================================================
// Tool types
// =============================================================================

export class ToolCall {
  name: BuiltinTools | string;
  args: Record<string, any>;
  id?: string;
  canonicalPath?: string;

  constructor(
    name: BuiltinTools | string,
    args: Record<string, any> = {},
    id?: string,
    canonicalPath?: string,
  ) {
    this.name = name;
    this.args = args;
    this.id = id;
    this.canonicalPath = canonicalPath;
  }
}

export class ToolResult {
  name: BuiltinTools | string;
  id?: string;
  result?: any;
  error?: string;
  exception?: Error;

  constructor(name: BuiltinTools | string, init?: Partial<Omit<ToolResult, 'name'>>) {
    this.name = name;
    this.id = init?.id;
    this.result = init?.result;
    this.error = init?.error;
    this.exception = init?.exception;
  }
}

export type PythonTool = (...args: any[]) => any;

// =============================================================================
// Step types
// =============================================================================

export class UsageMetadata {
  promptTokenCount?: number;
  cachedContentTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;

  constructor(init?: Partial<UsageMetadata>) {
    this.promptTokenCount = init?.promptTokenCount;
    this.cachedContentTokenCount = init?.cachedContentTokenCount;
    this.candidatesTokenCount = init?.candidatesTokenCount;
    this.thoughtsTokenCount = init?.thoughtsTokenCount;
    this.totalTokenCount = init?.totalTokenCount;
  }
}

export enum StepType {
  TEXT_RESPONSE = 'TEXT_RESPONSE',
  TOOL_CALL = 'TOOL_CALL',
  SYSTEM_MESSAGE = 'SYSTEM_MESSAGE',
  COMPACTION = 'COMPACTION',
  FINISH = 'FINISH',
  UNKNOWN = 'UNKNOWN',
}

export enum StepSource {
  SYSTEM = 'SYSTEM',
  USER = 'USER',
  MODEL = 'MODEL',
  UNKNOWN = 'UNKNOWN',
}

export enum StepTarget {
  USER = 'TARGET_USER',
  ENVIRONMENT = 'TARGET_ENVIRONMENT',
  UNSPECIFIED = 'TARGET_UNSPECIFIED',
  UNKNOWN = 'UNKNOWN',
}

export enum StepStatus {
  ACTIVE = 'ACTIVE',
  DONE = 'DONE',
  WAITING_FOR_USER = 'WAITING_FOR_USER',
  ERROR = 'ERROR',
  CANCELED = 'CANCELED',
  UNKNOWN = 'UNKNOWN',
}

export class Step {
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

  constructor(init?: Partial<Step>) {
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
  allow: boolean;
  message: string;

  constructor(allow = true, message = '') {
    this.allow = allow;
    this.message = message;
  }
}

export class QuestionResponse {
  selectedOptionIds?: string[];
  freeformResponse: string;
  skipped: boolean;

  constructor(init?: Partial<QuestionResponse>) {
    this.selectedOptionIds = init?.selectedOptionIds;
    this.freeformResponse = init?.freeformResponse ?? '';
    this.skipped = init?.skipped ?? false;
  }
}

export class QuestionHookResult {
  responses: QuestionResponse[];
  cancelled: boolean;

  constructor(responses: QuestionResponse[], cancelled = false) {
    this.responses = responses;
    this.cancelled = cancelled;
  }
}

export interface AskQuestionOption {
  id: string;
  text: string;
}

export class AskQuestionEntry {
  question: string;
  options: AskQuestionOption[];
  isMultiSelect: boolean;

  constructor(question: string, options: AskQuestionOption[], isMultiSelect = false) {
    this.question = question;
    this.options = options;
    this.isMultiSelect = isMultiSelect;
  }
}

export class AskQuestionInteractionSpec {
  questions: AskQuestionEntry[];

  constructor(questions: AskQuestionEntry[]) {
    this.questions = questions;
  }
}

// =============================================================================
// Error types
// =============================================================================

export class AntigravityConnectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AntigravityConnectionError';
  }
}

export class AntigravityValidationError extends Error {
  errors: any[];

  constructor(message: string, errors: any[] = []) {
    super(message);
    this.name = 'AntigravityValidationError';
    this.errors = errors;
  }
}

export enum TriggerDelivery {
  SEND_IMMEDIATELY = 'send_immediately',
  WAIT_IDLE = 'wait_idle',
}

export enum FileChangeKind {
  ADDED = 'added',
  MODIFIED = 'modified',
  DELETED = 'deleted',
}

export class FileChange {
  kind: FileChangeKind;
  path: string;

  constructor(kind: FileChangeKind, path: string) {
    this.kind = kind;
    this.path = path;
  }
}

// =============================================================================
// Response types
// =============================================================================

export abstract class StreamChunk {
  stepIndex: number;

  constructor(stepIndex: number) {
    this.stepIndex = stepIndex;
  }
}

export class Thought extends StreamChunk {
  text: string;
  signature?: Uint8Array;

  constructor(stepIndex: number, text: string, signature?: Uint8Array) {
    super(stepIndex);
    this.text = text;
    this.signature = signature;
  }
}

export class Text extends StreamChunk {
  text: string;

  constructor(stepIndex: number, text: string) {
    super(stepIndex);
    this.text = text;
  }
}

export class ChatResponse implements AsyncIterable<string> {
  private _chunkStream: AsyncIterator<StreamChunk | ToolCall | ToolResult>;
  private _conversation: any;
  private _bufferedChunks: (StreamChunk | ToolCall | ToolResult)[] = [];
  private _isDone = false;
  private _streamError: Error | null = null;
  private _pullPromise: Promise<void> | null = null;

  constructor(chunkStream: AsyncIterator<StreamChunk | ToolCall | ToolResult>, conversation: any) {
    this._chunkStream = chunkStream;
    this._conversation = conversation;
  }

  async *chunks(): AsyncGenerator<StreamChunk | ToolCall | ToolResult, void, unknown> {
    let pos = 0;
    while (true) {
      if (pos < this._bufferedChunks.length) {
        yield this._bufferedChunks[pos];
        pos++;
      } else if (this._isDone) {
        if (this._streamError) {
          throw this._streamError;
        }
        return;
      } else {
        if (!this._pullPromise) {
          this._pullPromise = (async () => {
            try {
              const res = await this._chunkStream.next();
              if (res.done) {
                this._isDone = true;
              } else {
                this._bufferedChunks.push(res.value);
              }
            } catch (err: any) {
              this._isDone = true;
              this._streamError = err;
              throw err;
            } finally {
              this._pullPromise = null;
            }
          })();
        }
        await this._pullPromise;
      }
    }
  }

  async *[Symbol.asyncIterator](): AsyncIterator<string> {
    for await (const chunk of this.chunks()) {
      if (chunk instanceof Text) {
        yield chunk.text;
      }
    }
  }

  async *thoughts(): AsyncGenerator<string, void, unknown> {
    for await (const chunk of this.chunks()) {
      if (chunk instanceof Thought) {
        yield chunk.text;
      }
    }
  }

  async *toolCalls(): AsyncGenerator<ToolCall, void, unknown> {
    for await (const chunk of this.chunks()) {
      if (chunk instanceof ToolCall) {
        yield chunk;
      }
    }
  }

  async resolve(): Promise<(StreamChunk | ToolCall | ToolResult)[]> {
    const list: (StreamChunk | ToolCall | ToolResult)[] = [];
    for await (const chunk of this.chunks()) {
      list.push(chunk);
    }
    return list;
  }

  async text(): Promise<string> {
    const chunks = await this.resolve();
    return chunks
      .filter((c): c is Text => c instanceof Text)
      .map((c) => c.text)
      .join('');
  }

  async structuredOutput(): Promise<any> {
    if (!this._isDone) {
      await this.resolve();
    }
    return this._conversation.getLastStructuredOutput();
  }

  get usageMetadata(): UsageMetadata | undefined {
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

export function guessMimeType(filePath: string): string | null {
  const ext = path.extname(filePath).toLowerCase();
  const extensionMap: Record<string, string> = {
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

export function readMediaFile(filePath: string): Uint8Array {
  return new Uint8Array(_read_file_safely(filePath));
}

export abstract class BaseMedia {
  data: Uint8Array;
  mimeType: string;
  description?: string;
  path?: string;

  constructor(data: Uint8Array, mimeType: string, description?: string, filePath?: string) {
    this.data = data;
    this.mimeType = mimeType;
    this.description = description;
    this.path = filePath;
  }

  static fromFile(filePath: string, description?: string): Image | Document | Audio | Video {
    return fromFile(filePath, description);
  }
}

export class Image extends BaseMedia {
  constructor(data: Uint8Array, mimeType: string, description?: string, filePath?: string) {
    super(data, mimeType, description, filePath);
    if (!SUPPORTED_IMAGE_MIMES.has(mimeType)) {
      throw new Error(`Unsupported Image MIME type: '${mimeType}'`);
    }
  }
}

export class Document extends BaseMedia {
  constructor(data: Uint8Array, mimeType: string, description?: string, filePath?: string) {
    super(data, mimeType, description, filePath);
    if (!SUPPORTED_DOCUMENT_MIMES.has(mimeType)) {
      throw new Error(`Unsupported Document MIME type: '${mimeType}'`);
    }
  }
}

export class Audio extends BaseMedia {
  constructor(data: Uint8Array, mimeType: string, description?: string, filePath?: string) {
    super(data, mimeType, description, filePath);
    if (!SUPPORTED_AUDIO_MIMES.has(mimeType)) {
      throw new Error(`Unsupported Audio MIME type: '${mimeType}'`);
    }
  }
}

export class Video extends BaseMedia {
  constructor(data: Uint8Array, mimeType: string, description?: string, filePath?: string) {
    super(data, mimeType, description, filePath);
    if (!SUPPORTED_VIDEO_MIMES.has(mimeType)) {
      throw new Error(`Unsupported Video MIME type: '${mimeType}'`);
    }
  }
}

export type ContentPrimitive = string | Image | Document | Audio | Video;
export type Content = ContentPrimitive | ContentPrimitive[];

export function fromFile(filePath: string, description?: string): Image | Document | Audio | Video {
  const resolvedPath = path.resolve(filePath);
  const data = readMediaFile(resolvedPath);
  const mimeType = guessMimeType(resolvedPath);

  if (!mimeType) {
    throw new Error(
      `Could not infer a valid MIME type for extension: '${path.extname(resolvedPath)}'`,
    );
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
