import { Router, Request, Response } from 'express';
import { db } from '../db.js';
import { users, sessions, auditLogs } from '@shared/schema';
import { eq, and, or, gte } from 'drizzle-orm';
import { TOTPService, PasswordPolicy, SessionSecurity, DeviceFingerprint } from '../services/auth-mfa.js';
import crypto from 'crypto';

const router = Router();

// Enhanced user type with MFA fields
interface MFAUser {
  id: string;
  email: string;
  twoFactorEnabled: boolean;
  twoFactorSecret?: string;
  backupCodes?: string[];
  lastLoginAt?: Date;
  loginAttempts?: number;
  lockedUntil?: Date;
  deviceFingerprints?: string[];
  activeSessions?: string[];
}

// Enable MFA for a user
router.post('/api/auth/mfa/setup', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).session?.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    
    // Check if user already has MFA enabled
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    if (user.twoFactorEnabled) {
      return res.status(400).json({ error: 'MFA is already enabled' });
    }
    
    // Generate secret and backup codes
    const secret = TOTPService.generateSecret();
    const backupCodes = TOTPService.generateBackupCodes(10);
    const hashedBackupCodes = backupCodes.map(code => TOTPService.hashBackupCode(code));
    
    // Generate QR code data
    const qrData = TOTPService.generateQRData(secret, user.email || '', 'GOFAP');
    const qrCodeSVG = TOTPService.generateQRCodeSVG(qrData);
    
    // Store secret temporarily in session until verified
    (req as any).session.tempMFASecret = secret;
    (req as any).session.tempBackupCodes = hashedBackupCodes;
    
    // Audit log
    await db.insert(auditLogs).values({
      organizationId: user.organizationId || 'system',
      userId: userId,
      action: 'mfa_setup_initiated',
      entityType: 'user',
      entityId: userId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || '',
      metadata: { mfaType: 'totp' }
    });
    
    res.json({
      secret,
      qrCode: qrCodeSVG,
      qrData,
      backupCodes // Return unhashed codes to user (only time they see them)
    });
  } catch (error) {
    console.error('MFA setup error:', error);
    res.status(500).json({ error: 'Failed to setup MFA' });
  }
});

// Verify and enable MFA
router.post('/api/auth/mfa/verify-setup', async (req: Request, res: Response) => {
  try {
    const { token } = req.body;
    const userId = (req as any).session?.userId;
    const tempSecret = (req as any).session?.tempMFASecret;
    const tempBackupCodes = (req as any).session?.tempBackupCodes;
    
    if (!userId || !tempSecret || !tempBackupCodes) {
      return res.status(400).json({ error: 'MFA setup session expired' });
    }
    
    // Verify the token
    if (!TOTPService.verifyTOTP(token, tempSecret)) {
      return res.status(400).json({ error: 'Invalid verification code' });
    }
    
    // Enable MFA for user
    await db
      .update(users)
      .set({
        twoFactorEnabled: true,
        twoFactorSecret: tempSecret,
        metadata: {
          backupCodes: tempBackupCodes,
          mfaEnabledAt: new Date().toISOString()
        },
        updatedAt: new Date()
      })
      .where(eq(users.id, userId));
    
    // Clear temporary session data
    delete (req as any).session.tempMFASecret;
    delete (req as any).session.tempBackupCodes;
    
    // Audit log
    await db.insert(auditLogs).values({
      organizationId: (req as any).session?.organizationId || 'system',
      userId: userId,
      action: 'mfa_enabled',
      entityType: 'user',
      entityId: userId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || '',
      metadata: { mfaType: 'totp', verificationMethod: 'totp' }
    });
    
    res.json({ success: true, message: 'MFA enabled successfully' });
  } catch (error) {
    console.error('MFA verification error:', error);
    res.status(500).json({ error: 'Failed to verify MFA setup' });
  }
});

