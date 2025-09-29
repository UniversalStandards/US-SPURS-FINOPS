import Stripe from 'stripe';

// Payment provider interfaces
export interface PaymentProvider {
  name: string;
  isActive: boolean;
  processPayment: (params: PaymentParams) => Promise<PaymentResult>;
  createPayout: (params: PayoutParams) => Promise<PayoutResult>;
  verifyWebhook: (payload: any, signature: string) => boolean;
  getBalance: () => Promise<BalanceInfo>;
  createInstantTransfer: (params: InstantTransferParams) => Promise<TransferResult>;
}

export interface PaymentParams {
  amount: number;
  currency: string;
  paymentMethod: 'card' | 'bank_transfer' | 'ach' | 'wire';
  source: string; // Token or payment method ID
  description?: string;
  metadata?: Record<string, string>;
  idempotencyKey?: string;
}

export interface PayoutParams {
  amount: number;
  currency: string;
  destination: string; // Card ID or bank account
  destinationType: 'card' | 'bank_account';
  method: 'instant' | 'standard';
  description?: string;
  metadata?: Record<string, string>;
}

export interface InstantTransferParams {
  amount: number;
  currency: string;
  sourceAccount: string;
  destinationAccount: string;
  transferType: 'internal' | 'external' | 'card_payout' | 'debit_card';
  description?: string;
  metadata?: Record<string, string>;
}

export interface PaymentResult {
  id: string;
  status: 'succeeded' | 'pending' | 'failed';
  amount: number;
  currency: string;
  provider: string;
  processingFee?: number;
  settledAmount?: number;
  transactionDate: Date;
  referenceNumber?: string;
}

export interface PayoutResult {
  id: string;
  status: 'paid' | 'pending' | 'in_transit' | 'failed' | 'canceled';
  amount: number;
  currency: string;
  arrivalDate: Date;
  provider: string;
  fee?: number;
  method: 'instant' | 'standard';
}

export interface TransferResult {
  id: string;
  status: 'completed' | 'pending' | 'failed';
  amount: number;
  currency: string;
  provider: string;
  transferTime: Date;
  fee?: number;
  exchangeRate?: number; // For currency conversion
}

export interface BalanceInfo {
  available: Array<{
    amount: number;
    currency: string;
  }>;
  pending: Array<{
    amount: number;
    currency: string;
  }>;
  connectReserved?: Array<{
    amount: number;
    currency: string;
  }>;
  instantPayoutsAvailable?: boolean;
}

// Stripe Payment Provider Implementation
class StripeProvider implements PaymentProvider {
  name = 'Stripe';
  isActive = true;
  private stripe: Stripe;
  
  constructor(apiKey: string) {
    this.stripe = new Stripe(apiKey, {
      apiVersion: '2025-08-27.basil',
    });
  }
  
  async processPayment(params: PaymentParams): Promise<PaymentResult> {
    try {
      const paymentIntent = await this.stripe.paymentIntents.create({
        amount: Math.round(params.amount * 100), // Convert to cents
        currency: params.currency,
        payment_method: params.source,
        confirm: true,
        description: params.description,
        metadata: params.metadata || {},
        automatic_payment_methods: {
          enabled: true,
          allow_redirects: 'never',
        },
      }, {
        idempotencyKey: params.idempotencyKey,
      });
      
      return {
        id: paymentIntent.id,
        status: paymentIntent.status === 'succeeded' ? 'succeeded' : 
                paymentIntent.status === 'processing' ? 'pending' : 'failed',
        amount: paymentIntent.amount / 100,
        currency: paymentIntent.currency,
        provider: this.name,
        processingFee: undefined, // Fee calculation can be added with balance transaction retrieval
        transactionDate: new Date(paymentIntent.created * 1000),
        referenceNumber: paymentIntent.id,
      };
    } catch (error: any) {
      throw new Error(`Stripe payment failed: ${error.message}`);
    }
  }
  
  async createPayout(params: PayoutParams): Promise<PayoutResult> {
    try {
      // For instant card payouts
      if (params.destinationType === 'card' && params.method === 'instant') {
        const payout = await this.stripe.payouts.create({
          amount: Math.round(params.amount * 100),
          currency: params.currency,
          method: 'instant',
          destination: params.destination,
          description: params.description,
          metadata: params.metadata || {},
        });
        
        return {
          id: payout.id,
          status: payout.status as PayoutResult['status'],
          amount: payout.amount / 100,
          currency: payout.currency,
          arrivalDate: new Date(payout.arrival_date * 1000),
          provider: this.name,
          fee: undefined, // Fee will be calculated from balance transaction
          method: 'instant',
        };
      }
      
      // Standard bank payouts
      const payout = await this.stripe.payouts.create({
        amount: Math.round(params.amount * 100),
        currency: params.currency,
        method: 'standard',
        description: params.description,
        metadata: params.metadata || {},
      });
      
      return {
        id: payout.id,
        status: payout.status as PayoutResult['status'],
        amount: payout.amount / 100,
        currency: payout.currency,
        arrivalDate: new Date(payout.arrival_date * 1000),
        provider: this.name,
        method: 'standard',
      };
    } catch (error: any) {
      throw new Error(`Stripe payout failed: ${error.message}`);
    }
  }
  
