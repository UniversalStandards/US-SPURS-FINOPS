import { Router } from 'express';
import { z } from 'zod';
import { paymentGateway } from '../services/payment-gateway';
import { storage } from '../storage';
import { db } from '../db';
import { digitalWallets, transactions } from '@shared/schema';
import { eq } from 'drizzle-orm';

const router = Router();

// Schema for payment requests
const processPaymentSchema = z.object({
  amount: z.number().positive(),
  currency: z.string().default('usd'),
  paymentMethod: z.enum(['card', 'bank_transfer', 'ach', 'wire']),
  source: z.string(),
  description: z.string().optional(),
  metadata: z.record(z.string()).optional(),
  provider: z.string().optional().default('stripe'),
});

const createPayoutSchema = z.object({
  amount: z.number().positive(),
  currency: z.string().default('usd'),
  destination: z.string(),
  destinationType: z.enum(['card', 'bank_account']),
  method: z.enum(['instant', 'standard']),
  description: z.string().optional(),
  metadata: z.record(z.string()).optional(),
  provider: z.string().optional().default('stripe'),
  walletId: z.string(),
});

const instantTransferSchema = z.object({
  amount: z.number().positive(),
  currency: z.string().default('usd'),
  sourceWalletId: z.string(),
  destinationWalletId: z.string().optional(),
  externalAccount: z.string().optional(),
  transferType: z.enum(['internal', 'external', 'card_payout', 'debit_card']),
  description: z.string().optional(),
  metadata: z.record(z.string()).optional(),
  provider: z.string().optional().default('stripe'),
});

