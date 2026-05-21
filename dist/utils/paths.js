// Copyright 2026 Boda
//
// Licensed under the MIT License.
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
export class PathAccessViolationError extends Error {
    constructor(message) {
        super(message);
        this.name = 'PathAccessViolationError';
    }
}
/**
 * Translates file URL transport representations (like file:/// URLs) to clean absolute filesystem paths.
 */
export function normalizeWirePath(filePath) {
    if (filePath.startsWith('file:')) {
        try {
            return fileURLToPath(new URL(filePath));
        }
        catch {
            try {
                return fileURLToPath(filePath);
            }
            catch {
                // Fallback if URL parsing fails
                return filePath.replace(/^file:\/\/\/?/, '/');
            }
        }
    }
    return filePath;
}
/**
 * Resolves the canonical absolute path of a file, resolving symlinks even for files/dirs
 * that do not exist yet by finding the closest existing ancestor directory.
 * If workspaces are provided, it throws a PathAccessViolationError if the resolved path
 * escapes the boundaries.
 */
export function resolveCanonicalPath(filePath, workspaces) {
    let resolvedPath = normalizeWirePath(filePath);
    // Resolve absolute path
    resolvedPath = path.resolve(resolvedPath);
    // Resolve symlinks. Since fs.realpathSync throws if the file does not exist,
    // we can traverse up the directory tree to find the longest existing ancestor,
    // resolve its realpath, and append the remaining non-existing segments.
    let existingPart = resolvedPath;
    let nonExistingPart = '';
    while (existingPart && existingPart !== path.dirname(existingPart)) {
        try {
            const stat = fs.lstatSync(existingPart);
            // It exists! Resolve its real path
            const realExisting = fs.realpathSync(existingPart);
            resolvedPath = nonExistingPart ? path.join(realExisting, nonExistingPart) : realExisting;
            break;
        }
        catch (err) {
            if (err.code === 'ENOENT') {
                const parent = path.dirname(existingPart);
                const base = path.basename(existingPart);
                nonExistingPart = nonExistingPart ? path.join(base, nonExistingPart) : base;
                existingPart = parent;
            }
            else {
                throw err;
            }
        }
    }
    // Double check path.resolve again
    resolvedPath = path.resolve(resolvedPath);
    // Prevent sandbox escape / path traversal if workspaces boundary is provided
    if (workspaces && workspaces.length > 0) {
        const canonicalWorkspaces = workspaces.map((ws) => {
            const absoluteWs = path.resolve(ws);
            try {
                if (fs.existsSync(absoluteWs)) {
                    return fs.realpathSync(absoluteWs);
                }
            }
            catch { }
            return absoluteWs;
        });
        const isInside = canonicalWorkspaces.some((ws) => {
            // Checks if resolvedPath is equal to ws or resolvedPath starts with ws + path.sep
            const relative = path.relative(ws, resolvedPath);
            return !relative.startsWith('..') && !path.isAbsolute(relative);
        });
        if (!isInside) {
            throw new PathAccessViolationError(`Access violation: Path '${resolvedPath}' escapes the allowed workspace boundaries: ${JSON.stringify(workspaces)}`);
        }
    }
    return resolvedPath;
}
