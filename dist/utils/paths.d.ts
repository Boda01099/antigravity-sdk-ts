export declare class PathAccessViolationError extends Error {
    constructor(message: string);
}
/**
 * Translates file URL transport representations (like file:/// URLs) to clean absolute filesystem paths.
 */
export declare function normalizeWirePath(filePath: string): string;
/**
 * Resolves the canonical absolute path of a file, resolving symlinks even for files/dirs
 * that do not exist yet by finding the closest existing ancestor directory.
 * If workspaces are provided, it throws a PathAccessViolationError if the resolved path
 * escapes the boundaries.
 */
export declare function resolveCanonicalPath(filePath: string, workspaces?: string[]): string;
