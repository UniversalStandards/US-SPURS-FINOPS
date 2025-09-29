import crypto from 'crypto';
import { nanoid } from 'nanoid';

// TOTP (Time-based One-Time Password) Implementation
export class TOTPService {
  private static readonly DIGITS = 6;
  private static readonly PERIOD = 30; // seconds
  private static readonly ALGORITHM = 'sha1';
  
  // Generate a new secret for a user
  static generateSecret(): string {
    // Generate 160-bit secret (20 bytes) for TOTP
    return crypto.randomBytes(20).toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }
  
  // Generate backup codes for account recovery
  static generateBackupCodes(count: number = 10): string[] {
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
      // Generate 8-character backup codes
      codes.push(nanoid(8).toUpperCase());
    }
    return codes;
  }
  
  // Hash backup codes for storage
  static hashBackupCode(code: string): string {
    return crypto
      .createHash('sha256')
      .update(code.toUpperCase())
      .digest('hex');
  }
  
  // Generate TOTP token
  static generateTOTP(secret: string, window: number = 0): string {
    const counter = Math.floor(Date.now() / 1000 / this.PERIOD) + window;
    const hmac = crypto.createHmac(this.ALGORITHM, Buffer.from(secret, 'base64'));
    
    // Convert counter to 8-byte buffer
    const counterBuffer = Buffer.allocUnsafe(8);
    counterBuffer.writeBigInt64BE(BigInt(counter));
    
    hmac.update(counterBuffer);
    const hash = hmac.digest();
    
    // Dynamic truncation
    const offset = hash[hash.length - 1] & 0x0f;
    const code = (
      ((hash[offset] & 0x7f) << 24) |
      ((hash[offset + 1] & 0xff) << 16) |
      ((hash[offset + 2] & 0xff) << 8) |
      (hash[offset + 3] & 0xff)
    ) % Math.pow(10, this.DIGITS);
    
    return code.toString().padStart(this.DIGITS, '0');
  }
  
  // Verify TOTP token
  static verifyTOTP(token: string, secret: string, windowSize: number = 1): boolean {
    // Check current window and adjacent windows for clock skew
    for (let i = -windowSize; i <= windowSize; i++) {
      const expectedToken = this.generateTOTP(secret, i);
      if (token === expectedToken) {
        return true;
      }
    }
    return false;
  }
  
  // Generate QR code data for authenticator apps
  static generateQRData(
    secret: string, 
    email: string, 
    issuer: string = 'GOFAP'
  ): string {
    const encodedEmail = encodeURIComponent(email);
    const encodedIssuer = encodeURIComponent(issuer);
    const encodedSecret = secret.replace(/=/g, '');
    
    return `otpauth://totp/${encodedIssuer}:${encodedEmail}?secret=${encodedSecret}&issuer=${encodedIssuer}&algorithm=SHA1&digits=6&period=30`;
  }
  
  // Generate QR code as SVG (no external dependencies needed)
  static generateQRCodeSVG(data: string): string {
    // Simple QR code implementation using basic patterns
    // This is a simplified version - in production you'd use a proper QR library
    const modules = this.generateQRModules(data);
    const size = modules.length;
    const scale = 8;
    const margin = 4;
    const actualSize = size * scale + margin * 2;
    
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${actualSize}" height="${actualSize}" viewBox="0 0 ${actualSize} ${actualSize}">`;
    svg += `<rect width="${actualSize}" height="${actualSize}" fill="white"/>`;
    
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (modules[y][x]) {
          svg += `<rect x="${x * scale + margin}" y="${y * scale + margin}" width="${scale}" height="${scale}" fill="black"/>`;
        }
      }
    }
    
    svg += '</svg>';
    return svg;
  }
  
  private static generateQRModules(data: string): boolean[][] {
    // Simplified QR code generation (Level L, Version 3)
    // In production, use a proper QR code library
    const size = 29; // Version 3 QR code
    const modules: boolean[][] = Array(size).fill(null).map(() => Array(size).fill(false));
    
    // Add finder patterns
    this.addFinderPattern(modules, 0, 0);
    this.addFinderPattern(modules, size - 7, 0);
    this.addFinderPattern(modules, 0, size - 7);
    
    // Add timing patterns
    for (let i = 8; i < size - 8; i++) {
      modules[6][i] = i % 2 === 0;
      modules[i][6] = i % 2 === 0;
    }
    
    // Add dark module
    modules[4 * 3 + 9][8] = true;
    
    // Encode data (simplified - just creates a pattern based on data hash)
    const hash = crypto.createHash('sha256').update(data).digest();
    let hashIndex = 0;
    
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // Skip special patterns
        if ((x < 9 && y < 9) || (x >= size - 8 && y < 9) || (x < 9 && y >= size - 8)) {
          continue;
        }
        if (x === 6 || y === 6) continue;
        
        // Use hash to determine module state
        const byte = hash[hashIndex % hash.length];
        const bit = (hashIndex / hash.length) % 8;
        modules[y][x] = (byte & (1 << bit)) !== 0;
        hashIndex++;
      }
    }
    
    return modules;
  }
  
  private static addFinderPattern(modules: boolean[][], row: number, col: number): void {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        modules[row + r][col + c] = 
          (r === 0 || r === 6 || c === 0 || c === 6) || 
          (r >= 2 && r <= 4 && c >= 2 && c <= 4);
      }
    }
  }
}