// Process payment
router.post('/process', async (req, res) => {
  try {
    const validatedData = processPaymentSchema.parse(req.body);
    
    // Process payment through gateway
    const result = await paymentGateway.processPayment({
      ...validatedData,
      idempotencyKey: `${req.body.walletId}-${Date.now()}`,
    });
    
    // Record transaction
    if (req.body.walletId) {
      await db.insert(transactions).values({
        walletId: req.body.walletId,
        type: 'credit',
        amount: result.amount.toString(),
        currency: result.currency,
        status: result.status === 'succeeded' ? 'completed' : 
                result.status === 'pending' ? 'pending' : 'failed',
        description: validatedData.description || 'Payment received',
        reference: result.referenceNumber,
        provider: result.provider,
        fee: result.processingFee ? result.processingFee.toString() : '0',
        metadata: validatedData.metadata,
        organizationId: req.body.organizationId || 'default',
      });
      
      // Update wallet balance if successful
      if (result.status === 'succeeded') {
        const wallet = await db.select().from(digitalWallets)
          .where(eq(digitalWallets.id, req.body.walletId))
          .limit(1);
        
        if (wallet[0]) {
          await db.update(digitalWallets)
            .set({
              balance: (parseFloat(wallet[0].balance || '0') + result.amount).toString(),
              availableBalance: (parseFloat(wallet[0].availableBalance || '0') + result.amount).toString(),
            })
            .where(eq(digitalWallets.id, req.body.walletId));
        }
      }
    }
    
    res.json({
      success: true,
      transaction: result,
    });
  } catch (error) {
    console.error('Payment processing error:', error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: 'Invalid payment data', 
        errors: error.errors 
      });
    }
    res.status(500).json({ 
      message: 'Payment processing failed',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Create instant payout
router.post('/payout', async (req, res) => {
  try {
    const validatedData = createPayoutSchema.parse(req.body);
    
    // Check wallet balance
    const wallet = await db.select().from(digitalWallets)
      .where(eq(digitalWallets.id, validatedData.walletId))
      .limit(1);
    
    if (!wallet[0]) {
      return res.status(404).json({ message: 'Wallet not found' });
    }
    
    if (parseFloat(wallet[0].availableBalance || '0') < validatedData.amount) {
      return res.status(400).json({ message: 'Insufficient balance' });
    }
    
    // Create payout
    const result = await paymentGateway.createInstantPayout(validatedData);
    
    // Record transaction
    await db.insert(transactions).values({
      walletId: validatedData.walletId,
      type: 'debit',
      amount: validatedData.amount.toString(),
      currency: validatedData.currency,
      status: result.status === 'paid' ? 'completed' : 
              result.status === 'in_transit' ? 'pending' : 
              result.status === 'pending' ? 'pending' : 'failed',
      description: validatedData.description || 
        `${validatedData.method} payout to ${validatedData.destinationType}`,
      reference: result.id,
      provider: result.provider,
      fee: result.fee ? result.fee.toString() : '0',
      metadata: validatedData.metadata,
      organizationId: req.body.organizationId || 'default',
    });
    
    // Update wallet balance
    await db.update(digitalWallets)
      .set({
        availableBalance: (parseFloat(wallet[0].availableBalance || '0') - validatedData.amount).toString(),
        pendingBalance: (parseFloat(wallet[0].pendingBalance || '0') + validatedData.amount).toString(),
      })
      .where(eq(digitalWallets.id, validatedData.walletId));
    
    res.json({
      success: true,
      payout: result,
    });
  } catch (error) {
    console.error('Payout error:', error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: 'Invalid payout data', 
        errors: error.errors 
      });
    }
    res.status(500).json({ 
      message: 'Payout failed',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Instant transfer
router.post('/transfer/instant', async (req, res) => {
  try {
    const validatedData = instantTransferSchema.parse(req.body);
    
    // Get source wallet
    const sourceWallet = await db.select().from(digitalWallets)
      .where(eq(digitalWallets.id, validatedData.sourceWalletId))
      .limit(1);
    
    if (!sourceWallet[0]) {
      return res.status(404).json({ message: 'Source wallet not found' });
    }
    
    if (parseFloat(sourceWallet[0].availableBalance || '0') < validatedData.amount) {
      return res.status(400).json({ message: 'Insufficient balance' });
    }
    
    // Handle internal transfer
    if (validatedData.transferType === 'internal' && validatedData.destinationWalletId) {
      const destWallet = await db.select().from(digitalWallets)
        .where(eq(digitalWallets.id, validatedData.destinationWalletId))
        .limit(1);
      
      if (!destWallet[0]) {
        return res.status(404).json({ message: 'Destination wallet not found' });
      }
      
      // Perform internal transfer
      await db.transaction(async (tx) => {
        // Debit source
        await tx.update(digitalWallets)
          .set({
            balance: (parseFloat(sourceWallet[0].balance || '0') - validatedData.amount).toString(),
            availableBalance: (parseFloat(sourceWallet[0].availableBalance || '0') - validatedData.amount).toString(),
          })
          .where(eq(digitalWallets.id, validatedData.sourceWalletId));
        
        // Credit destination
        await tx.update(digitalWallets)
          .set({
            balance: (parseFloat(destWallet[0].balance || '0') + validatedData.amount).toString(),
            availableBalance: (parseFloat(destWallet[0].availableBalance || '0') + validatedData.amount).toString(),
          })
          .where(eq(digitalWallets.id, validatedData.destinationWalletId!));
        
        // Record both transactions
        const transactionId = `txn_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        await tx.insert(transactions).values([
          {
            walletId: validatedData.sourceWalletId,
            type: 'debit',
            amount: validatedData.amount.toString(),
            currency: validatedData.currency,
            status: 'completed',
            description: validatedData.description || 'Internal transfer',
            reference: transactionId,
            organizationId: req.body.organizationId || 'default',
          },
          {
            walletId: validatedData.destinationWalletId!,
            type: 'credit',
            amount: validatedData.amount.toString(),
            currency: validatedData.currency,
            status: 'completed',
            description: validatedData.description || 'Internal transfer',
            reference: transactionId,
            organizationId: req.body.organizationId || 'default',
          },
        ]);
      });
      
      res.json({
        success: true,
        transfer: {
          id: `txn_${Date.now()}`,
          status: 'completed',
          amount: validatedData.amount,
          currency: validatedData.currency,
          provider: 'internal',
          transferTime: new Date(),
          fee: 0,
        },
      });
    } else {
      // External transfer via payment gateway
      const result = await paymentGateway.createInstantTransfer({
        amount: validatedData.amount,
        currency: validatedData.currency,
        sourceAccount: sourceWallet[0].id,
        destinationAccount: validatedData.externalAccount || '',
        transferType: validatedData.transferType,
        description: validatedData.description,
        metadata: validatedData.metadata,
        provider: validatedData.provider,
      });
      
      // Record transaction
      await db.insert(transactions).values({
        walletId: validatedData.sourceWalletId,
        type: 'debit',
        amount: validatedData.amount.toString(),
        currency: validatedData.currency,
        status: result.status === 'completed' ? 'completed' : 
                result.status === 'pending' ? 'pending' : 'failed',
        description: validatedData.description || 
          `${validatedData.transferType} transfer`,
        reference: result.id,
        provider: result.provider,
        fee: result.fee ? result.fee.toString() : '0',
        metadata: validatedData.metadata,
        organizationId: req.body.organizationId || 'default',
      });
      
      // Update wallet balance
      await db.update(digitalWallets)
        .set({
          balance: (parseFloat(sourceWallet[0].balance || '0') - validatedData.amount).toString(),
          availableBalance: (parseFloat(sourceWallet[0].availableBalance || '0') - validatedData.amount).toString(),
        })
        .where(eq(digitalWallets.id, validatedData.sourceWalletId));
      
      res.json({
        success: true,
        transfer: result,
      });
    }
  } catch (error) {
    console.error('Transfer error:', error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: 'Invalid transfer data', 
        errors: error.errors 
      });
    }
    res.status(500).json({ 
      message: 'Transfer failed',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get balance
router.get('/balance/:provider?', async (req, res) => {
  try {
    const balance = await paymentGateway.getBalance(req.params.provider);
    res.json(balance);
  } catch (error) {
    console.error('Balance retrieval error:', error);
    res.status(500).json({ 
      message: 'Failed to retrieve balance',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get active providers
router.get('/providers', async (req, res) => {
  try {
    const providers = paymentGateway.getActiveProviders();
    res.json({ providers });
  } catch (error) {
    res.status(500).json({ message: 'Failed to retrieve providers' });
  }
});

// Webhook handler
router.post('/webhook/:provider', async (req, res) => {
  try {
    const provider = req.params.provider;
    const signature = req.headers['stripe-signature'] || 
                     req.headers['x-paypal-signature'] || '';
    
    const isValid = await paymentGateway.verifyWebhook(
      provider,
      req.body,
      signature as string
    );
    
    if (!isValid) {
      return res.status(400).json({ message: 'Invalid webhook signature' });
    }
    
    // Process webhook event based on provider and event type
    // This would handle payment confirmations, payout updates, etc.
    
    res.json({ received: true });
  } catch (error) {
    console.error('Webhook processing error:', error);
    res.status(400).json({ message: 'Webhook processing failed' });
  }
});

export default router;