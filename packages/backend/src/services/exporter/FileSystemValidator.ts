import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';

/**
 * Structured log entry for validation operations
 */
export interface ValidationLogEntry {
  timestamp: Date;
  level: 'info' | 'warning' | 'error';
  operation: string;
  message: string;
  filePath?: string;
  errorCode?: string;
  details?: any;
}

/**
 * Logger for validation operations
 */
class ValidationLogger {
  private logs: ValidationLogEntry[] = [];

  log(
    level: 'info' | 'warning' | 'error',
    operation: string,
    message: string,
    context?: {
      filePath?: string;
      errorCode?: string;
      details?: any;
    }
  ): void {
    const entry: ValidationLogEntry = {
      timestamp: new Date(),
      level,
      operation,
      message,
      ...context
    };
    this.logs.push(entry);
    
    // Also log to console for immediate visibility
    const logMessage = `[${entry.timestamp.toISOString()}] [${level.toUpperCase()}] [${operation}] ${message}`;
    if (level === 'error') {
      console.error(logMessage, context?.details || '');
    } else if (level === 'warning') {
      console.warn(logMessage);
    } else {
      console.log(logMessage);
    }
  }

  getLogs(): ValidationLogEntry[] {
    return [...this.logs];
  }

  getErrorLogs(): ValidationLogEntry[] {
    return this.logs.filter(log => log.level === 'error');
  }

  clearLogs(): void {
    this.logs = [];
  }
}

/**
 * Result of directory validation
 */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Result of disk space check
 */
export interface SpaceCheckResult {
  available: number;
  required: number;
  sufficient: boolean;
  percentageAvailable: number;
}

/**
 * File system types
 */
export type FileSystemType = 'NTFS' | 'FAT32' | 'exFAT' | 'APFS' | 'HFS+' | 'ext4' | 'ext3' | 'unknown';

/**
 * File System Validator
 * Validates file system paths and permissions before operations
 */
export class FileSystemValidator {
  private logger: ValidationLogger;

  constructor() {
    this.logger = new ValidationLogger();
    this.logger.log('info', 'initialization', 'FileSystemValidator initialized');
  }

  /**
   * Validate a directory for export operations
   * @param dirPath - Directory path to validate
   * @returns Validation result with errors and warnings
   */
  async validateDirectory(dirPath: string): Promise<ValidationResult> {
    this.logger.log('info', 'validate_directory', `Validating directory: ${dirPath}`, {
      filePath: dirPath
    });

    const errors: string[] = [];
    const warnings: string[] = [];

    // Validate path format
    const formatValidation = this.validatePathFormat(dirPath);
    if (!formatValidation.valid) {
      errors.push(...formatValidation.errors);
      warnings.push(...formatValidation.warnings);
      
      // Log each format error with appropriate error code
      formatValidation.errors.forEach(error => {
        let errorCode = 'INVALID_PATH_FORMAT';
        if (error.includes('empty')) {
          errorCode = 'EMPTY_PATH';
        } else if (error.includes('absolute')) {
          errorCode = 'RELATIVE_PATH';
        } else if (error.includes('length')) {
          errorCode = 'PATH_TOO_LONG';
        } else if (error.includes('invalid characters')) {
          errorCode = 'INVALID_CHARACTERS';
        } else if (error.includes('null bytes')) {
          errorCode = 'NULL_BYTES_IN_PATH';
        }
        
        this.logger.log('error', 'path_format_invalid', error, {
          filePath: dirPath,
          errorCode,
          details: { originalError: error }
        });
      });
    }

    // If path format is invalid, return early
    if (errors.length > 0) {
      this.logger.log('error', 'validation_failed', `Directory validation failed: ${dirPath}`, {
        filePath: dirPath,
        details: { errors, warnings }
      });
      return { valid: false, errors, warnings };
    }

    try {
      // Check if path exists
      await fs.access(dirPath);
      this.logger.log('info', 'path_exists', `Directory exists: ${dirPath}`, {
        filePath: dirPath
      });

      // Check if it's a directory
      const stats = await fs.stat(dirPath);
      if (!stats.isDirectory()) {
        const error = 'Path must be a directory, not a file';
        errors.push(error);
        this.logger.log('error', 'not_a_directory', error, {
          filePath: dirPath,
          errorCode: 'NOT_A_DIRECTORY'
        });
      }

      // Check write permissions
      const hasWritePermission = await this.checkWritePermission(dirPath);
      if (!hasWritePermission) {
        const error = 'No write permission for the specified directory';
        errors.push(error);
        this.logger.log('error', 'no_write_permission', error, {
          filePath: dirPath,
          errorCode: 'NO_WRITE_PERMISSION'
        });
      } else {
        this.logger.log('info', 'write_permission_verified', `Write permission verified for: ${dirPath}`, {
          filePath: dirPath
        });
      }
    } catch (error: any) {
      if (error.code === 'ENOENT') {
        const errorMsg = 'Directory does not exist';
        errors.push(errorMsg);
        this.logger.log('error', 'directory_not_found', errorMsg, {
          filePath: dirPath,
          errorCode: 'ENOENT'
        });
      } else if (error.code === 'EACCES') {
        const errorMsg = 'Access denied to directory';
        errors.push(errorMsg);
        this.logger.log('error', 'access_denied', errorMsg, {
          filePath: dirPath,
          errorCode: 'EACCES'
        });
      } else {
        const errorMsg = `Cannot access directory: ${error.message}`;
        errors.push(errorMsg);
        this.logger.log('error', 'access_error', errorMsg, {
          filePath: dirPath,
          errorCode: error.code || 'ACCESS_ERROR',
          details: error
        });
      }
    }

    const result = {
      valid: errors.length === 0,
      errors,
      warnings
    };

    if (result.valid) {
      this.logger.log('info', 'validation_success', `Directory validation successful: ${dirPath}`, {
        filePath: dirPath
      });
    } else {
      this.logger.log('error', 'validation_failed', `Directory validation failed: ${dirPath}`, {
        filePath: dirPath,
        details: { errors, warnings }
      });
    }

    return result;
  }

