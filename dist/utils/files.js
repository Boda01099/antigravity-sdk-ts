// Copyright 2026 Boda
//
// Licensed under the MIT License.
import * as fs from 'fs';
import { resolveCanonicalPath, PathAccessViolationError } from './paths.js';
export class FileNotFoundError extends Error {
    constructor(message) {
        super(message);
        this.name = 'FileNotFoundError';
    }
}
export class IsADirectoryError extends Error {
    constructor(message) {
        super(message);
        this.name = 'IsADirectoryError';
    }
}
export class PermissionError extends Error {
    constructor(message) {
        super(message);
        this.name = 'PermissionError';
    }
}
export class OSError extends Error {
    constructor(message) {
        super(message);
        this.name = 'OSError';
    }
}
/**
 * Robustly loads local file bytes with comprehensive error wrapping.
 *
 * @param filePath The path to read.
 * @param allowedWorkspaces Optional array of allowed workspace directories.
 * @returns The file content as a Buffer.
 */
export function _read_file_safely(filePath, workspaces) {
    try {
        const canonicalPath = resolveCanonicalPath(filePath, workspaces);
        const stats = fs.statSync(canonicalPath);
        if (stats.isDirectory()) {
            throw new IsADirectoryError(`Path is a directory, not a file: '${canonicalPath}'`);
        }
        return fs.readFileSync(canonicalPath);
    }
    catch (error) {
        if (error instanceof IsADirectoryError ||
            error instanceof PathAccessViolationError ||
            error.name === 'PathAccessViolationError') {
            throw error;
        }
        if (error.code === 'ENOENT') {
            throw new FileNotFoundError(`File not found at path: '${filePath}'`);
        }
        if (error.code === 'EACCES') {
            throw new PermissionError(`Permission denied when reading path: '${filePath}'`);
        }
        throw new OSError(`Failed to read file at path '${filePath}': ${error.message}`);
    }
}
