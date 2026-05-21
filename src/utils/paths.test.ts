import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { normalizeWirePath, resolveCanonicalPath, PathAccessViolationError } from './paths.js';

describe('Paths Utility Phase 2 Tests', () => {
  it('should normalize wire paths correctly', () => {
    expect(normalizeWirePath('file:///etc/hosts')).toBe('/etc/hosts');
    expect(normalizeWirePath('/etc/hosts')).toBe('/etc/hosts');
    expect(normalizeWirePath('file://localhost/etc/hosts')).toBe('/etc/hosts');
  });

  it('should resolve absolute paths correctly', () => {
    const cwd = process.cwd();
    const relative = 'src/utils/paths.ts';
    const canonical = resolveCanonicalPath(relative);
    expect(canonical).toBe(path.join(cwd, relative));
  });

  it('should resolve symlinks even if the final file does not exist', () => {
    const tempDir = path.resolve('temp_test_symlinks');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir);
    }
    const realTargetDir = path.join(tempDir, 'real_dir');
    if (!fs.existsSync(realTargetDir)) {
      fs.mkdirSync(realTargetDir);
    }

    const symlinkPath = path.join(tempDir, 'symlink_to_real');

    // Remove if exists
    try {
      fs.unlinkSync(symlinkPath);
    } catch {}

    try {
      // Create symlink pointing to real_dir
      fs.symlinkSync(realTargetDir, symlinkPath, 'dir');

      // Now, test non-existent file inside symlink path
      const nonExistentFile = path.join(symlinkPath, 'nonexistent_file.txt');
      const canonical = resolveCanonicalPath(nonExistentFile);

      expect(canonical).toBe(path.join(realTargetDir, 'nonexistent_file.txt'));
    } finally {
      try {
        fs.unlinkSync(symlinkPath);
      } catch {}
      try {
        fs.rmdirSync(realTargetDir);
      } catch {}
      try {
        fs.rmdirSync(tempDir);
      } catch {}
    }
  });

  it('should prevent path traversal / sandbox escape', () => {
    const workspaceRoot = path.resolve('test_sandbox_workspace');
    if (!fs.existsSync(workspaceRoot)) {
      fs.mkdirSync(workspaceRoot);
    }

    try {
      // Path inside workspace should be resolved and allowed
      const allowedFile = path.join(workspaceRoot, 'sub', 'file.txt');
      const canonicalAllowed = resolveCanonicalPath(allowedFile, [workspaceRoot]);
      expect(canonicalAllowed).toBe(allowedFile);

      // Path outside workspace should throw PathAccessViolationError
      const outsideFile = path.resolve('outside_file.txt');
      expect(() => {
        resolveCanonicalPath(outsideFile, [workspaceRoot]);
      }).toThrow(PathAccessViolationError);

      // Traversing path that resolves to outside workspace should throw
      const traversingFile = path.join(workspaceRoot, '..', 'outside_file.txt');
      expect(() => {
        resolveCanonicalPath(traversingFile, [workspaceRoot]);
      }).toThrow(PathAccessViolationError);
    } finally {
      try {
        fs.rmdirSync(path.join(workspaceRoot, 'sub'));
      } catch {}
      try {
        fs.rmdirSync(workspaceRoot);
      } catch {}
    }
  });

  it('should throw if a symlink resolves to a target outside the workspace', () => {
    const workspaceRoot = path.resolve('test_symlink_sandbox');
    const outsideTargetDir = path.resolve('test_outside_target');

    if (!fs.existsSync(workspaceRoot)) {
      fs.mkdirSync(workspaceRoot);
    }
    if (!fs.existsSync(outsideTargetDir)) {
      fs.mkdirSync(outsideTargetDir);
    }

    const symlinkPath = path.join(workspaceRoot, 'escaped_symlink');

    try {
      fs.symlinkSync(outsideTargetDir, symlinkPath, 'dir');

      // The symlink is located inside workspaceRoot, but it points outside.
      // Resolving paths under it should detect sandbox escape!
      const escapedFilePath = path.join(symlinkPath, 'secret.txt');

      expect(() => {
        resolveCanonicalPath(escapedFilePath, [workspaceRoot]);
      }).toThrow(PathAccessViolationError);
    } finally {
      try {
        fs.unlinkSync(symlinkPath);
      } catch {}
      try {
        fs.rmdirSync(workspaceRoot);
      } catch {}
      try {
        fs.rmdirSync(outsideTargetDir);
      } catch {}
    }
  });
});