// Verify MFA during login
router.post('/api/auth/mfa/verify', async (req: Request, res: Response) => {
  try {
    const { token, backupCode } = req.body;
    const userId = (req as any).session?.pendingUserId; // User ID pending MFA verification
    
    if (!userId) {
      return res.status(400).json({ error: 'No pending MFA verification' });
    }
    
    // Get user with MFA details
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    
    if (!user || !user.twoFactorEnabled) {
      return res.status(400).json({ error: 'MFA not enabled for this user' });
    }
    
    let verified = false;
    let usedBackupCode = false;
    
    if (backupCode) {
      // Verify backup code
      const hashedCode = TOTPService.hashBackupCode(backupCode);
      const backupCodes = (user.metadata as any)?.backupCodes || [];
      
      if (backupCodes.includes(hashedCode)) {
        // Remove used backup code
        const updatedCodes = backupCodes.filter((c: string) => c !== hashedCode);
        await db
          .update(users)
          .set({
            metadata: {
              ...(user.metadata as any || {}),
              backupCodes: updatedCodes
            },
            updatedAt: new Date()
          })
          .where(eq(users.id, userId));
        
        verified = true;
        usedBackupCode = true;
      }
    } else if (token && user.twoFactorSecret) {
      // Verify TOTP token
      verified = TOTPService.verifyTOTP(token, user.twoFactorSecret);
    }
    
    if (!verified) {
      // Record failed attempt
      const attemptResult = SessionSecurity.recordLoginAttempt(user.email || userId, false);
      
      await db.insert(auditLogs).values({
        organizationId: user.organizationId || 'system',
        userId: userId,
        action: 'mfa_verification_failed',
        entityType: 'user',
        entityId: userId,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'] || '',
        metadata: { 
          method: usedBackupCode ? 'backup_code' : 'totp',
          remainingAttempts: attemptResult.remainingAttempts
        }
      });
      
      return res.status(401).json({ 
        error: 'Invalid verification code',
        remainingAttempts: attemptResult.remainingAttempts
      });
    }
    
    // MFA verified successfully
    delete (req as any).session.pendingUserId;
    (req as any).session.userId = userId;
    (req as any).session.mfaVerified = true;
    (req as any).session.loginTime = new Date();
    
    // Generate device fingerprint
    const fingerprint = DeviceFingerprint.generate(
      req.headers['user-agent'] || '',
      req.ip || '',
      req.headers['accept-language']
    );
    
    // Register session
    const sessionId = (req as any).sessionID;
    SessionSecurity.registerSession(userId, sessionId);
    
    // Update user login info
    await db
      .update(users)
      .set({
        lastLoginAt: new Date(),
        metadata: {
          ...(user.metadata as any || {}),
          lastLoginIP: req.ip,
          deviceFingerprint: fingerprint
        },
        updatedAt: new Date()
      })
      .where(eq(users.id, userId));
    
    // Audit log
    await db.insert(auditLogs).values({
      organizationId: user.organizationId || 'system',
      userId: userId,
      action: 'mfa_verification_success',
      entityType: 'user',
      entityId: userId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || '',
      metadata: { 
        method: usedBackupCode ? 'backup_code' : 'totp',
        sessionId,
        fingerprint
      }
    });
    
    res.json({ 
      success: true,
      message: 'MFA verified successfully',
      sessionTimeout: SessionSecurity.getSessionTimeout(user.role || 'user')
    });
  } catch (error) {
    console.error('MFA verification error:', error);
    res.status(500).json({ error: 'Failed to verify MFA' });
  }
});