// Password strength checker
export class PasswordPolicy {
  static readonly MIN_LENGTH = 12;
  static readonly REQUIRE_UPPERCASE = true;
  static readonly REQUIRE_LOWERCASE = true;
  static readonly REQUIRE_NUMBERS = true;
  static readonly REQUIRE_SPECIAL = true;
  static readonly SPECIAL_CHARS = '!@#$%^&*()_+-=[]{}|;:,.<>?';
  static readonly MAX_REPEATED_CHARS = 3;
  static readonly MIN_UNIQUE_CHARS = 6;
  
  static validate(password: string): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    if (password.length < this.MIN_LENGTH) {
      errors.push(`Password must be at least ${this.MIN_LENGTH} characters`);
    }
    
    if (this.REQUIRE_UPPERCASE && !/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }
    
    if (this.REQUIRE_LOWERCASE && !/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }
    
    if (this.REQUIRE_NUMBERS && !/\d/.test(password)) {
      errors.push('Password must contain at least one number');
    }
    
    if (this.REQUIRE_SPECIAL && !new RegExp(`[${this.SPECIAL_CHARS.replace(/[\[\]\\]/g, '\\$&')}]`).test(password)) {
      errors.push('Password must contain at least one special character');
    }
    
    // Check for repeated characters
    const repeatedRegex = new RegExp(`(.)\\1{${this.MAX_REPEATED_CHARS},}`);
    if (repeatedRegex.test(password)) {
      errors.push(`Password cannot contain more than ${this.MAX_REPEATED_CHARS} repeated characters`);
    }
    
    // Check for unique characters
    const uniqueChars = new Set(password).size;
    if (uniqueChars < this.MIN_UNIQUE_CHARS) {
      errors.push(`Password must contain at least ${this.MIN_UNIQUE_CHARS} unique characters`);
    }
    
    // Check for common patterns
    if (this.containsCommonPatterns(password)) {
      errors.push('Password contains common patterns or sequences');
    }
    
    return { valid: errors.length === 0, errors };
  }
  
  private static containsCommonPatterns(password: string): boolean {
    const commonPatterns = [
      '12345', '23456', '34567', '45678', '56789', '67890',
      'abcde', 'bcdef', 'cdefg', 'defgh', 'efghi', 'fghij',
      'qwert', 'werty', 'ertyu', 'rtyui', 'tyuio', 'yuiop',
      'asdfg', 'sdfgh', 'dfghj', 'fghjk', 'ghjkl',
      'zxcvb', 'xcvbn', 'cvbnm'
    ];
    
    const lowerPassword = password.toLowerCase();
    return commonPatterns.some(pattern => lowerPassword.includes(pattern));
  }
  
  static calculateStrength(password: string): {
    score: number;
    level: 'weak' | 'fair' | 'good' | 'strong' | 'very-strong';
  } {
    let score = 0;
    
    // Length scoring
    if (password.length >= 8) score += 10;
    if (password.length >= 12) score += 10;
    if (password.length >= 16) score += 10;
    if (password.length >= 20) score += 10;
    
    // Character diversity
    if (/[a-z]/.test(password)) score += 10;
    if (/[A-Z]/.test(password)) score += 10;
    if (/\d/.test(password)) score += 10;
    if (new RegExp(`[${this.SPECIAL_CHARS.replace(/[\[\]\\]/g, '\\$&')}]`).test(password)) score += 20;
    
    // Bonus for mixing character types
    const hasLower = /[a-z]/.test(password);
    const hasUpper = /[A-Z]/.test(password);
    const hasNumber = /\d/.test(password);
    const hasSpecial = new RegExp(`[${this.SPECIAL_CHARS.replace(/[\[\]\\]/g, '\\$&')}]`).test(password);
    const typeCount = [hasLower, hasUpper, hasNumber, hasSpecial].filter(Boolean).length;
    
    if (typeCount >= 3) score += 10;
    if (typeCount === 4) score += 10;
    
    // Deductions
    if (this.containsCommonPatterns(password)) score -= 20;
    if (/(.)\1{3,}/.test(password)) score -= 20; // Repeated characters
    
    // Ensure score is between 0 and 100
    score = Math.max(0, Math.min(100, score));
    
    let level: 'weak' | 'fair' | 'good' | 'strong' | 'very-strong';
    if (score < 20) level = 'weak';
    else if (score < 40) level = 'fair';
    else if (score < 60) level = 'good';
    else if (score < 80) level = 'strong';
    else level = 'very-strong';
    
    return { score, level };
  }
}