  /**
   * Check if the current process has write permission for a directory
   * @param dirPath - Directory path to check
   * @returns True if write permission exists, false otherwise
   */
  async checkWritePermission(dirPath: string): Promise<boolean> {
    const testFileName = `.write_test_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const testFilePath = path.join(dirPath, testFileName);

    try {
      // Attempt to create a test file
      await fs.writeFile(testFilePath, 'test', 'utf-8');
      
      // Clean up test file
      await fs.unlink(testFilePath);
      
      return true;
    } catch (error: any) {
      return false;
    }
  }

  /**
   * Check available disk space and compare with required space
   * @param dirPath - Directory path to check
   * @param requiredBytes - Required space in bytes
   * @returns Space check result with availability details
   */
  async checkDiskSpace(dirPath: string, requiredBytes: number): Promise<SpaceCheckResult> {
    this.logger.log('info', 'check_disk_space', `Checking disk space for: ${dirPath}`, {
      filePath: dirPath,
      details: { requiredBytes }
    });

    try {
      // Get disk space information
      // Note: Node.js doesn't have a built-in cross-platform way to check disk space
      // We'll use a platform-specific approach
      
      let availableBytes = 0;
      
      if (os.platform() === 'win32') {
        // Windows: Use fsutil or wmic (requires child_process)
        // For now, we'll use a simplified approach with fs.statfs if available
        // In production, you might want to use a library like 'check-disk-space'
        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);
        
        try {
          // Get drive letter from path
          const driveLetter = path.parse(dirPath).root;
          const { stdout } = await execAsync(`fsutil volume diskfree ${driveLetter}`);
          
          // Parse output: "Total # of free bytes        : 123456789"
          const match = stdout.match(/Total # of free bytes\s+:\s+(\d+)/);
          if (match) {
            availableBytes = parseInt(match[1], 10);
            this.logger.log('info', 'disk_space_retrieved', `Disk space retrieved: ${availableBytes} bytes available`, {
              filePath: dirPath,
              details: { availableBytes, requiredBytes }
            });
          }
        } catch (error: any) {
          // Fallback: assume sufficient space if we can't determine
          availableBytes = requiredBytes * 2;
          this.logger.log('warning', 'disk_space_check_failed', `Could not determine disk space, assuming sufficient: ${error.message}`, {
            filePath: dirPath,
            details: error
          });
        }
      } else {
        // Unix-like systems: Use df command
        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);
        
        try {
          const { stdout } = await execAsync(`df -k "${dirPath}" | tail -1 | awk '{print $4}'`);
          const availableKB = parseInt(stdout.trim(), 10);
          availableBytes = availableKB * 1024;
          this.logger.log('info', 'disk_space_retrieved', `Disk space retrieved: ${availableBytes} bytes available`, {
            filePath: dirPath,
            details: { availableBytes, requiredBytes }
          });
        } catch (error: any) {
          // Fallback: assume sufficient space if we can't determine
          availableBytes = requiredBytes * 2;
          this.logger.log('warning', 'disk_space_check_failed', `Could not determine disk space, assuming sufficient: ${error.message}`, {
            filePath: dirPath,
            details: error
          });
        }
      }

      const sufficient = availableBytes >= requiredBytes;
      const percentageAvailable = requiredBytes > 0 
        ? (availableBytes / requiredBytes) * 100 
        : 100;

      if (!sufficient) {
        this.logger.log('error', 'insufficient_disk_space', `Insufficient disk space: ${availableBytes} bytes available, ${requiredBytes} bytes required`, {
          filePath: dirPath,
          errorCode: 'INSUFFICIENT_DISK_SPACE',
          details: { availableBytes, requiredBytes, percentageAvailable }
        });
      } else {
        this.logger.log('info', 'disk_space_sufficient', `Sufficient disk space available: ${availableBytes} bytes`, {
          filePath: dirPath,
          details: { availableBytes, requiredBytes, percentageAvailable }
        });
      }

      return {
        available: availableBytes,
        required: requiredBytes,
        sufficient,
        percentageAvailable
      };
    } catch (error: any) {
      this.logger.log('error', 'disk_space_check_error', `Error checking disk space: ${error.message}`, {
        filePath: dirPath,
        errorCode: 'DISK_SPACE_CHECK_ERROR',
        details: error
      });
      // If we can't determine disk space, assume it's sufficient
      // This prevents blocking operations when disk space check fails
      return {
        available: requiredBytes * 2,
        required: requiredBytes,
        sufficient: true,
        percentageAvailable: 200
      };
    }
  }

  /**
   * Validate path format and structure
   * @param dirPath - Path to validate
   * @returns Validation result
   */
  validatePathFormat(dirPath: string): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check if path is empty
    if (!dirPath || dirPath.trim().length === 0) {
      errors.push('Path cannot be empty');
      return { valid: false, errors, warnings };
    }

    const trimmedPath = dirPath.trim();

    // Check if path is absolute
    if (!path.isAbsolute(trimmedPath)) {
      errors.push('Path must be absolute, not relative');
    }

    // Check path length based on OS
    const platform = os.platform();
    if (platform === 'win32') {
      // Windows has a 260 character limit for paths (MAX_PATH)
      // But with long path support, it can be up to 32,767
      if (trimmedPath.length > 260) {
        warnings.push('Path exceeds 260 characters. Long path support may be required on Windows.');
      }
      if (trimmedPath.length > 32767) {
        errors.push('Path exceeds maximum Windows path length (32,767 characters)');
      }
    } else {
      // Unix-like systems typically have a 4096 character limit
      if (trimmedPath.length > 4096) {
        errors.push('Path exceeds maximum path length (4,096 characters)');
      }
    }

    // Check for invalid characters in path
    // Note: This is a basic check; actual invalid characters depend on the file system
    if (platform === 'win32') {
      // Windows doesn't allow: < > : " | ? *
      // But these are allowed in the path itself (except in filenames)
      const invalidChars = /[<>"|?*]/;
      if (invalidChars.test(trimmedPath)) {
        errors.push('Path contains invalid characters for Windows');
      }
    }

    // Check for null bytes (invalid on all platforms)
    if (trimmedPath.includes('\0')) {
      errors.push('Path contains null bytes');
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }

  /**
   * Get file system type for a given path
   * @param dirPath - Directory path
   * @returns File system type
   */
  async getFileSystemType(dirPath: string): Promise<FileSystemType> {
    try {
      const platform = os.platform();
      
      if (platform === 'win32') {
        // Windows: Use fsutil to get file system type
        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);
        
        try {
          const driveLetter = path.parse(dirPath).root;
          const { stdout } = await execAsync(`fsutil fsinfo volumeinfo ${driveLetter}`);
          
          if (stdout.includes('NTFS')) return 'NTFS';
          if (stdout.includes('FAT32')) return 'FAT32';
          if (stdout.includes('exFAT')) return 'exFAT';
        } catch {
          return 'unknown';
        }
      } else if (platform === 'darwin') {
        // macOS: Use diskutil
        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);
        
        try {
          const { stdout } = await execAsync(`df -T "${dirPath}" | tail -1 | awk '{print $2}'`);
          const fsType = stdout.trim().toLowerCase();
          
          if (fsType.includes('apfs')) return 'APFS';
          if (fsType.includes('hfs')) return 'HFS+';
        } catch {
          return 'unknown';
        }
      } else {
        // Linux: Use df -T
        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);
        
        try {
          const { stdout } = await execAsync(`df -T "${dirPath}" | tail -1 | awk '{print $2}'`);
          const fsType = stdout.trim().toLowerCase();
          
          if (fsType.includes('ext4')) return 'ext4';
          if (fsType.includes('ext3')) return 'ext3';
        } catch {
          return 'unknown';
        }
      }
      
      return 'unknown';
    } catch {
      return 'unknown';
    }
  }

    /**
     * Get all validation logs
     * @returns Array of log entries
     */
    getLogs(): ValidationLogEntry[] {
      return this.logger.getLogs();
    }

    /**
     * Get error logs only
     * @returns Array of error log entries
     */
    getErrorLogs(): ValidationLogEntry[] {
      return this.logger.getErrorLogs();
    }

    /**
     * Clear all logs
     */
    clearLogs(): void {
      this.logger.clearLogs();
    }

}
