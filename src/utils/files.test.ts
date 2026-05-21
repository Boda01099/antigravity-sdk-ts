import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
  _read_file_safely,
  FileNotFoundError,
  IsADirectoryError,
  PermissionError,
  OSError,
} from './files.js';
import { PathAccessViolationError } from './paths.js';

// Let's create control flags for the mock to avoid ESM read-only module export issues
let mockStatSyncError: any = null;
let mockReadFileSyncError: any = null;
let mockStatValue: any = null;

vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();
  return {
    ...actual,
    statSync: (p: any, options: any) => {
      if (mockStatSyncError) {
        throw mockStatSyncError;
      }
      if (mockStatValue) {
        return mockStatValue;
      }
      return actual.statSync(p, options);
    },
    readFileSync: (p: any, options: any) => {
      if (mockReadFileSyncError) {
        throw mockReadFileSyncError;
      }
      return actual.readFileSync(p, options);
    },
  };
});

describe('Files Utility Phase 2 Tests', () => {
  beforeEach(() => {
    mockStatSyncError = null;
    mockReadFileSyncError = null;
    mockStatValue = null;
  });

  it('should read file successfully if file exists', () => {
    const testFile = path.resolve('test_read_success.txt');
    fs.writeFileSync(testFile, 'hello safe reading');

    try {
      const buffer = _read_file_safely(testFile);
      expect(buffer.toString()).toBe('hello safe reading');
    } finally {
      if (fs.existsSync(testFile)) {
        fs.unlinkSync(testFile);
      }
    }
  });

  it('should throw FileNotFoundError when file does not exist', () => {
    const nonexistent = path.resolve('nonexistent_safe_file.txt');
    expect(() => {
      _read_file_safely(nonexistent);
    }).toThrow(FileNotFoundError);
  });

  it('should throw IsADirectoryError when target path is a directory', () => {
    const currentDir = process.cwd();
    expect(() => {
      _read_file_safely(currentDir);
    }).toThrow(IsADirectoryError);
  });

  it('should throw PermissionError when EACCES error is encountered', () => {
    mockStatValue = { isDirectory: () => false } as fs.Stats;
    const err = new Error('Permission denied') as any;
    err.code = 'EACCES';
    mockReadFileSyncError = err;

    expect(() => {
      _read_file_safely('dummy_path.txt');
    }).toThrow(PermissionError);
  });

  it('should throw OSError when a generic OS error is encountered', () => {
    mockStatValue = { isDirectory: () => false } as fs.Stats;
    const err = new Error('Disk failure') as any;
    err.code = 'EIO';
    mockReadFileSyncError = err;

    expect(() => {
      _read_file_safely('dummy_path.txt');
    }).toThrow(OSError);
  });

  it('should validate allowed workspaces and throw PathAccessViolationError for outside paths', () => {
    const workspaceRoot = path.resolve('test_files_sandbox');
    if (!fs.existsSync(workspaceRoot)) {
      fs.mkdirSync(workspaceRoot);
    }

    try {
      const allowedFile = path.join(workspaceRoot, 'inside.txt');
      fs.writeFileSync(allowedFile, 'inside');

      // Inside workspace: should succeed
      const buffer = _read_file_safely(allowedFile, [workspaceRoot]);
      expect(buffer.toString()).toBe('inside');

      // Outside workspace: should throw PathAccessViolationError
      const outsideFile = path.resolve('outside_file.txt');
      expect(() => {
        _read_file_safely(outsideFile, [workspaceRoot]);
      }).toThrow(PathAccessViolationError);
    } finally {
      try {
        fs.unlinkSync(path.join(workspaceRoot, 'inside.txt'));
      } catch {}
      try {
        fs.rmdirSync(workspaceRoot);
      } catch {}
    }
  });
});