// Session security service
export class SessionSecurity {
  static readonly DEFAULT_TIMEOUT = 30 * 60 * 1000; // 30 minutes
  static readonly ADMIN_TIMEOUT = 15 * 60 * 1000; // 15 minutes for admin
  static readonly MAX_CONCURRENT_SESSIONS = 3;
  static readonly MAX_LOGIN_ATTEMPTS = 5;
  static readonly LOCKOUT_DURATION = 30 * 60 * 1000; // 30 minutes
  
  // Track login attempts (in production, store in database)
  private static loginAttempts = new Map<string, {
    count: number;
    firstAttempt: Date;
    lockedUntil?: Date;
  }>();
  
  // Track active sessions (in production, store in Redis)
  private static activeSessions = new Map<string, Set<string>>();
  
  static recordLoginAttempt(identifier: string, success: boolean): {
    allowed: boolean;
    lockedUntil?: Date;
    remainingAttempts?: number;
  } {
    if (success) {
      this.loginAttempts.delete(identifier);
      return { allowed: true };
    }
    
    const attempts = this.loginAttempts.get(identifier) || {
      count: 0,
      firstAttempt: new Date()
    };
    
    // Reset if first attempt was more than 1 hour ago
    if (Date.now() - attempts.firstAttempt.getTime() > 60 * 60 * 1000) {
      attempts.count = 0;
      attempts.firstAttempt = new Date();
    }
    
    attempts.count++;
    
    if (attempts.count >= this.MAX_LOGIN_ATTEMPTS) {
      attempts.lockedUntil = new Date(Date.now() + this.LOCKOUT_DURATION);
      this.loginAttempts.set(identifier, attempts);
      return {
        allowed: false,
        lockedUntil: attempts.lockedUntil,
        remainingAttempts: 0
      };
    }
    
    this.loginAttempts.set(identifier, attempts);
    return {
      allowed: true,
      remainingAttempts: this.MAX_LOGIN_ATTEMPTS - attempts.count
    };
  }
  
  static isAccountLocked(identifier: string): {
    locked: boolean;
    lockedUntil?: Date;
  } {
    const attempts = this.loginAttempts.get(identifier);
    if (!attempts || !attempts.lockedUntil) {
      return { locked: false };
    }
    
    if (Date.now() > attempts.lockedUntil.getTime()) {
      this.loginAttempts.delete(identifier);
      return { locked: false };
    }
    
    return { locked: true, lockedUntil: attempts.lockedUntil };
  }
  
  static registerSession(userId: string, sessionId: string): {
    allowed: boolean;
    reason?: string;
  } {
    const userSessions = this.activeSessions.get(userId) || new Set();
    
    if (userSessions.size >= this.MAX_CONCURRENT_SESSIONS) {
      // Remove oldest session (in production, track session creation time)
      const oldestSession = userSessions.values().next().value;
      if (oldestSession) {
        userSessions.delete(oldestSession);
      }
    }
    
    userSessions.add(sessionId);
    this.activeSessions.set(userId, userSessions);
    
    return { allowed: true };
  }
  
  static removeSession(userId: string, sessionId: string): void {
    const userSessions = this.activeSessions.get(userId);
    if (userSessions) {
      userSessions.delete(sessionId);
      if (userSessions.size === 0) {
        this.activeSessions.delete(userId);
      }
    }
  }
  
  static getSessionTimeout(role: string): number {
    if (role === 'admin' || role === 'super-admin') {
      return this.ADMIN_TIMEOUT;
    }
    return this.DEFAULT_TIMEOUT;
  }
  
  static generateSessionToken(): string {
    return nanoid(32);
  }
  
  static generateCSRFToken(): string {
    return nanoid(24);
  }
}

// Device fingerprinting for additional security
export class DeviceFingerprint {
  static generate(userAgent: string, ipAddress: string, acceptLanguage?: string): string {
    const data = JSON.stringify({
      userAgent: userAgent || 'unknown',
      ipAddress: (ipAddress || '0.0.0.0').replace(/\d+$/, '0'), // Anonymize last octet
      language: acceptLanguage?.split(',')[0] || 'en'
    });
    
    return crypto
      .createHash('sha256')
      .update(data)
      .digest('hex')
      .substring(0, 16);
  }
  
  static verify(storedFingerprint: string, currentFingerprint: string): boolean {
    return storedFingerprint === currentFingerprint;
  }
}

// Biometric authentication support (for mobile/desktop apps)
export class BiometricAuth {
  // Generate challenge for WebAuthn
  static generateChallenge(): string {
    return crypto.randomBytes(32).toString('base64url');
  }
  
  // Verify WebAuthn response (simplified - use proper WebAuthn library in production)
  static verifyWebAuthnResponse(
    challenge: string,
    response: any,
    publicKey: string
  ): boolean {
    // In production, use a proper WebAuthn library like @simplewebauthn/server
    // This is a placeholder for the verification logic
    try {
      // Verify that the challenge matches
      // Verify the signature using the public key
      // Check the authenticator data
      return true; // Placeholder
    } catch {
      return false;
    }
  }
}

export default {
  TOTPService,
  PasswordPolicy,
  SessionSecurity,
  DeviceFingerprint,
  BiometricAuth
};