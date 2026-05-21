export declare class FileNotFoundError extends Error {
    constructor(message: string);
}
export declare class IsADirectoryError extends Error {
    constructor(message: string);
}
export declare class PermissionError extends Error {
    constructor(message: string);
}
export declare class OSError extends Error {
    constructor(message: string);
}
/**
 * Robustly loads local file bytes with comprehensive error wrapping.
 *
 * @param filePath The path to read.
 * @param allowedWorkspaces Optional array of allowed workspace directories.
 * @returns The file content as a Buffer.
 */
export declare function _read_file_safely(filePath: string, workspaces?: string[]): Buffer;
