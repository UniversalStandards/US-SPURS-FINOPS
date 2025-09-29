import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { queryClient, apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Shield, Smartphone, Key, Copy, AlertTriangle, CheckCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface MFASetupResponse {
  secret: string;
  qrCode: string;
  qrData: string;
  backupCodes: string[];
}

export function MFASetup() {
  const [setupData, setSetupData] = useState<MFASetupResponse | null>(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [showBackupCodes, setShowBackupCodes] = useState(false);
  const [copiedBackupCodes, setCopiedBackupCodes] = useState(false);
  const { toast } = useToast();

  // Check MFA status
  const { data: userProfile } = useQuery({
    queryKey: ['/api/auth/user'],
  });

  // Setup MFA
  const setupMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('POST', '/api/auth/mfa/setup');
      return await res.json();
    },
    onSuccess: (data: MFASetupResponse) => {
      setSetupData(data);
      setShowBackupCodes(true);
    },
    onError: (error: any) => {
      toast({
        title: 'Setup Failed',
        description: error.message || 'Failed to initialize MFA setup',
        variant: 'destructive',
      });
    },
  });

  // Verify and enable MFA
  const verifyMutation = useMutation({
    mutationFn: async (token: string) => {
      const res = await apiRequest('POST', '/api/auth/mfa/verify-setup', { token });
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: 'MFA Enabled',
        description: 'Two-factor authentication has been enabled for your account',
      });
      queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
      setSetupData(null);
      setShowBackupCodes(false);
    },
    onError: (error: any) => {
      toast({
        title: 'Verification Failed',
        description: error.message || 'Invalid verification code',
        variant: 'destructive',
      });
    },
  });

  const copyBackupCodes = () => {
    if (setupData?.backupCodes) {
      navigator.clipboard.writeText(setupData.backupCodes.join('\n'));
      setCopiedBackupCodes(true);
      setTimeout(() => setCopiedBackupCodes(false), 3000);
      toast({
        title: 'Copied',
        description: 'Backup codes copied to clipboard',
      });
    }
  };

  if ((userProfile as any)?.twoFactorEnabled) {
    return (
      <Card data-testid="mfa-enabled-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-green-500" />
            Two-Factor Authentication
          </CardTitle>
          <CardDescription>
            Your account is protected with two-factor authentication
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 p-4 bg-green-50 dark:bg-green-900/20 rounded-lg">
            <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400" />
            <span className="text-sm text-green-800 dark:text-green-200">
              MFA is active and protecting your account
            </span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!setupData) {
    return (
      <Card data-testid="mfa-setup-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="w-5 h-5" />
            Two-Factor Authentication
          </CardTitle>
          <CardDescription>
            Add an extra layer of security to your account
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              Two-factor authentication (2FA) adds an additional layer of security to your account by requiring a code from your phone in addition to your password.
            </p>
            <ul className="space-y-1 text-sm text-muted-foreground">
              <li className="flex items-center gap-2">
                <Key className="w-4 h-4" />
                Protect against unauthorized access
              </li>
              <li className="flex items-center gap-2">
                <Smartphone className="w-4 h-4" />
                Use any authenticator app (Google Authenticator, Authy, etc.)
              </li>
            </ul>
          </div>
        </CardContent>
        <CardFooter>
          <Button 
            onClick={() => setupMutation.mutate()}
            disabled={setupMutation.isPending}
            data-testid="button-enable-mfa"
          >
            {setupMutation.isPending ? 'Setting up...' : 'Enable Two-Factor Authentication'}
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <>
      {/* Backup Codes Dialog */}
      <Dialog open={showBackupCodes} onOpenChange={setShowBackupCodes}>
        <DialogContent className="max-w-md" data-testid="dialog-backup-codes">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-yellow-500" />
              Save Your Backup Codes
            </DialogTitle>
            <DialogDescription>
              Store these codes in a safe place. You can use them to access your account if you lose your phone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                These codes will only be shown once. Each code can only be used once.
              </AlertDescription>
            </Alert>
            <div className="grid grid-cols-2 gap-2 p-4 bg-muted rounded-lg font-mono text-sm">
              {setupData?.backupCodes.map((code, index) => (
                <div key={index} data-testid={`backup-code-${index}`}>
                  {code}
                </div>
              ))}
            </div>
            <Button 
              variant="outline" 
              className="w-full"
              onClick={copyBackupCodes}
              data-testid="button-copy-codes"
            >
              <Copy className="w-4 h-4 mr-2" />
              {copiedBackupCodes ? 'Copied!' : 'Copy Backup Codes'}
            </Button>
          </div>
          <DialogFooter>
            <Button 
              onClick={() => setShowBackupCodes(false)}
              data-testid="button-continue-setup"
            >
              I've Saved My Codes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MFA Setup Card */}
      <Card data-testid="mfa-verification-card">
        <CardHeader>
          <CardTitle>Scan QR Code</CardTitle>
          <CardDescription>
            Scan this QR code with your authenticator app
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex justify-center p-4 bg-white rounded-lg">
            <div 
              dangerouslySetInnerHTML={{ __html: setupData.qrCode }}
              className="w-64 h-64"
              data-testid="qr-code"
            />
          </div>
          
          <div className="space-y-2">
            <Label>Can't scan? Enter this code manually:</Label>
            <code className="block p-3 bg-muted rounded text-sm break-all" data-testid="text-secret">
              {setupData.secret}
            </code>
          </div>

          <div className="space-y-2">
            <Label htmlFor="verification-code">
              Enter verification code from your app
            </Label>
            <Input
              id="verification-code"
              type="text"
              placeholder="000000"
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value)}
              maxLength={6}
              className="text-center text-2xl tracking-wider"
              data-testid="input-verification-code"
            />
          </div>
        </CardContent>
        <CardFooter className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setSetupData(null);
              setVerificationCode('');
            }}
            data-testid="button-cancel"
          >
            Cancel
          </Button>
          <Button
            onClick={() => verifyMutation.mutate(verificationCode)}
            disabled={verificationCode.length !== 6 || verifyMutation.isPending}
            data-testid="button-verify"
          >
            {verifyMutation.isPending ? 'Verifying...' : 'Verify & Enable'}
          </Button>
        </CardFooter>
      </Card>
    </>
  );
}