  async createInstantTransfer(params: InstantTransferParams): Promise<TransferResult> {
    try {
      // Handle instant transfers to connected accounts
      const transfer = await this.stripe.transfers.create({
        amount: Math.round(params.amount * 100),
        currency: params.currency,
        destination: params.destinationAccount,
        description: params.description,
        metadata: params.metadata || {},
      });
      
      return {
        id: transfer.id,
        status: 'completed',
        amount: transfer.amount / 100,
        currency: transfer.currency,
        provider: this.name,
        transferTime: new Date(transfer.created * 1000),
      };
    } catch (error: any) {
      throw new Error(`Stripe transfer failed: ${error.message}`);
    }
  }
  
  async getBalance(): Promise<BalanceInfo> {
    try {
      const balance = await this.stripe.balance.retrieve();
      
      return {
        available: balance.available.map(b => ({
          amount: b.amount / 100,
          currency: b.currency,
        })),
        pending: balance.pending.map(b => ({
          amount: b.amount / 100,
          currency: b.currency,
        })),
        connectReserved: balance.connect_reserved?.map(b => ({
          amount: b.amount / 100,
          currency: b.currency,
        })),
        instantPayoutsAvailable: balance.instant_available?.some(b => b.amount > 0),
      };
    } catch (error: any) {
      throw new Error(`Failed to retrieve Stripe balance: ${error.message}`);
    }
  }
  
  verifyWebhook(payload: any, signature: string): boolean {
    try {
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
      this.stripe.webhooks.constructEvent(payload, signature, webhookSecret);
      return true;
    } catch {
      return false;
    }
  }
}

// Payment Gateway Manager
export class PaymentGateway {
  private providers: Map<string, PaymentProvider> = new Map();
  private defaultProvider: string = 'stripe';
  
  constructor() {
    this.initializeProviders();
  }
  
  private initializeProviders() {
    // Initialize Stripe
    if (process.env.STRIPE_SECRET_KEY) {
      const stripeProvider = new StripeProvider(process.env.STRIPE_SECRET_KEY);
      this.providers.set('stripe', stripeProvider);
    }
    
    // Additional providers can be added here
    // PayPal, Square, Plaid, etc.
  }
  
  async processPayment(params: PaymentParams & { provider?: string }): Promise<PaymentResult> {
    const providerName = params.provider || this.defaultProvider;
    const provider = this.providers.get(providerName);
    
    if (!provider || !provider.isActive) {
      throw new Error(`Payment provider ${providerName} is not available`);
    }
    
    return provider.processPayment(params);
  }
  
  async createInstantPayout(params: PayoutParams & { provider?: string }): Promise<PayoutResult> {
    const providerName = params.provider || this.defaultProvider;
    const provider = this.providers.get(providerName);
    
    if (!provider || !provider.isActive) {
      throw new Error(`Payment provider ${providerName} is not available`);
    }
    
    return provider.createPayout(params);
  }
  
  async createInstantTransfer(params: InstantTransferParams & { provider?: string }): Promise<TransferResult> {
    const providerName = params.provider || this.defaultProvider;
    const provider = this.providers.get(providerName);
    
    if (!provider || !provider.isActive) {
      throw new Error(`Payment provider ${providerName} is not available`);
    }
    
    return provider.createInstantTransfer(params);
  }
  
  async getBalance(providerName?: string): Promise<BalanceInfo> {
    const provider = this.providers.get(providerName || this.defaultProvider);
    
    if (!provider || !provider.isActive) {
      throw new Error(`Payment provider ${providerName || this.defaultProvider} is not available`);
    }
    
    return provider.getBalance();
  }
  
  async verifyWebhook(providerName: string, payload: any, signature: string): Promise<boolean> {
    const provider = this.providers.get(providerName);
    
    if (!provider) {
      return false;
    }
    
    return provider.verifyWebhook(payload, signature);
  }
  
  getActiveProviders(): string[] {
    return Array.from(this.providers.entries())
      .filter(([_, provider]) => provider.isActive)
      .map(([name, _]) => name);
  }
  
  async processPaymentWithFallback(
    params: PaymentParams,
    providers: string[] = ['stripe']
  ): Promise<PaymentResult> {
    const errors: Array<{ provider: string; error: string }> = [];
    
    for (const providerName of providers) {
      try {
        return await this.processPayment({ ...params, provider: providerName });
      } catch (error: any) {
        errors.push({ provider: providerName, error: error.message });
      }
    }
    
    throw new Error(`All payment providers failed: ${JSON.stringify(errors)}`);
  }
}

// Export singleton instance
export const paymentGateway = new PaymentGateway();