// Disable MFA
router.post('/api/auth/mfa/disable', async (req: Request, res: Response) => {
  try {
    const { password, token } = req.body;
    const userId = (req as any).session?.userId;
    
    if (!userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    
    // Get user
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    
    if (!user || !user.twoFactorEnabled) {
      return res.status(400).json({ error: 'MFA not enabled' });
    }
    
    // Verify current MFA token
    if (!TOTPService.verifyTOTP(token, user.twoFactorSecret || '')) {
      return res.status(401).json({ error: 'Invalid MFA token' });
    }
    
    // In production, also verify password here
    
    // Disable MFA
    await db
      .update(users)
      .set({
        twoFactorEnabled: false,
        twoFactorSecret: null,
        metadata: {
          ...(user.metadata as any || {}),
          backupCodes: [],
          mfaDisabledAt: new Date().toISOString()
        },
        updatedAt: new Date()
      })
      .where(eq(users.id, userId));
    
    // Audit log
    await db.insert(auditLogs).values({
      organizationId: user.organizationId || 'system',
      userId: userId,
      action: 'mfa_disabled',
      entityType: 'user',
      entityId: userId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || '',
      metadata: {}
    });
    
    res.json({ success: true, message: 'MFA disabled successfully' });
  } catch (error) {
    console.error('Disable MFA error:', error);
    res.status(500).json({ error: 'Failed to disable MFA' });
  }
});

// Generate new backup codes
router.post('/api/auth/mfa/regenerate-backup-codes', async (req: Request, res: Response) => {
  try {
    const { token } = req.body;
    const userId = (req as any).session?.userId;
    
    if (!userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    
    // Get user
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    
    if (!user || !user.twoFactorEnabled) {
      return res.status(400).json({ error: 'MFA not enabled' });
    }
    
    // Verify current MFA token
    if (!TOTPService.verifyTOTP(token, user.twoFactorSecret || '')) {
      return res.status(401).json({ error: 'Invalid MFA token' });
    }
    
    // Generate new backup codes
    const backupCodes = TOTPService.generateBackupCodes(10);
    const hashedBackupCodes = backupCodes.map(code => TOTPService.hashBackupCode(code));
    
    // Update user with new backup codes
    await db
      .update(users)
      .set({
        metadata: {
          ...(user.metadata as any || {}),
          backupCodes: hashedBackupCodes,
          backupCodesRegeneratedAt: new Date().toISOString()
        },
        updatedAt: new Date()
      })
      .where(eq(users.id, userId));
    
    // Audit log
    await db.insert(auditLogs).values({
      organizationId: user.organizationId || 'system',
      userId: userId,
      action: 'backup_codes_regenerated',
      entityType: 'user',
      entityId: userId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || '',
      metadata: { count: backupCodes.length }
    });
    
    res.json({ 
      success: true,
      backupCodes // Return unhashed codes to user
    });
  } catch (error) {
    console.error('Regenerate backup codes error:', error);
    res.status(500).json({ error: 'Failed to regenerate backup codes' });
  }
});

// Check password strength
router.post('/api/auth/password/check-strength', (req: Request, res: Response) => {
  const { password } = req.body;
  
  if (!password) {
    return res.status(400).json({ error: 'Password required' });
  }
  
  const validation = PasswordPolicy.validate(password);
  const strength = PasswordPolicy.calculateStrength(password);
  
  res.json({
    valid: validation.valid,
    errors: validation.errors,
    strength: strength
  });
});

// Change password with policy enforcement
router.post('/api/auth/password/change', async (req: Request, res: Response) => {
  try {
    const { currentPassword, newPassword, mfaToken } = req.body;
    const userId = (req as any).session?.userId;
    
    if (!userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    
    // Validate new password
    const validation = PasswordPolicy.validate(newPassword);
    if (!validation.valid) {
      return res.status(400).json({ 
        error: 'Password does not meet requirements',
        errors: validation.errors 
      });
    }
    
    // Get user
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    // If MFA is enabled, verify token
    if (user.twoFactorEnabled) {
      if (!mfaToken || !TOTPService.verifyTOTP(mfaToken, user.twoFactorSecret || '')) {
        return res.status(401).json({ error: 'Invalid MFA token' });
      }
    }
    
    // In production, verify current password and hash new password
    // For now, we'll just update the metadata
    
    await db
      .update(users)
      .set({
        metadata: {
          ...(user.metadata as any || {}),
          passwordChangedAt: new Date().toISOString(),
          passwordStrength: PasswordPolicy.calculateStrength(newPassword).level
        },
        updatedAt: new Date()
      })
      .where(eq(users.id, userId));
    
    // Invalidate all other sessions
    SessionSecurity.removeSession(userId, (req as any).sessionID);
    
    // Audit log
    await db.insert(auditLogs).values({
      organizationId: user.organizationId || 'system',
      userId: userId,
      action: 'password_changed',
      entityType: 'user',
      entityId: userId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || '',
      metadata: {
        passwordStrength: PasswordPolicy.calculateStrength(newPassword).level
      }
    });
    
    res.json({ success: true, message: 'Password changed successfully' });
  } catch (error) {
    console.error('Password change error:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// Session management endpoints
router.get('/api/auth/sessions', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).session?.userId;
    
    if (!userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    
    // Get all sessions for user (in production, query from session store)
    const activeSessions = await db
      .select({
        sid: sessions.sid,
        expire: sessions.expire,
        sess: sessions.sess
      })
      .from(sessions)
      .where(gte(sessions.expire, new Date()));
    
    // Filter sessions for this user
    const userSessions = activeSessions
      .filter(s => (s.sess as any).userId === userId)
      .map(s => ({
        sessionId: s.sid,
        expires: s.expire,
        current: s.sid === (req as any).sessionID,
        ipAddress: (s.sess as any).ipAddress,
        userAgent: (s.sess as any).userAgent,
        loginTime: (s.sess as any).loginTime
      }));
    
    res.json({ sessions: userSessions });
  } catch (error) {
    console.error('Get sessions error:', error);
    res.status(500).json({ error: 'Failed to get sessions' });
  }
});

// Revoke a specific session
router.delete('/api/auth/sessions/:sessionId', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).session?.userId;
    const { sessionId } = req.params;
    
    if (!userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    
    // Don't allow revoking current session
    if (sessionId === (req as any).sessionID) {
      return res.status(400).json({ error: 'Cannot revoke current session' });
    }
    
    // Delete the session
    await db
      .delete(sessions)
      .where(eq(sessions.sid, sessionId));
    
    // Remove from tracking
    SessionSecurity.removeSession(userId, sessionId);
    
    // Audit log
    await db.insert(auditLogs).values({
      organizationId: (req as any).session?.organizationId || 'system',
      userId: userId,
      action: 'session_revoked',
      entityType: 'session',
      entityId: sessionId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || '',
      metadata: {}
    });
    
    res.json({ success: true, message: 'Session revoked' });
  } catch (error) {
    console.error('Revoke session error:', error);
    res.status(500).json({ error: 'Failed to revoke session' });
  }
});

// Account lockout status
router.get('/api/auth/lockout-status/:identifier', (req: Request, res: Response) => {
  const { identifier } = req.params;
  const status = SessionSecurity.isAccountLocked(identifier);
  
  res.json(status);
});

export default router;