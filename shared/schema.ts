import { sql, relations } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgTable,
  timestamp,
  varchar,
  text,
  decimal,
  integer,
  pgEnum,
  boolean,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table for Replit Auth - Enhanced with government employee fields
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  middleName: varchar("middle_name"),
  profileImageUrl: varchar("profile_image_url"),
  role: varchar("role").notNull().default("user"),
  organizationId: varchar("organization_id"),
  
  // Enhanced user details
  employeeId: varchar("employee_id").unique(),
  department: varchar("department"),
  division: varchar("division"),
  position: varchar("position"),
  phoneNumber: varchar("phone_number"),
  mobileNumber: varchar("mobile_number"),
  officeLocation: varchar("office_location"),
  supervisorId: varchar("supervisor_id"),
  
  // Authentication & Security
  isActive: boolean("is_active").default(true),
  isVerified: boolean("is_verified").default(false),
  verifiedAt: timestamp("verified_at"),
  lastLoginAt: timestamp("last_login_at"),
  passwordResetToken: varchar("password_reset_token"),
  passwordResetExpiry: timestamp("password_reset_expiry"),
  twoFactorEnabled: boolean("two_factor_enabled").default(false),
  twoFactorSecret: varchar("two_factor_secret"),
  
  // Permissions & Access
  permissions: jsonb("permissions").default('[]'),
  accessLevel: varchar("access_level"), // read, write, admin, super-admin
  canApprovePayments: boolean("can_approve_payments").default(false),
  approvalLimit: decimal("approval_limit", { precision: 15, scale: 2 }),
  
  // Metadata
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const organizations = pgTable("organizations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  type: varchar("type").notNull(), // municipality, county, state, federal
  
  // Contact Information
  address: text("address"),
  addressLine2: varchar("address_line2"),
  city: varchar("city"),
  state: varchar("state"),
  zipCode: varchar("zip_code"),
  county: varchar("county"),
  country: varchar("country").default('USA'),
  phone: varchar("phone"),
  fax: varchar("fax"),
  email: varchar("email"),
  website: varchar("website"),
  
  // Government Identifiers
  taxId: varchar("tax_id").unique(), // EIN/Tax ID
  dunsNumber: varchar("duns_number"), // DUNS Number for federal contracts
  cageCode: varchar("cage_code"), // Commercial and Government Entity code
  stateRegistrationNumber: varchar("state_registration_number"),
  
  // Financial Information
  fiscalYearStart: integer("fiscal_year_start_month").default(1), // Month number
  annualBudget: decimal("annual_budget", { precision: 15, scale: 2 }),
  budgetApprovalDate: timestamp("budget_approval_date"),
  creditRating: varchar("credit_rating"),
  bondRating: varchar("bond_rating"),
  
  // Administrative Details
  populationServed: integer("population_served"),
  employeeCount: integer("employee_count"),
  timezone: varchar("timezone").default('America/New_York'),
  primaryContactName: varchar("primary_contact_name"),
  primaryContactEmail: varchar("primary_contact_email"),
  primaryContactPhone: varchar("primary_contact_phone"),
  
  // Compliance & Certification
  isGasb: boolean("is_gasb_compliant").default(false), // Government Accounting Standards Board
  isSingleAudit: boolean("is_single_audit_required").default(false),
  lastAuditDate: timestamp("last_audit_date"),
  auditFirm: varchar("audit_firm"),
  
  // Metadata
  logo: varchar("logo_url"),
  isActive: boolean("is_active").default(true),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const budgetStatusEnum = pgEnum("budget_status", ["draft", "proposed", "approved", "active", "closed"]);
export const paymentStatusEnum = pgEnum("payment_status", ["pending", "approved", "processing", "completed", "failed", "cancelled"]);
export const paymentTypeEnum = pgEnum("payment_type", ["vendor", "payroll", "expense", "tax", "transfer", "ach", "wire", "instant", "check", "cryptocurrency", "international"]);
export const expenseStatusEnum = pgEnum("expense_status", ["draft", "submitted", "approved", "rejected", "reimbursed"]);
export const vendorStatusEnum = pgEnum("vendor_status", ["active", "inactive", "suspended", "pending_approval"]);
export const walletTypeEnum = pgEnum("wallet_type", ["checking", "savings", "payroll", "expense", "tax_collection", "treasury", "investment", "escrow", "grant", "utility", "digital"]);
 export const transactionTypeEnum = pgEnum("transaction_type", ["debit", "credit", "transfer", "fee", "interest", "dividend", "withdrawal", "deposit", "purchase", "sale", "exchange", "reversal", "adjustment"]); // Add more as needed         

export const budgets = pgTable("budgets", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  budgetNumber: varchar("budget_number").unique(), // Auto-generated
  name: varchar("name").notNull(),
  description: text("description"),
  
  // Budget Type & Period
  budgetType: varchar("budget_type"), // operating, capital, grant, project
  fiscalYear: integer("fiscal_year").notNull(),
  fiscalQuarter: integer("fiscal_quarter"),
  fiscalPeriod: varchar("fiscal_period"), // annual, quarterly, monthly
  
  // Amounts
  totalAmount: decimal("total_amount", { precision: 15, scale: 2 }).notNull(),
  allocatedAmount: decimal("allocated_amount", { precision: 15, scale: 2 }).default("0"),
  committedAmount: decimal("committed_amount", { precision: 15, scale: 2 }).default("0"),
  encumberedAmount: decimal("encumbered_amount", { precision: 15, scale: 2 }).default("0"),
  spentAmount: decimal("spent_amount", { precision: 15, scale: 2 }).default("0"),
  remainingAmount: decimal("remaining_amount", { precision: 15, scale: 2 }),
  
  // Budget Adjustments
  originalAmount: decimal("original_amount", { precision: 15, scale: 2 }),
  adjustments: decimal("adjustments", { precision: 15, scale: 2 }).default("0"),
  transfers: decimal("transfers", { precision: 15, scale: 2 }).default("0"),
  
  // Revenue Projections
  projectedRevenue: decimal("projected_revenue", { precision: 15, scale: 2 }),
  actualRevenue: decimal("actual_revenue", { precision: 15, scale: 2 }).default("0"),
  
  // Dates
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date").notNull(),
  approvalDate: timestamp("approval_date"),
  effectiveDate: timestamp("effective_date"),
  expirationDate: timestamp("expiration_date"),
  
  // Status & Approval
  status: budgetStatusEnum("status").default("draft"),
  approvalStatus: varchar("approval_status"), // pending, approved, rejected
  approvedBy: varchar("approved_by"),
  approvalNotes: text("approval_notes"),
  
  // Hierarchy
  parentBudgetId: varchar("parent_budget_id"), // For sub-budgets
  departmentId: varchar("department_id"),
  fundCode: varchar("fund_code"),
  programCode: varchar("program_code"),
  
  // Controls & Limits
  overspendAllowed: boolean("overspend_allowed").default(false),
  overspendLimit: decimal("overspend_limit", { precision: 15, scale: 2 }),
  alertThreshold: decimal("alert_threshold", { precision: 5, scale: 2 }).default("80"), // Percentage
  freezeDate: timestamp("freeze_date"),
  isFrozen: boolean("is_frozen").default(false),
  
  // Reporting
  reportingFrequency: varchar("reporting_frequency"), // monthly, quarterly, annual
  lastReportDate: timestamp("last_report_date"),
  nextReportDue: timestamp("next_report_due"),
  
  // Compliance
  gasbCompliant: boolean("gasb_compliant").default(true),
  auditRequired: boolean("audit_required").default(false),
  lastAuditDate: timestamp("last_audit_date"),
  
  // Metadata
  organizationId: varchar("organization_id").notNull(),
  createdBy: varchar("created_by").notNull(),
  notes: text("notes"),
  tags: text("tags").array().default([]),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const budgetCategories = pgTable("budget_categories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  categoryCode: varchar("category_code").unique(),
  name: varchar("name").notNull(),
  description: text("description"),
  
  // Hierarchy
  budgetId: varchar("budget_id").notNull(),
  parentCategoryId: varchar("parent_category_id"),
  level: integer("level").default(1),
  sortOrder: integer("sort_order"),
  
  // Amounts
  allocatedAmount: decimal("allocated_amount", { precision: 15, scale: 2 }).notNull(),
  committedAmount: decimal("committed_amount", { precision: 15, scale: 2 }).default("0"),
  encumberedAmount: decimal("encumbered_amount", { precision: 15, scale: 2 }).default("0"),
  spentAmount: decimal("spent_amount", { precision: 15, scale: 2 }).default("0"),
  remainingAmount: decimal("remaining_amount", { precision: 15, scale: 2 }),
  
  // Quarterly/Monthly Allocations
  q1Allocation: decimal("q1_allocation", { precision: 15, scale: 2 }),
  q2Allocation: decimal("q2_allocation", { precision: 15, scale: 2 }),
  q3Allocation: decimal("q3_allocation", { precision: 15, scale: 2 }),
  q4Allocation: decimal("q4_allocation", { precision: 15, scale: 2 }),
  monthlyAllocations: jsonb("monthly_allocations"), // Array of 12 monthly amounts
  
  // Account Codes
  glAccountCode: varchar("gl_account_code"), // General Ledger
  fundCode: varchar("fund_code"),
  departmentCode: varchar("department_code"),
  programCode: varchar("program_code"),
  projectCode: varchar("project_code"),
  objectCode: varchar("object_code"), // Expense classification
  
  // Controls
  isActive: boolean("is_active").default(true),
  requiresApproval: boolean("requires_approval").default(false),
  approvalThreshold: decimal("approval_threshold", { precision: 15, scale: 2 }),
  allowOverspend: boolean("allow_overspend").default(false),
  overspendLimit: decimal("overspend_limit", { precision: 15, scale: 2 }),
  
  // Tracking
  lastActivityDate: timestamp("last_activity_date"),
  transactionCount: integer("transaction_count").default(0),
  
  // Metadata
  owner: varchar("owner"), // Responsible person/department
  notes: text("notes"),
  tags: text("tags").array().default([]),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const vendors = pgTable("vendors", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  legalName: varchar("legal_name"),
  dbaName: varchar("dba_name"), // Doing Business As
  
  // Contact Information
  email: varchar("email"),
  phone: varchar("phone"),
  fax: varchar("fax"),
  website: varchar("website"),
  address: text("address"),
  addressLine2: varchar("address_line2"),
  city: varchar("city"),
  state: varchar("state"),
  zipCode: varchar("zip_code"),
  country: varchar("country").default('USA'),
  
  // Business Identifiers
  taxId: varchar("tax_id"),
  dunsNumber: varchar("duns_number"),
  samNumber: varchar("sam_number"), // System for Award Management
  cageCode: varchar("cage_code"),
  stateVendorNumber: varchar("state_vendor_number"),
  
  // Business Details
  businessType: varchar("business_type"), // corporation, llc, partnership, sole-proprietor
  businessClassification: text("business_classification").array(), // small, minority, woman-owned, veteran-owned, disabled
  naicsCode: text("naics_codes").array(), // North American Industry Classification
  commodityCodes: text("commodity_codes").array(),
  incorporationDate: timestamp("incorporation_date"),
  incorporationState: varchar("incorporation_state"),
  
  // Banking Information
  bankName: varchar("bank_name"),
  bankAccountNumber: varchar("bank_account_number"), // Encrypted
  bankRoutingNumber: varchar("bank_routing_number"),
  bankAccountType: varchar("bank_account_type"), // checking, savings
  paymentMethod: varchar("preferred_payment_method"), // ach, wire, check
  
  // Contacts
  primaryContactName: varchar("primary_contact_name"),
  primaryContactEmail: varchar("primary_contact_email"),
  primaryContactPhone: varchar("primary_contact_phone"),
  accountingContactName: varchar("accounting_contact_name"),
  accountingContactEmail: varchar("accounting_contact_email"),
  accountingContactPhone: varchar("accounting_contact_phone"),
  
  // Insurance & Compliance
  insuranceCarrier: varchar("insurance_carrier"),
  insurancePolicyNumber: varchar("insurance_policy_number"),
  insuranceExpirationDate: timestamp("insurance_expiration_date"),
  liabilityAmount: decimal("liability_coverage_amount", { precision: 15, scale: 2 }),
  workersCompCarrier: varchar("workers_comp_carrier"),
  workersCompPolicyNumber: varchar("workers_comp_policy_number"),
  workersCompExpiration: timestamp("workers_comp_expiration"),
  
  // Certifications
  certifications: jsonb("certifications"), // Array of {type, number, issuer, expiry}
  licenses: jsonb("licenses"), // Professional licenses
  
  // Tax Information
  taxExempt: boolean("tax_exempt").default(false),
  taxExemptNumber: varchar("tax_exempt_number"),
  w9OnFile: boolean("w9_on_file").default(false),
  w9Date: timestamp("w9_date"),
  
  // Performance & Risk
  status: vendorStatusEnum("status").default("pending_approval"),
  riskScore: integer("risk_score"), // 1-100
  performanceScore: integer("performance_score"), // 1-100
  totalSpend: decimal("total_spend", { precision: 15, scale: 2 }).default("0"),
  totalOrders: integer("total_orders").default(0),
  lastOrderDate: timestamp("last_order_date"),
  
  // Approval & Compliance
  approvedBy: varchar("approved_by"),
  approvedDate: timestamp("approved_date"),
  nextReviewDate: timestamp("next_review_date"),
  debarred: boolean("debarred").default(false),
  debarmentReason: text("debarment_reason"),
  
  // Organization & Metadata
  organizationId: varchar("organization_id").notNull(),
  notes: text("notes"),
  attachments: jsonb("attachments"), // Array of document URLs
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const payments = pgTable("payments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  paymentNumber: varchar("payment_number").unique(), // Auto-generated payment number
  
  // Amount Details
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  currency: varchar("currency").default("USD"),
  exchangeRate: decimal("exchange_rate", { precision: 10, scale: 6 }),
  discountAmount: decimal("discount_amount", { precision: 15, scale: 2 }).default("0"),
  taxAmount: decimal("tax_amount", { precision: 15, scale: 2 }).default("0"),
  netAmount: decimal("net_amount", { precision: 15, scale: 2 }),
  
  // Payment Details
  description: text("description"),
  type: paymentTypeEnum("type").notNull(),
  method: varchar("payment_method"), // check, ach, wire, credit_card, cash
  status: paymentStatusEnum("status").default("pending"),
  priority: varchar("priority").default("normal"), // urgent, high, normal, low
  
  // References
  vendorId: varchar("vendor_id"),
  employeeId: varchar("employee_id"), // For expense reimbursements
  invoiceNumber: varchar("invoice_number"),
  purchaseOrderNumber: varchar("purchase_order_number"),
  contractId: varchar("contract_id"),
  budgetCategoryId: varchar("budget_category_id"),
  grantId: varchar("grant_id"),
  projectCode: varchar("project_code"),
  costCenter: varchar("cost_center"),
  
  // Banking Details
  fromAccountId: varchar("from_account_id"),
  toAccountName: varchar("to_account_name"),
  toAccountNumber: varchar("to_account_number"),
  toRoutingNumber: varchar("to_routing_number"),
  toBankName: varchar("to_bank_name"),
  checkNumber: varchar("check_number"),
  wireConfirmation: varchar("wire_confirmation"),
  achTraceNumber: varchar("ach_trace_number"),
  
  // Dates
  dueDate: timestamp("due_date"),
  scheduledDate: timestamp("scheduled_date"),
  processedDate: timestamp("processed_date"),
  clearedDate: timestamp("cleared_date"),
  voidedDate: timestamp("voided_date"),
  
  // Approval Workflow
  approvalLevel: integer("approval_level").default(1),
  approvalNotes: text("approval_notes"),
  approvals: jsonb("approvals"), // Array of {userId, timestamp, action, comments}
  createdBy: varchar("created_by").notNull(),
  approvedBy: varchar("approved_by"),
  processedBy: varchar("processed_by"),
  voidedBy: varchar("voided_by"),
  voidReason: text("void_reason"),
  
  // Remittance Information
  remittanceEmail: varchar("remittance_email"),
  remittanceAddress: text("remittance_address"),
  remittanceAdviceSent: boolean("remittance_advice_sent").default(false),
  
  // Supporting Documents
  attachments: jsonb("attachments"), // Array of document URLs
  
  // Organization & Metadata
  organizationId: varchar("organization_id").notNull(),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const expenses = pgTable("expenses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  expenseNumber: varchar("expense_number").unique(), // Auto-generated
  
  // Amount & Currency
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  currency: varchar("currency").default("USD"),
  exchangeRate: decimal("exchange_rate", { precision: 10, scale: 6 }),
  localAmount: decimal("local_amount", { precision: 15, scale: 2 }), // Amount in local currency
  
  // Expense Details
  description: text("description").notNull(),
  purpose: text("purpose"), // Business purpose
  category: varchar("category"),
  subCategory: varchar("sub_category"),
  expenseType: varchar("expense_type"), // travel, meal, supplies, etc.
  
  // Travel Related
  tripId: varchar("trip_id"),
  destination: varchar("destination"),
  mileage: decimal("mileage", { precision: 10, scale: 2 }),
  mileageRate: decimal("mileage_rate", { precision: 10, scale: 4 }),
  
  // Merchant Information
  merchantName: varchar("merchant_name"),
  merchantCategory: varchar("merchant_category"),
  location: varchar("location"),
  
  // Payment Information
  paymentMethod: varchar("payment_method"), // cash, credit_card, corporate_card, check
  cardUsed: varchar("card_id"), // Reference to issued card if corporate card used
  isReimbursable: boolean("is_reimbursable").default(true),
  reimbursementMethod: varchar("reimbursement_method"), // direct_deposit, check, payroll
  
  // Receipt & Documentation
  receiptUrl: varchar("receipt_url"),
  receiptUploaded: boolean("receipt_uploaded").default(false),
  receiptRequired: boolean("receipt_required").default(true),
  attachments: jsonb("attachments"), // Array of document URLs
  missingReceiptReason: text("missing_receipt_reason"),
  
  // Dates
  expenseDate: timestamp("expense_date").notNull(),
  submittedDate: timestamp("submitted_date"),
  approvedDate: timestamp("approved_date"),
  reimbursedDate: timestamp("reimbursed_date"),
  
  // People & Approval
  submittedBy: varchar("submitted_by").notNull(),
  employeeId: varchar("employee_id"),
  department: varchar("department"),
  approvedBy: varchar("approved_by"),
  approvalNotes: text("approval_notes"),
  rejectionReason: text("rejection_reason"),
  
  // Financial References
  budgetCategoryId: varchar("budget_category_id"),
  projectCode: varchar("project_code"),
  costCenter: varchar("cost_center"),
  grantId: varchar("grant_id"),
  glAccountCode: varchar("gl_account_code"), // General Ledger account
  
  // Compliance & Policy
  status: expenseStatusEnum("status").default("draft"),
  policyViolations: jsonb("policy_violations"), // Array of violations
  requiresAudit: boolean("requires_audit").default(false),
  auditNotes: text("audit_notes"),
  
  // Attendees (for meals/entertainment)
  hasAttendees: boolean("has_attendees").default(false),
  attendees: jsonb("attendees"), // Array of {name, company, title}
  attendeeCount: integer("attendee_count"),
  perPersonAmount: decimal("per_person_amount", { precision: 15, scale: 2 }),
  
  // Tax Information
  taxAmount: decimal("tax_amount", { precision: 15, scale: 2 }),
  taxRate: decimal("tax_rate", { precision: 5, scale: 4 }),
  isTaxExempt: boolean("is_tax_exempt").default(false),
  taxExemptReason: varchar("tax_exempt_reason"),
  
  organizationId: varchar("organization_id").notNull(),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const digitalWallets = pgTable("digital_wallets", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  type: walletTypeEnum("type").notNull(),
  
  // Balance Information
  balance: decimal("balance", { precision: 15, scale: 2 }).default("0"),
  availableBalance: decimal("available_balance", { precision: 15, scale: 2 }).default("0"),
  pendingBalance: decimal("pending_balance", { precision: 15, scale: 2 }).default("0"),
  reservedBalance: decimal("reserved_balance", { precision: 15, scale: 2 }).default("0"),
  
  // Account Details
  accountNumber: varchar("account_number"),
  routingNumber: varchar("routing_number"),
  swiftCode: varchar("swift_code"),
  iban: varchar("iban"),
  accountType: varchar("account_type"), // checking, savings, money_market
  
  // Limits & Controls
  dailyLimit: decimal("daily_limit", { precision: 15, scale: 2 }),
  monthlyLimit: decimal("monthly_limit", { precision: 15, scale: 2 }),
  transactionLimit: decimal("transaction_limit", { precision: 15, scale: 2 }),
  minimumBalance: decimal("minimum_balance", { precision: 15, scale: 2 }),
  overdraftProtection: boolean("overdraft_protection").default(false),
  overdraftLimit: decimal("overdraft_limit", { precision: 15, scale: 2 }),
  
  // Interest & Fees
  interestRate: decimal("interest_rate", { precision: 5, scale: 4 }),
  monthlyFee: decimal("monthly_fee", { precision: 15, scale: 2 }),
  lastInterestDate: timestamp("last_interest_date"),
  
  // Security & Compliance
  requiresDualApproval: boolean("requires_dual_approval").default(false),
  approvers: jsonb("approvers"), // Array of user IDs
  allowedTransactionTypes: text("allowed_transaction_types").array(),
  blockedTransactionTypes: text("blocked_transaction_types").array(),
  
  // Integration
  provider: varchar("provider"), // stripe, plaid, unit, etc.
  externalAccountId: varchar("external_account_id"), // Provider's account ID
  lastSyncDate: timestamp("last_sync_date"),
  syncStatus: varchar("sync_status"), // synced, pending, error
  
  // Status & Metadata
  isActive: boolean("is_active").default(true),
  isFrozen: boolean("is_frozen").default(false),
  frozenReason: text("frozen_reason"),
  frozenBy: varchar("frozen_by"),
  frozenDate: timestamp("frozen_date"),
  
  organizationId: varchar("organization_id").notNull(),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const transactions = pgTable("transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  transactionNumber: varchar("transaction_number").unique(), // Auto-generated
  
  // Amount & Type
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  type: varchar("type").notNull(), // debit, credit
  category: transactionTypeEnum("category"), // More detailed categorization
  currency: varchar("currency").default("USD"),
  exchangeRate: decimal("exchange_rate", { precision: 10, scale: 6 }),
  
  // Description & References
  description: text("description"),
  memo: text("memo"),
  reference: varchar("reference_number"),
  
  // Account Information
  walletId: varchar("wallet_id").notNull(),
  counterpartyName: varchar("counterparty_name"),
  counterpartyAccount: varchar("counterparty_account"),
  counterpartyBank: varchar("counterparty_bank"),
  
  // Related Entities
  paymentId: varchar("payment_id"),
  expenseId: varchar("expense_id"),
  invoiceId: varchar("invoice_id"),
  vendorId: varchar("vendor_id"),
  employeeId: varchar("employee_id"),
  
  // Processing Information
  status: varchar("status").default("completed"), // pending, processing, completed, failed, reversed
  processingDate: timestamp("processing_date"),
  settlementDate: timestamp("settlement_date"),
  clearedDate: timestamp("cleared_date"),
  
  // Fees & Balances
  fee: decimal("fee", { precision: 15, scale: 2 }).default("0"),
  runningBalance: decimal("running_balance", { precision: 15, scale: 2 }),
  
  // Reconciliation
  isReconciled: boolean("is_reconciled").default(false),
  reconciledBy: varchar("reconciled_by"),
  reconciledDate: timestamp("reconciled_date"),
  reconciliationNotes: text("reconciliation_notes"),
  
  // Audit Trail
  createdBy: varchar("created_by"),
  approvedBy: varchar("approved_by"),
  reversedBy: varchar("reversed_by"),
  reversalDate: timestamp("reversal_date"),
  reversalReason: text("reversal_reason"),
  
  // External References
  externalTransactionId: varchar("external_transaction_id"),
  provider: varchar("provider"),
  
  organizationId: varchar("organization_id").notNull(),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Payment Provider and Integration Enums
export const paymentProviderEnum = pgEnum("payment_provider", ["stripe", "paypal", "square", "unit", "modern_treasury", "saltedge", "plaid", "dwolla", "wise", "circle", "coinbase"]);
export const integrationTypeEnum = pgEnum("integration_type", ["payment", "banking", "compliance", "audit", "reporting", "government", "citizen_services", "procurement"]);
export const integrationStatusEnum = pgEnum("integration_status", ["active", "inactive", "pending", "error", "maintenance"]);
export const cardTypeEnum = pgEnum("card_type", ["debit", "credit", "prepaid", "virtual", "government_purchase"]);
export const cardStatusEnum = pgEnum("card_status", ["active", "inactive", "blocked", "expired", "pending"]);
export const complianceStatusEnum = pgEnum("compliance_status", ["compliant", "non_compliant", "pending_review", "flagged", "cleared"]);
export const auditStatusEnum = pgEnum("audit_status", ["scheduled", "in_progress", "completed", "failed", "requires_attention"]);
export const grantStatusEnum = pgEnum("grant_status", ["applied", "approved", "active", "completed", "rejected", "suspended"]);
export const assetStatusEnum = pgEnum("asset_status", ["active", "maintenance", "retired", "disposed", "lost"]);
export const procurementStatusEnum = pgEnum("procurement_status", ["draft", "published", "bidding", "awarded", "completed", "cancelled"]);

// Payment Providers Configuration
export const paymentProviders = pgTable("payment_providers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  provider: paymentProviderEnum("provider").notNull(),
  organizationId: varchar("organization_id").notNull(),
  isActive: boolean("is_active").default(true),
  configuration: jsonb("configuration").notNull(), // API keys, settings, etc.
  webhookUrl: varchar("webhook_url"),
  features: text("features").array().default([]), // supported features like ach, wire, cards
  dailyLimit: decimal("daily_limit", { precision: 15, scale: 2 }),
  monthlyLimit: decimal("monthly_limit", { precision: 15, scale: 2 }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Integration Management
export const integrations = pgTable("integrations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  type: integrationTypeEnum("type").notNull(),
  provider: varchar("provider").notNull(), // company name
  status: integrationStatusEnum("status").default("pending"),
  organizationId: varchar("organization_id").notNull(),
  configuration: jsonb("configuration").notNull(),
  lastSyncAt: timestamp("last_sync_at"),
  errorLog: text("error_log"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Card Issuing and Management - Enhanced with comprehensive fields
export const issuedCards = pgTable("issued_cards", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  cardNumber: varchar("card_number").notNull(), // encrypted - full number
  lastFour: varchar("last_four"), // Last 4 digits for display
  
  // Card Details
  cardType: cardTypeEnum("card_type").notNull(),
  cardBrand: varchar("card_brand"), // visa, mastercard, amex
  cardTier: varchar("card_tier"), // standard, premium, executive
  status: cardStatusEnum("status").default("pending"),
  statusReason: text("status_reason"),
  
  // Cardholder Information
  holderName: varchar("holder_name").notNull(),
  holderId: varchar("holder_id").notNull(), // user or employee ID
  employeeId: varchar("employee_id"),
  department: varchar("department"),
  costCenter: varchar("cost_center"),
  
  // Card Security
  cvv: varchar("cvv"), // encrypted
  pin: varchar("pin"), // encrypted
  pinSet: boolean("pin_set").default(false),
  pinFailedAttempts: integer("pin_failed_attempts").default(0),
  pinLockedUntil: timestamp("pin_locked_until"),
  
  // Limits & Controls
  spendingLimit: decimal("spending_limit", { precision: 15, scale: 2 }),
  dailyLimit: decimal("daily_limit", { precision: 15, scale: 2 }),
  monthlyLimit: decimal("monthly_limit", { precision: 15, scale: 2 }),
  transactionLimit: decimal("transaction_limit", { precision: 15, scale: 2 }),
  atmWithdrawalLimit: decimal("atm_withdrawal_limit", { precision: 15, scale: 2 }),
  limitPeriod: varchar("limit_period"), // daily, weekly, monthly, per_transaction
  
  // Spending Controls
  allowedCategories: text("allowed_categories").array().default([]),
  blockedCategories: text("blocked_categories").array().default([]),
  allowedMerchants: text("allowed_merchants").array().default([]),
  blockedMerchants: text("blocked_merchants").array().default([]),
  allowedCountries: text("allowed_countries").array().default([]),
  blockedCountries: text("blocked_countries").array().default([]),
  
  // Usage Tracking
  currentSpending: decimal("current_spending", { precision: 15, scale: 2 }).default("0"),
  currentPeriodSpending: decimal("current_period_spending", { precision: 15, scale: 2 }).default("0"),
  periodStartDate: timestamp("period_start_date"),
  lastTransactionDate: timestamp("last_transaction_date"),
  lastTransactionAmount: decimal("last_transaction_amount", { precision: 15, scale: 2 }),
  totalTransactions: integer("total_transactions").default(0),
  
  // Features & Permissions
  allowOnlineTransactions: boolean("allow_online_transactions").default(true),
  allowInternationalTransactions: boolean("allow_international").default(false),
  allowAtmWithdrawals: boolean("allow_atm").default(false),
  allowContactlessPayments: boolean("allow_contactless").default(true),
  requiresApproval: boolean("requires_approval").default(false),
  approvalThreshold: decimal("approval_threshold", { precision: 15, scale: 2 }),
  
  // Card Lifecycle
  issuedDate: timestamp("issued_date"),
  activatedDate: timestamp("activated_date"),
  expiryDate: timestamp("expiry_date"),
  renewalDate: timestamp("renewal_date"),
  closedDate: timestamp("closed_date"),
  closedReason: text("closed_reason"),
  
  // Physical Card Details
  isVirtual: boolean("is_virtual").default(false),
  hasPhysicalCard: boolean("has_physical_card").default(false),
  shippingAddress: text("shipping_address"),
  shippingTrackingNumber: varchar("shipping_tracking_number"),
  deliveryStatus: varchar("delivery_status"), // pending, shipped, delivered
  deliveryDate: timestamp("delivery_date"),
  
  // Security Events
  frozenAt: timestamp("frozen_at"),
  frozenBy: varchar("frozen_by"),
  frozenReason: text("frozen_reason"),
  unfrozenAt: timestamp("unfrozen_at"),
  unfrozenBy: varchar("unfrozen_by"),
  reportedLostDate: timestamp("reported_lost_date"),
  reportedStolenDate: timestamp("reported_stolen_date"),
  
  // Integration
  organizationId: varchar("organization_id").notNull(),
  walletId: varchar("wallet_id"),
  provider: paymentProviderEnum("provider").notNull(),
  externalCardId: varchar("external_card_id"), // provider's card ID
  
  // Metadata
  notes: text("notes"),
  tags: text("tags").array().default([]),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Bank Accounts (for ACH, Wire, etc.)
export const bankAccounts = pgTable("bank_accounts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar("organization_id").notNull(),
  accountName: varchar("account_name").notNull(),
  accountNumber: varchar("account_number").notNull(), // encrypted
  routingNumber: varchar("routing_number").notNull(),
  bankName: varchar("bank_name").notNull(),
  accountType: varchar("account_type").notNull(), // checking, savings, etc.
  isVerified: boolean("is_verified").default(false),
  isActive: boolean("is_active").default(true),
  provider: varchar("provider"), // plaid, unit, etc.
  externalAccountId: varchar("external_account_id"),
  balance: decimal("balance", { precision: 15, scale: 2 }).default("0"),
  lastBalanceUpdate: timestamp("last_balance_update"),
  capabilities: text("capabilities").array().default([]), // ach_in, ach_out, wire, etc.
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Compliance and Security Screening - Enhanced with comprehensive tracking
export const complianceRecords = pgTable("compliance_records", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  recordNumber: varchar("record_number").unique(),
  
  // Entity Information
  entityType: varchar("entity_type").notNull(), // vendor, user, transaction, payment
  entityId: varchar("entity_id").notNull(),
  entityName: varchar("entity_name"),
  entityDetails: jsonb("entity_details"), // Relevant entity information
  
  // Screening Details
  screeningType: varchar("screening_type").notNull(), // ofac, aml, kyc, background, credit, sanctions
  screeningCategory: varchar("screening_category"), // initial, periodic, triggered, manual
  screeningLevel: varchar("screening_level"), // basic, enhanced, comprehensive
  provider: varchar("provider").notNull(), // thomson_reuters, lexisnexis, verafin, etc.
  
  // Results
  status: complianceStatusEnum("status").default("pending_review"),
  results: jsonb("results"),
  matchScore: decimal("match_score", { precision: 5, scale: 2 }), // Percentage match
  riskScore: integer("risk_score"), // 0-100
  riskLevel: varchar("risk_level"), // low, medium, high, critical
  
  // Findings & Flags
  findings: jsonb("findings"), // Detailed findings array
  flags: text("flags").array().default([]),
  redFlags: text("red_flags").array().default([]),
  watchlistMatches: jsonb("watchlist_matches"), // Array of watchlist hits
  adverseMedia: jsonb("adverse_media"), // Negative news findings
  pepStatus: boolean("pep_status").default(false), // Politically Exposed Person
  
  // Actions & Remediation
  actionRequired: boolean("action_required").default(false),
  actionItems: jsonb("action_items"), // Array of required actions
  remediationSteps: text("remediation_steps"),
  mitigationMeasures: jsonb("mitigation_measures"),
  
  // Review Process
  requiresReview: boolean("requires_review").default(true),
  reviewLevel: varchar("review_level"), // manager, compliance, legal
  reviewedBy: varchar("reviewed_by"),
  reviewedAt: timestamp("reviewed_at"),
  reviewNotes: text("review_notes"),
  reviewDecision: varchar("review_decision"), // approve, reject, escalate, monitor
  
  // Escalation
  isEscalated: boolean("is_escalated").default(false),
  escalatedTo: varchar("escalated_to"),
  escalatedAt: timestamp("escalated_at"),
  escalationReason: text("escalation_reason"),
  
  // Documentation
  documentationRequired: boolean("documentation_required").default(false),
  documentsReceived: jsonb("documents_received"), // Array of document references
  documentDeadline: timestamp("document_deadline"),
  
  // Monitoring
  ongoingMonitoring: boolean("ongoing_monitoring").default(false),
  monitoringFrequency: varchar("monitoring_frequency"), // daily, weekly, monthly, quarterly
  lastMonitoredAt: timestamp("last_monitored_at"),
  nextMonitoringDate: timestamp("next_monitoring_date"),
  
  // Regulatory References
  regulatoryRequirement: varchar("regulatory_requirement"),
  complianceStandard: varchar("compliance_standard"), // ISO, SOC2, etc.
  reportingRequired: boolean("reporting_required").default(false),
  reportedToAuthority: boolean("reported_to_authority").default(false),
  reportingDate: timestamp("reporting_date"),
  reportingReference: varchar("reporting_reference"),
  
  // Validity
  validFrom: timestamp("valid_from"),
  expiresAt: timestamp("expires_at"),
  renewalRequired: boolean("renewal_required").default(false),
  renewalDate: timestamp("renewal_date"),
  
  // Audit Trail
  auditLog: jsonb("audit_log"), // Array of all actions taken
  lastUpdatedBy: varchar("last_updated_by"),
  
  organizationId: varchar("organization_id").notNull(),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Audit Trails and Logs - Enhanced with comprehensive tracking
export const auditLogs = pgTable("audit_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  auditNumber: varchar("audit_number").unique(),
  
  // Action Details
  action: varchar("action").notNull(), // create, update, delete, view, approve, reject, etc.
  actionCategory: varchar("action_category"), // data, security, financial, administrative
  actionDescription: text("action_description"),
  severity: varchar("severity"), // info, warning, critical
  
  // Entity Information
  entityType: varchar("entity_type").notNull(),
  entityId: varchar("entity_id"),
  entityName: varchar("entity_name"),
  entityPath: varchar("entity_path"), // Full path/hierarchy
  
  // Changes
  oldValues: jsonb("old_values"),
  newValues: jsonb("new_values"),
  changedFields: text("changed_fields").array(),
  changesSummary: text("changes_summary"),
  dataSize: integer("data_size"), // Size of change in bytes
  
  // User & Session
  userId: varchar("user_id"),
  userName: varchar("user_name"),
  userRole: varchar("user_role"),
  sessionId: varchar("session_id"),
  impersonatedBy: varchar("impersonated_by"), // If action was done on behalf of
  
  // Technical Details
  ipAddress: varchar("ip_address"),
  ipLocation: jsonb("ip_location"), // Geo-location data
  userAgent: varchar("user_agent"),
  deviceType: varchar("device_type"), // desktop, mobile, tablet, api
  browser: varchar("browser"),
  operatingSystem: varchar("operating_system"),
  
  // Request Information
  requestId: varchar("request_id"),
  requestMethod: varchar("request_method"), // GET, POST, PUT, DELETE
  requestUrl: text("request_url"),
  requestHeaders: jsonb("request_headers"),
  requestBody: jsonb("request_body"),
  responseStatus: integer("response_status"), // HTTP status code
  responseTime: integer("response_time_ms"), // Response time in milliseconds
  
  // Security Context
  authMethod: varchar("auth_method"), // password, sso, api_key, oauth
  permissionsUsed: text("permissions_used").array(),
  accessLevel: varchar("access_level"),
  mfaUsed: boolean("mfa_used").default(false),
  
  // Compliance & Risk
  isHighRisk: boolean("is_high_risk").default(false),
  riskFactors: text("risk_factors").array(),
  requiresReview: boolean("requires_review").default(false),
  reviewStatus: varchar("review_status"), // pending, reviewed, flagged
  reviewedBy: varchar("reviewed_by"),
  reviewedAt: timestamp("reviewed_at"),
  reviewNotes: text("review_notes"),
  
  // Financial Impact
  hasFinancialImpact: boolean("has_financial_impact").default(false),
  financialAmount: decimal("financial_amount", { precision: 15, scale: 2 }),
  financialAccount: varchar("financial_account"),
  
  // Error Handling
  isError: boolean("is_error").default(false),
  errorCode: varchar("error_code"),
  errorMessage: text("error_message"),
  errorStack: text("error_stack"),
  
  // Retention & Archival
  retentionPeriod: integer("retention_period_days"),
  archiveDate: timestamp("archive_date"),
  isArchived: boolean("is_archived").default(false),
  isPurged: boolean("is_purged").default(false),
  
  // Context & Metadata
  organizationId: varchar("organization_id").notNull(),
  departmentId: varchar("department_id"),
  correlationId: varchar("correlation_id"), // To link related actions
  parentAuditId: varchar("parent_audit_id"), // For nested actions
  tags: text("tags").array().default([]),
  metadata: jsonb("metadata"),
  details: jsonb("details"), // Additional structured details
  createdAt: timestamp("created_at").defaultNow(),
});

// Grant Management - Enhanced with comprehensive grant tracking
export const grants = pgTable("grants", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  grantNumber: varchar("grant_number").unique(),
  
  // Grant Identification
  grantorName: varchar("grantor_name").notNull(),
  grantorType: varchar("grantor_type"), // federal, state, foundation, corporate
  grantorAgency: varchar("grantor_agency"),
  grantorContactName: varchar("grantor_contact_name"),
  grantorContactEmail: varchar("grantor_contact_email"),
  grantorContactPhone: varchar("grantor_contact_phone"),
  
  // Grant Details
  grantName: varchar("grant_name").notNull(),
  grantType: varchar("grant_type"), // formula, competitive, continuation, earmark
  catalogNumber: varchar("cfda_number"), // Catalog of Federal Domestic Assistance
  opportunityNumber: varchar("opportunity_number"),
  
  // Financial Information
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  amountRequested: decimal("amount_requested", { precision: 15, scale: 2 }),
  amountAwarded: decimal("amount_awarded", { precision: 15, scale: 2 }),
  amountReceived: decimal("amount_received", { precision: 15, scale: 2 }).default("0"),
  amountSpent: decimal("amount_spent", { precision: 15, scale: 2 }).default("0"),
  amountRemaining: decimal("amount_remaining", { precision: 15, scale: 2 }),
  matchRequired: boolean("match_required").default(false),
  matchAmount: decimal("match_amount", { precision: 15, scale: 2 }),
  matchPercentage: decimal("match_percentage", { precision: 5, scale: 2 }),
  indirectCostRate: decimal("indirect_cost_rate", { precision: 5, scale: 2 }),
  
  // Payment Schedule
  paymentMethod: varchar("payment_method"), // advance, reimbursement, working_capital
  paymentSchedule: jsonb("payment_schedule"), // Array of payment dates/amounts
  advanceReceived: decimal("advance_received", { precision: 15, scale: 2 }),
  reimbursementsPending: decimal("reimbursements_pending", { precision: 15, scale: 2 }),
  
  // Timeline
  applicationDate: timestamp("application_date"),
  submissionDeadline: timestamp("submission_deadline"),
  awardDate: timestamp("award_date"),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  periodOfPerformance: varchar("period_of_performance"),
  extensionDeadline: timestamp("extension_deadline"),
  closeoutDate: timestamp("closeout_date"),
  
  // Status & Approval
  status: grantStatusEnum("status").default("applied"),
  subStatus: varchar("sub_status"), // draft, submitted, under_review, negotiation
  approvalStatus: varchar("approval_status"),
  approvedBy: varchar("approved_by"),
  approvalDate: timestamp("approval_date"),
  
  // Purpose & Scope
  purpose: text("purpose"),
  objectives: jsonb("objectives"), // Array of objectives
  deliverables: jsonb("deliverables"), // Array of deliverables
  performanceMetrics: jsonb("performance_metrics"),
  targetPopulation: text("target_population"),
  geographicScope: varchar("geographic_scope"),
  
  // Restrictions & Compliance
  restrictions: text("restrictions"),
  allowableExpenses: jsonb("allowable_expenses"),
  prohibitedExpenses: jsonb("prohibited_expenses"),
  specialConditions: text("special_conditions"),
  complianceRequirements: jsonb("compliance_requirements"),
  auditRequirements: text("audit_requirements"),
  
  // Reporting
  reportingRequirements: text("reporting_requirements"),
  reportingFrequency: varchar("reporting_frequency"), // monthly, quarterly, annual
  reportsDue: jsonb("reports_due"), // Array of report types and due dates
  lastReportDate: timestamp("last_report_date"),
  nextReportDue: timestamp("next_report_due"),
  reportsSubmitted: integer("reports_submitted").default(0),
  
  // Budget & Categories
  budgetNarrative: text("budget_narrative"),
  budgetCategories: jsonb("budget_categories"), // Detailed budget breakdown
  costCategories: jsonb("cost_categories"), // Personnel, equipment, supplies, etc.
  budgetModifications: jsonb("budget_modifications"), // History of changes
  
  // Personnel
  projectDirector: varchar("project_director"),
  principalInvestigator: varchar("principal_investigator"),
  grantWriter: varchar("grant_writer"),
  managedBy: varchar("managed_by").notNull(),
  grantTeam: jsonb("grant_team"), // Array of team members
  
  // Subrecipients
  hasSubrecipients: boolean("has_subrecipients").default(false),
  subrecipients: jsonb("subrecipients"), // Array of subrecipient details
  subawardTotal: decimal("subaward_total", { precision: 15, scale: 2 }),
  
  // Risk & Monitoring
  riskLevel: varchar("risk_level"), // low, medium, high
  riskFactors: jsonb("risk_factors"),
  monitoringPlan: text("monitoring_plan"),
  siteVisitRequired: boolean("site_visit_required").default(false),
  lastSiteVisit: timestamp("last_site_visit"),
  
  // Documentation
  applicationDocuments: jsonb("application_documents"),
  awardDocuments: jsonb("award_documents"),
  supportingDocuments: jsonb("supporting_documents"),
  
  // Metadata
  organizationId: varchar("organization_id").notNull(),
  departmentId: varchar("department_id"),
  tags: text("tags").array().default([]),
  notes: text("notes"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Asset Management - Enhanced with comprehensive asset tracking
export const assets = pgTable("assets", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  assetTag: varchar("asset_tag").notNull().unique(),
  
  // Asset Identification
  name: varchar("name").notNull(),
  description: text("description"),
  category: varchar("category").notNull(), // vehicle, equipment, building, land, software, infrastructure
  subCategory: varchar("sub_category"),
  assetClass: varchar("asset_class"), // capital, non-capital, controlled
  assetType: varchar("asset_type"), // tangible, intangible
  
  // Physical Attributes
  manufacturer: varchar("manufacturer"),
  model: varchar("model"),
  serialNumber: varchar("serial_number"),
  barcode: varchar("barcode"),
  quantity: integer("quantity").default(1),
  unitOfMeasure: varchar("unit_of_measure"),
  color: varchar("color"),
  size: varchar("size"),
  weight: decimal("weight", { precision: 10, scale: 2 }),
  dimensions: jsonb("dimensions"), // {length, width, height}
  
  // Financial Information
  purchasePrice: decimal("purchase_price", { precision: 15, scale: 2 }),
  acquisitionCost: decimal("acquisition_cost", { precision: 15, scale: 2 }), // Including shipping, installation
  currentValue: decimal("current_value", { precision: 15, scale: 2 }),
  salvageValue: decimal("salvage_value", { precision: 15, scale: 2 }),
  replacementCost: decimal("replacement_cost", { precision: 15, scale: 2 }),
  insuranceValue: decimal("insurance_value", { precision: 15, scale: 2 }),
  
  // Purchase Information
  purchaseDate: timestamp("purchase_date"),
  purchaseOrderNumber: varchar("purchase_order_number"),
  invoiceNumber: varchar("invoice_number"),
  vendorId: varchar("vendor_id"),
  fundingSource: varchar("funding_source"),
  grantId: varchar("grant_id"),
  projectCode: varchar("project_code"),
  
  // Depreciation
  depreciationMethod: varchar("depreciation_method"), // straight-line, declining-balance, sum-of-years
  usefulLife: integer("useful_life_years"),
  depreciationStartDate: timestamp("depreciation_start_date"),
  accumulatedDepreciation: decimal("accumulated_depreciation", { precision: 15, scale: 2 }).default("0"),
  monthlyDepreciation: decimal("monthly_depreciation", { precision: 15, scale: 2 }),
  lastDepreciationDate: timestamp("last_depreciation_date"),
  fullyDepreciated: boolean("fully_depreciated").default(false),
  
  // Location & Assignment
  status: assetStatusEnum("status").default("active"),
  location: varchar("location"),
  building: varchar("building"),
  floor: varchar("floor"),
  room: varchar("room"),
  assignedTo: varchar("assigned_to"), // User/employee ID
  assignedDepartment: varchar("assigned_department"),
  assignedDate: timestamp("assigned_date"),
  previousAssignments: jsonb("previous_assignments"), // History of assignments
  
  // Warranty & Service
  warrantyExpiry: timestamp("warranty_expiry"),
  warrantyProvider: varchar("warranty_provider"),
  warrantyTerms: text("warranty_terms"),
  serviceContractNumber: varchar("service_contract_number"),
  serviceContractExpiry: timestamp("service_contract_expiry"),
  serviceProvider: varchar("service_provider"),
  
  // Maintenance
  maintenanceRequired: boolean("maintenance_required").default(false),
  maintenanceSchedule: jsonb("maintenance_schedule"),
  lastMaintenanceDate: timestamp("last_maintenance_date"),
  nextMaintenanceDate: timestamp("next_maintenance_date"),
  maintenanceHistory: jsonb("maintenance_history"), // Array of maintenance records
  maintenanceCost: decimal("total_maintenance_cost", { precision: 15, scale: 2 }).default("0"),
  
  // Condition & Inspection
  condition: varchar("condition"), // excellent, good, fair, poor
  lastInspectionDate: timestamp("last_inspection_date"),
  nextInspectionDate: timestamp("next_inspection_date"),
  inspectionNotes: text("inspection_notes"),
  
  // Disposal Information
  disposalDate: timestamp("disposal_date"),
  disposalMethod: varchar("disposal_method"), // sale, donation, recycling, destruction
  disposalReason: text("disposal_reason"),
  disposalValue: decimal("disposal_value", { precision: 15, scale: 2 }),
  disposalAuthorizedBy: varchar("disposal_authorized_by"),
  
  // Compliance & Documentation
  complianceRequired: boolean("compliance_required").default(false),
  complianceStandards: text("compliance_standards").array(),
  certifications: jsonb("certifications"),
  licenses: jsonb("licenses"),
  
  // Insurance
  insured: boolean("insured").default(false),
  insurancePolicyNumber: varchar("insurance_policy_number"),
  insuranceProvider: varchar("insurance_provider"),
  insuranceExpiry: timestamp("insurance_expiry"),
  
  // Images & Documents
  images: jsonb("images"), // Array of image URLs
  documents: jsonb("documents"), // Array of document references
  manuals: jsonb("manuals"), // User manuals, technical specs
  
  // Metadata
  organizationId: varchar("organization_id").notNull(),
  customFields: jsonb("custom_fields"),
  tags: text("tags").array().default([]),
  notes: text("notes"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Procurement Management - Enhanced with comprehensive procurement tracking
export const procurements = pgTable("procurements", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  procurementNumber: varchar("procurement_number").notNull().unique(),
  
  // Procurement Details
  title: varchar("title").notNull(),
  description: text("description"),
  category: varchar("category").notNull(),
  subCategory: varchar("sub_category"),
  procurementType: varchar("procurement_type"), // goods, services, works, consulting
  procurementMethod: varchar("procurement_method"), // open, limited, direct, emergency
  
  // Financial Information
  estimatedValue: decimal("estimated_value", { precision: 15, scale: 2 }),
  budgetAvailable: decimal("budget_available", { precision: 15, scale: 2 }),
  reservePrice: decimal("reserve_price", { precision: 15, scale: 2 }),
  bidSecurityRequired: boolean("bid_security_required").default(false),
  bidSecurityAmount: decimal("bid_security_amount", { precision: 15, scale: 2 }),
  performanceBondRequired: boolean("performance_bond_required").default(false),
  performanceBondPercentage: decimal("performance_bond_percentage", { precision: 5, scale: 2 }),
  
  // Budget References
  budgetCategoryId: varchar("budget_category_id"),
  fundCode: varchar("fund_code"),
  projectCode: varchar("project_code"),
  costCenter: varchar("cost_center"),
  grantId: varchar("grant_id"),
  
  // Timeline
  status: procurementStatusEnum("status").default("draft"),
  planningDate: timestamp("planning_date"),
  approvalDate: timestamp("approval_date"),
  publicationDate: timestamp("publication_date"),
  preBidMeetingDate: timestamp("pre_bid_meeting_date"),
  clarificationDeadline: timestamp("clarification_deadline"),
  biddingDeadline: timestamp("bidding_deadline"),
  bidOpeningDate: timestamp("bid_opening_date"),
  evaluationStartDate: timestamp("evaluation_start_date"),
  evaluationEndDate: timestamp("evaluation_end_date"),
  awardDate: timestamp("award_date"),
  contractSigningDate: timestamp("contract_signing_date"),
  contractStartDate: timestamp("contract_start_date"),
  contractEndDate: timestamp("contract_end_date"),
  
  // Requirements
  requirements: text("requirements"),
  technicalSpecifications: jsonb("technical_specifications"),
  qualificationCriteria: jsonb("qualification_criteria"),
  mandatoryRequirements: jsonb("mandatory_requirements"),
  deliverables: jsonb("deliverables"),
  milestones: jsonb("milestones"),
  
  // Evaluation
  evaluationCriteria: text("evaluation_criteria"),
  evaluationMethod: varchar("evaluation_method"), // lowest_price, best_value, quality_based
  scoringMatrix: jsonb("scoring_matrix"),
  technicalWeight: decimal("technical_weight", { precision: 5, scale: 2 }),
  financialWeight: decimal("financial_weight", { precision: 5, scale: 2 }),
  
  // Bidding Information
  numberOfBidsReceived: integer("number_of_bids_received").default(0),
  bidsList: jsonb("bids_list"), // Summary of all bids
  shortlistedVendors: jsonb("shortlisted_vendors"),
  disqualifiedVendors: jsonb("disqualified_vendors"),
  
  // Award Information
  awardedVendorId: varchar("awarded_vendor_id"),
  awardedVendorName: varchar("awarded_vendor_name"),
  awardedAmount: decimal("awarded_amount", { precision: 15, scale: 2 }),
  negotiatedAmount: decimal("negotiated_amount", { precision: 15, scale: 2 }),
  savingsAchieved: decimal("savings_achieved", { precision: 15, scale: 2 }),
  awardJustification: text("award_justification"),
  
  // Contract Details
  contractNumber: varchar("contract_number"),
  contractType: varchar("contract_type"), // fixed_price, cost_plus, time_materials
  paymentTerms: text("payment_terms"),
  deliveryTerms: text("delivery_terms"),
  penaltyClauses: jsonb("penalty_clauses"),
  
  // Compliance
  complianceChecked: boolean("compliance_checked").default(false),
  ethicsReviewRequired: boolean("ethics_review_required").default(false),
  conflictOfInterest: boolean("conflict_of_interest").default(false),
  sustainabilityRequirements: jsonb("sustainability_requirements"),
  localContentRequirements: jsonb("local_content_requirements"),
  
  // Communication
  contactPerson: varchar("contact_person"),
  contactEmail: varchar("contact_email"),
  contactPhone: varchar("contact_phone"),
  clarifications: jsonb("clarifications"), // Q&A during bidding
  amendments: jsonb("amendments"), // Changes to original tender
  
  // Documents
  tenderDocuments: jsonb("tender_documents"),
  addendums: jsonb("addendums"),
  bidDocuments: jsonb("bid_documents"),
  evaluationReports: jsonb("evaluation_reports"),
  awardNotice: varchar("award_notice_url"),
  
  // Audit Trail
  managedBy: varchar("managed_by").notNull(),
  procurementCommittee: jsonb("procurement_committee"), // Committee members
  approvers: jsonb("approvers"), // Approval chain
  protestsReceived: integer("protests_received").default(0),
  protestDetails: jsonb("protest_details"),
  
  // Metadata
  organizationId: varchar("organization_id").notNull(),
  departmentId: varchar("department_id"),
  isEmergency: boolean("is_emergency").default(false),
  isCancelled: boolean("is_cancelled").default(false),
  cancellationReason: text("cancellation_reason"),
  tags: text("tags").array().default([]),
  notes: text("notes"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Citizen Services and Interactions - Enhanced with comprehensive service tracking
export const citizenServices = pgTable("citizen_services", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  serviceNumber: varchar("service_number").unique(), // Auto-generated
  
  // Service Information
  serviceName: varchar("service_name").notNull(),
  serviceType: varchar("service_type").notNull(), // utility, tax, permit, fine, license, registration
  serviceCategory: varchar("service_category"),
  serviceSubCategory: varchar("service_sub_category"),
  serviceCode: varchar("service_code"),
  
  // Citizen Information
  citizenIdentifier: varchar("citizen_identifier"), // tax ID, account number, driver license
  citizenName: varchar("citizen_name"),
  citizenEmail: varchar("citizen_email"),
  citizenPhone: varchar("citizen_phone"),
  citizenAddress: text("citizen_address"),
  citizenCity: varchar("citizen_city"),
  citizenState: varchar("citizen_state"),
  citizenZipCode: varchar("citizen_zip_code"),
  
  // Account Information
  accountNumber: varchar("account_number"),
  accountType: varchar("account_type"), // residential, commercial, industrial
  customerSegment: varchar("customer_segment"),
  
  // Service Details
  description: text("description"),
  requestType: varchar("request_type"), // new, renewal, update, cancellation
  priority: varchar("priority").default("normal"), // urgent, high, normal, low
  channel: varchar("channel"), // online, phone, walk-in, mail, mobile
  
  // Financial Information
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  baseFee: decimal("base_fee", { precision: 15, scale: 2 }),
  additionalFees: decimal("additional_fees", { precision: 15, scale: 2 }).default("0"),
  lateFee: decimal("late_fee", { precision: 15, scale: 2 }).default("0"),
  discount: decimal("discount", { precision: 15, scale: 2 }).default("0"),
  taxAmount: decimal("tax_amount", { precision: 15, scale: 2 }).default("0"),
  totalAmount: decimal("total_amount", { precision: 15, scale: 2 }),
  
  // Payment Information
  paymentStatus: paymentStatusEnum("payment_status").default("pending"),
  paymentMethod: varchar("payment_method"),
  paymentDate: timestamp("payment_date"),
  paymentReference: varchar("payment_reference"),
  transactionId: varchar("transaction_id"),
  receiptNumber: varchar("receipt_number"),
  refundAmount: decimal("refund_amount", { precision: 15, scale: 2 }),
  refundDate: timestamp("refund_date"),
  refundReason: text("refund_reason"),
  
  // Dates & Timeline
  requestDate: timestamp("request_date"),
  dueDate: timestamp("due_date"),
  serviceDate: timestamp("service_date"),
  completionDate: timestamp("completion_date"),
  expirationDate: timestamp("expiration_date"),
  responseDeadline: timestamp("response_deadline"),
  
  // Status & Processing
  status: varchar("status").default("pending"), // pending, in_progress, approved, completed, rejected, cancelled
  subStatus: varchar("sub_status"),
  statusHistory: jsonb("status_history"), // Array of status changes
  processedBy: varchar("processed_by"),
  processedDate: timestamp("processed_date"),
  approvedBy: varchar("approved_by"),
  approvalDate: timestamp("approval_date"),
  
  // Service Specific Fields
  // For Permits/Licenses
  permitNumber: varchar("permit_number"),
  permitType: varchar("permit_type"),
  permitValidFrom: timestamp("permit_valid_from"),
  permitValidTo: timestamp("permit_valid_to"),
  
  // For Utilities
  meterNumber: varchar("meter_number"),
  previousReading: decimal("previous_reading", { precision: 15, scale: 2 }),
  currentReading: decimal("current_reading", { precision: 15, scale: 2 }),
  consumption: decimal("consumption", { precision: 15, scale: 2 }),
  billingPeriod: varchar("billing_period"),
  
  // For Property Tax
  propertyId: varchar("property_id"),
  parcelNumber: varchar("parcel_number"),
  assessedValue: decimal("assessed_value", { precision: 15, scale: 2 }),
  taxYear: integer("tax_year"),
  
  // For Fines/Violations
  violationCode: varchar("violation_code"),
  violationDate: timestamp("violation_date"),
  citationNumber: varchar("citation_number"),
  courtDate: timestamp("court_date"),
  
  // Documents & Attachments
  documents: jsonb("documents"), // Array of document references
  supportingDocuments: jsonb("supporting_documents"),
  correspondences: jsonb("correspondences"), // Email/letter history
  
  // Workflow & Approval
  workflowStatus: varchar("workflow_status"),
  workflowSteps: jsonb("workflow_steps"),
  currentStep: integer("current_step"),
  pendingActions: jsonb("pending_actions"),
  
  // Customer Service
  assignedAgent: varchar("assigned_agent"),
  caseNumber: varchar("case_number"),
  satisfactionRating: integer("satisfaction_rating"), // 1-5
  feedback: text("feedback"),
  complaints: jsonb("complaints"),
  
  // Compliance & Audit
  requiresInspection: boolean("requires_inspection").default(false),
  inspectionDate: timestamp("inspection_date"),
  inspectionResult: varchar("inspection_result"),
  complianceStatus: varchar("compliance_status"),
  
  // Notifications
  notificationsSent: jsonb("notifications_sent"), // Email, SMS history
  remindersSent: integer("reminders_sent").default(0),
  lastReminderDate: timestamp("last_reminder_date"),
  
  // Metadata
  organizationId: varchar("organization_id").notNull(),
  departmentId: varchar("department_id"),
  locationId: varchar("location_id"),
  tags: text("tags").array().default([]),
  notes: text("notes"),
  internalNotes: text("internal_notes"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========== HR MANAGEMENT ==========

// Employee profiles with comprehensive government HR data
export const employees = pgTable('employees', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar('organization_id').notNull().references(() => organizations.id),
  userId: varchar('user_id').references(() => users.id), // Linked after verification
  employeeId: varchar('employee_id').notNull().unique(),
  
  // ========== PERSONAL INFORMATION ==========
  firstName: varchar('first_name').notNull(),
  lastName: varchar('last_name').notNull(),
  middleName: varchar('middle_name'),
  preferredName: varchar('preferred_name'),
  suffix: varchar('suffix'), // Jr., Sr., III, etc.
  dateOfBirth: timestamp('date_of_birth').notNull(), // For verification
  ssn: varchar('ssn'), // Encrypted - last 4 digits only for display
  
  // ========== DEMOGRAPHICS (EEO/Federal Requirements) ==========
  gender: varchar('gender'), // male, female, non-binary, prefer-not-to-say
  ethnicity: varchar('ethnicity'), // hispanic-or-latino, not-hispanic-or-latino
  race: text('race').array(), // Can select multiple: white, black, asian, american-indian, pacific-islander
  citizenshipStatus: varchar('citizenship_status'), // us-citizen, permanent-resident, work-visa, other
  countryOfCitizenship: varchar('country_of_citizenship'),
  disabilityStatus: varchar('disability_status'), // yes, no, prefer-not-to-say
  maritalStatus: varchar('marital_status'), // single, married, divorced, widowed, separated
  
  // ========== CONTACT INFORMATION ==========
  email: varchar('email').notNull().unique(),
  personalEmail: varchar('personal_email'),
  phone: varchar('phone'),
  mobilePhone: varchar('mobile_phone'),
  workPhone: varchar('work_phone'),
  workPhoneExtension: varchar('work_phone_ext'),
  
  // ========== ADDRESS INFORMATION ==========
  address: text('address'),
  addressLine2: varchar('address_line2'),
  city: varchar('city'),
  state: varchar('state'),
  zipCode: varchar('zip_code'),
  county: varchar('county'),
  country: varchar('country').default('USA'),
  
  // Mailing Address (if different)
  mailingAddress: text('mailing_address'),
  mailingCity: varchar('mailing_city'),
  mailingState: varchar('mailing_state'),
  mailingZipCode: varchar('mailing_zip_code'),
  
  // ========== EMERGENCY CONTACT ==========
  emergencyContact: jsonb('emergency_contact'), // {name, relationship, phone, altPhone, address}
  emergencyContact2: jsonb('emergency_contact2'), // Secondary emergency contact
  
  // ========== FEDERAL EMPLOYMENT SPECIFIC ==========
  federalGrade: varchar('federal_grade'), // GS-1 through GS-15, SES, etc.
  federalStep: integer('federal_step'), // 1-10 for GS employees
  occupationalSeries: varchar('occupational_series'), // 4-digit OPM series code
  bargainingUnit: varchar('bargaining_unit'), // Union representation
  flsaStatus: varchar('flsa_status'), // exempt, non-exempt
  appointmentType: varchar('appointment_type'), // permanent, term, temporary, seasonal
  serviceComputationDate: timestamp('service_computation_date'), // For retirement calculations
  credibleServiceYears: integer('credible_service_years'),
  
  // ========== SECURITY CLEARANCE ==========
  clearanceLevel: varchar('clearance_level'), // none, public-trust, confidential, secret, top-secret, sci
  clearanceGrantDate: timestamp('clearance_grant_date'),
  clearanceExpirationDate: timestamp('clearance_expiration_date'),
  clearanceInvestigationType: varchar('clearance_investigation_type'), // NACLC, SSBI, etc.
  clearanceStatus: varchar('clearance_status'), // active, expired, pending, suspended, revoked
  
  // ========== MILITARY/VETERAN STATUS ==========
  veteranStatus: boolean('veteran_status').default(false),
  militaryBranch: varchar('military_branch'), // army, navy, air-force, marines, coast-guard, space-force
  militaryRank: varchar('military_rank'),
  militaryServiceStartDate: timestamp('military_service_start'),
  militaryServiceEndDate: timestamp('military_service_end'),
  militaryDischargeType: varchar('military_discharge_type'), // honorable, general, other-than-honorable, bad-conduct, dishonorable
  militaryDisabilityRating: integer('military_disability_rating'), // VA disability percentage
  activeReserve: boolean('active_reserve').default(false),
  
  // ========== EMPLOYMENT DETAILS ==========
  department: varchar('department').notNull(),
  division: varchar('division'),
  position: varchar('position').notNull(),
  positionTitle: varchar('position_title'), // Official HR title
  level: varchar('level'), // junior, mid, senior, lead, manager, director, executive
  
  // Employment Dates
  hireDate: timestamp('hire_date').notNull(),
  startDate: timestamp('start_date').notNull(),
  probationEndDate: timestamp('probation_end_date'),
  endDate: timestamp('end_date'),
  retirementEligibilityDate: timestamp('retirement_eligibility_date'),
  
  // Employment Type & Status
  employmentType: varchar('employment_type').notNull(), // full-time, part-time, contract, temp, seasonal
  employmentStatus: varchar('employment_status').notNull().default('active'), // active, on-leave, terminated, retired
  workSchedule: varchar('work_schedule'), // regular, compressed, flexible, telework
  teleworkEligible: boolean('telework_eligible').default(false),
  teleworkAgreement: jsonb('telework_agreement'), // Agreement details
  
  // ========== COMPENSATION & BENEFITS ==========
  salary: decimal('salary', { precision: 10, scale: 2 }),
  hourlyRate: decimal('hourly_rate', { precision: 10, scale: 2 }),
  payFrequency: varchar('pay_frequency'), // weekly, bi-weekly, monthly
  payType: varchar('pay_type'), // salary, hourly
  localityPayArea: varchar('locality_pay_area'), // Federal locality pay area
  
  // Benefits
  benefits: jsonb('benefits'), // Detailed benefits enrollment
  healthPlan: varchar('health_plan'),
  dentalPlan: varchar('dental_plan'),
  visionPlan: varchar('vision_plan'),
  lifePlan: varchar('life_plan'),
  retirementPlan: varchar('retirement_plan'), // FERS, CSRS, TSP, etc.
  tspContribution: decimal('tsp_contribution', { precision: 5, scale: 2 }), // Percentage
  fersCode: varchar('fers_code'), // Federal retirement code
  
  // ========== LEAVE BALANCES ==========
  annualLeaveBalance: decimal('annual_leave_balance', { precision: 6, scale: 2 }),
  sickLeaveBalance: decimal('sick_leave_balance', { precision: 6, scale: 2 }),
  compTimeBalance: decimal('comp_time_balance', { precision: 6, scale: 2 }),
  creditHours: decimal('credit_hours', { precision: 5, scale: 2 }),
  
  // ========== ORGANIZATIONAL STRUCTURE ==========
  managerId: varchar('manager_id').references(() => employees.id),
  teamId: varchar('team_id'),
  locationId: varchar('location_id'),
  workLocationAddress: text('work_location_address'),
  deskLocation: varchar('desk_location'),
  
  // ========== EDUCATION & CERTIFICATIONS ==========
  educationLevel: varchar('education_level'), // high-school, associates, bachelors, masters, doctorate
  educationDetails: jsonb('education_details'), // Array of education records
  professionalCertifications: jsonb('professional_certifications'), // Array of certifications
  licenses: jsonb('licenses'), // Professional licenses
  
  // ========== PERFORMANCE & DEVELOPMENT ==========
  lastReviewDate: timestamp('last_review_date'),
  nextReviewDate: timestamp('next_review_date'),
  performanceRating: decimal('performance_rating', { precision: 3, scale: 2 }),
  performanceImprovement: boolean('performance_improvement').default(false),
  developmentPlan: jsonb('development_plan'),
  
  // ========== VERIFICATION STATUS ==========
  isVerified: boolean('is_verified').default(false),
  verificationAttempts: integer('verification_attempts').default(0),
  lastVerificationAttempt: timestamp('last_verification_attempt'),
  verifiedAt: timestamp('verified_at'),
  verificationMethod: varchar('verification_method'), // csv-upload, manual, api
  
  // ========== COMPLIANCE & TRAINING ==========
  mandatoryTraining: jsonb('mandatory_training'), // Required training status
  ethicsFilingRequired: boolean('ethics_filing_required').default(false),
  ethicsFilingDate: timestamp('ethics_filing_date'),
  lastBackgroundCheck: timestamp('last_background_check'),
  nextBackgroundCheck: timestamp('next_background_check'),
  
  // ========== METADATA ==========
  metadata: jsonb('metadata'),
  importSource: varchar('import_source'), // csv, manual, api, migration
  importDate: timestamp('import_date'),
  lastModifiedBy: varchar('last_modified_by'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Job postings and recruitment
export const jobPostings = pgTable('job_postings', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar('organization_id').notNull().references(() => organizations.id),
  title: varchar('title').notNull(),
  department: varchar('department').notNull(),
  locationId: varchar('location_id'),
  description: text('description').notNull(),
  requirements: text('requirements'),
  responsibilities: text('responsibilities'),
  salaryMin: decimal('salary_min', { precision: 10, scale: 2 }),
  salaryMax: decimal('salary_max', { precision: 10, scale: 2 }),
  employmentType: varchar('employment_type').notNull(),
  status: varchar('status').notNull().default('draft'), // draft, open, closed, filled
  postedDate: timestamp('posted_date'),
  closingDate: timestamp('closing_date'),
  postedBy: varchar('posted_by').notNull(),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow(),
});

// Job applications
export const jobApplications = pgTable('job_applications', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  jobPostingId: varchar('job_posting_id').notNull().references(() => jobPostings.id),
  candidateName: varchar('candidate_name').notNull(),
  candidateEmail: varchar('candidate_email').notNull(),
  candidatePhone: varchar('candidate_phone'),
  resumeUrl: varchar('resume_url'),
  coverLetterUrl: varchar('cover_letter_url'),
  status: varchar('status').notNull().default('received'), // received, screening, interview, offered, hired, rejected
  score: integer('score'),
  notes: text('notes'),
  appliedAt: timestamp('applied_at').defaultNow(),
  reviewedBy: varchar('reviewed_by'),
  reviewedAt: timestamp('reviewed_at'),
  metadata: jsonb('metadata'),
});

// Performance reviews
export const performanceReviews = pgTable('performance_reviews', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  employeeId: varchar('employee_id').notNull().references(() => employees.id),
  reviewerId: varchar('reviewer_id').notNull().references(() => employees.id),
  reviewPeriod: varchar('review_period').notNull(),
  reviewType: varchar('review_type').notNull(), // annual, quarterly, probation, promotion
  overallRating: decimal('overall_rating', { precision: 3, scale: 2 }),
  categories: jsonb('categories'), // different rating categories
  strengths: text('strengths'),
  improvements: text('improvements'),
  goals: jsonb('goals'),
  status: varchar('status').notNull().default('draft'), // draft, submitted, acknowledged
  reviewDate: timestamp('review_date').notNull(),
  acknowledgedAt: timestamp('acknowledged_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

// Timesheets
export const timesheets = pgTable('timesheets', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  employeeId: varchar('employee_id').notNull().references(() => employees.id),
  weekStartDate: timestamp('week_start_date').notNull(),
  weekEndDate: timestamp('week_end_date').notNull(),
  totalHours: decimal('total_hours', { precision: 5, scale: 2 }).notNull(),
  regularHours: decimal('regular_hours', { precision: 5, scale: 2 }),
  overtimeHours: decimal('overtime_hours', { precision: 5, scale: 2 }),
  entries: jsonb('entries'), // daily time entries
  status: varchar('status').notNull().default('draft'), // draft, submitted, approved, rejected
  submittedAt: timestamp('submitted_at'),
  approvedBy: varchar('approved_by'),
  approvedAt: timestamp('approved_at'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Leave requests
export const leaveRequests = pgTable('leave_requests', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  employeeId: varchar('employee_id').notNull().references(() => employees.id),
  leaveType: varchar('leave_type').notNull(), // vacation, sick, personal, bereavement
  startDate: timestamp('start_date').notNull(),
  endDate: timestamp('end_date').notNull(),
  totalDays: decimal('total_days', { precision: 4, scale: 1 }).notNull(),
  reason: text('reason'),
  status: varchar('status').notNull().default('pending'), // pending, approved, rejected, cancelled
  approvedBy: varchar('approved_by'),
  approvedAt: timestamp('approved_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

// Training & Certifications
export const trainings = pgTable('trainings', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  employeeId: varchar('employee_id').notNull().references(() => employees.id),
  trainingName: varchar('training_name').notNull(),
  trainingType: varchar('training_type').notNull(), // certification, course, workshop, seminar
  provider: varchar('provider'),
  startDate: timestamp('start_date'),
  completionDate: timestamp('completion_date'),
  expiryDate: timestamp('expiry_date'),
  status: varchar('status').notNull().default('enrolled'), // enrolled, in-progress, completed, expired
  score: decimal('score', { precision: 5, scale: 2 }),
  certificateUrl: varchar('certificate_url'),
  cost: decimal('cost', { precision: 10, scale: 2 }),
  createdAt: timestamp('created_at').defaultNow(),
});

// ========== LOCATIONS ==========

// Multiple site/facility management
export const locations = pgTable('locations', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar('organization_id').notNull().references(() => organizations.id),
  locationCode: varchar('location_code').notNull().unique(),
  name: varchar('name').notNull(),
  type: varchar('type').notNull(), // headquarters, branch, warehouse, facility
  
  // Address
  address: text('address').notNull(),
  city: varchar('city').notNull(),
  state: varchar('state').notNull(),
  zipCode: varchar('zip_code').notNull(),
  country: varchar('country').notNull().default('USA'),
  latitude: decimal('latitude', { precision: 10, scale: 8 }),
  longitude: decimal('longitude', { precision: 11, scale: 8 }),
  
  // Contact
  phone: varchar('phone'),
  email: varchar('email'),
  managerId: varchar('manager_id'),
  
  // Operational Details
  operatingHours: jsonb('operating_hours'),
  capacity: integer('capacity'),
  squareFootage: integer('square_footage'),
  departments: jsonb('departments'),
  services: jsonb('services'),
  
  // Status
  status: varchar('status').notNull().default('active'), // active, inactive, construction, closed
  openedDate: timestamp('opened_date'),
  closedDate: timestamp('closed_date'),
  
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ========== FLEET MANAGEMENT ==========

// Vehicles and equipment
export const fleet = pgTable('fleet', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar('organization_id').notNull().references(() => organizations.id),
  assetNumber: varchar('asset_number').notNull().unique(),
  type: varchar('type').notNull(), // vehicle, equipment, machinery
  category: varchar('category').notNull(), // car, truck, bus, excavator, etc
  make: varchar('make'),
  model: varchar('model'),
  year: integer('year'),
  vin: varchar('vin').unique(),
  licensePlate: varchar('license_plate').unique(),
  
  // Status and Assignment
  status: varchar('status').notNull().default('available'), // available, assigned, maintenance, retired
  assignedToEmployeeId: varchar('assigned_to_employee_id'),
  locationId: varchar('location_id'),
  departmentId: varchar('department_id'),
  
  // Acquisition and Value
  purchaseDate: timestamp('purchase_date'),
  purchasePrice: decimal('purchase_price', { precision: 10, scale: 2 }),
  currentValue: decimal('current_value', { precision: 10, scale: 2 }),
  depreciationRate: decimal('depreciation_rate', { precision: 5, scale: 2 }),
  
  // Operational Data
  mileage: integer('mileage'),
  fuelType: varchar('fuel_type'),
  fuelCapacity: decimal('fuel_capacity', { precision: 6, scale: 2 }),
  lastServiceDate: timestamp('last_service_date'),
  nextServiceDue: timestamp('next_service_due'),
  
  // Insurance and Registration
  insuranceProvider: varchar('insurance_provider'),
  insurancePolicyNumber: varchar('insurance_policy_number'),
  insuranceExpiry: timestamp('insurance_expiry'),
  registrationExpiry: timestamp('registration_expiry'),
  
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Fleet maintenance records
export const fleetMaintenance = pgTable('fleet_maintenance', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  fleetId: varchar('fleet_id').notNull().references(() => fleet.id),
  maintenanceType: varchar('maintenance_type').notNull(), // preventive, repair, inspection
  description: text('description').notNull(),
  performedBy: varchar('performed_by'),
  vendorId: varchar('vendor_id').references(() => vendors.id),
  cost: decimal('cost', { precision: 10, scale: 2 }),
  mileageAtService: integer('mileage_at_service'),
  scheduledDate: timestamp('scheduled_date'),
  completedDate: timestamp('completed_date'),
  status: varchar('status').notNull().default('scheduled'), // scheduled, in-progress, completed, cancelled
  nextServiceDue: timestamp('next_service_due'),
  parts: jsonb('parts'), // parts replaced/used
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

// Fuel tracking
export const fuelLogs = pgTable('fuel_logs', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  fleetId: varchar('fleet_id').notNull().references(() => fleet.id),
  employeeId: varchar('employee_id'),
  date: timestamp('date').notNull(),
  mileage: integer('mileage'),
  gallons: decimal('gallons', { precision: 6, scale: 2 }),
  pricePerGallon: decimal('price_per_gallon', { precision: 5, scale: 2 }),
  totalCost: decimal('total_cost', { precision: 10, scale: 2 }),
  fuelStation: varchar('fuel_station'),
  paymentMethod: varchar('payment_method'),
  receiptUrl: varchar('receipt_url'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ========== ENHANCED PROCUREMENT ==========

// Purchase requisitions
export const purchaseRequisitions = pgTable('purchase_requisitions', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar('organization_id').notNull().references(() => organizations.id),
  requisitionNumber: varchar('requisition_number').notNull().unique(),
  requesterId: varchar('requester_id').notNull(),
  departmentId: varchar('department_id'),
  locationId: varchar('location_id'),
  
  // Items and Details
  items: jsonb('items').notNull(), // array of items with quantities and specs
  justification: text('justification'),
  estimatedCost: decimal('estimated_cost', { precision: 10, scale: 2 }),
  budgetId: varchar('budget_id').references(() => budgets.id),
  
  // Approval Workflow
  status: varchar('status').notNull().default('draft'), // draft, submitted, approved, rejected, converted
  priority: varchar('priority').notNull().default('normal'), // low, normal, high, urgent
  approvalChain: jsonb('approval_chain'),
  currentApprover: varchar('current_approver'),
  
  // Dates
  neededBy: timestamp('needed_by'),
  submittedAt: timestamp('submitted_at'),
  approvedAt: timestamp('approved_at'),
  
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Purchase orders
export const purchaseOrders = pgTable('purchase_orders', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar('organization_id').notNull().references(() => organizations.id),
  poNumber: varchar('po_number').notNull().unique(),
  requisitionId: varchar('requisition_id').references(() => purchaseRequisitions.id),
  vendorId: varchar('vendor_id').notNull().references(() => vendors.id),
  
  // Order Details
  items: jsonb('items').notNull(),
  subtotal: decimal('subtotal', { precision: 10, scale: 2 }).notNull(),
  tax: decimal('tax', { precision: 10, scale: 2 }),
  shipping: decimal('shipping', { precision: 10, scale: 2 }),
  totalAmount: decimal('total_amount', { precision: 10, scale: 2 }).notNull(),
  
  // Terms and Conditions
  paymentTerms: varchar('payment_terms'),
  deliveryTerms: varchar('delivery_terms'),
  deliveryAddress: text('delivery_address'),
  expectedDelivery: timestamp('expected_delivery'),
  
  // Status Tracking
  status: varchar('status').notNull().default('draft'), // draft, sent, acknowledged, partial, fulfilled, cancelled
  sentAt: timestamp('sent_at'),
  acknowledgedAt: timestamp('acknowledged_at'),
  fulfilledAt: timestamp('fulfilled_at'),
  
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// RFPs (Request for Proposals)
export const rfps = pgTable('rfps', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar('organization_id').notNull().references(() => organizations.id),
  rfpNumber: varchar('rfp_number').notNull().unique(),
  title: varchar('title').notNull(),
  description: text('description'),
  category: varchar('category').notNull(),
  estimatedValue: decimal('estimated_value', { precision: 10, scale: 2 }),
  
  // Timeline
  issueDate: timestamp('issue_date').notNull(),
  questionDeadline: timestamp('question_deadline'),
  submissionDeadline: timestamp('submission_deadline').notNull(),
  evaluationStartDate: timestamp('evaluation_start_date'),
  expectedAwardDate: timestamp('expected_award_date'),
  
  // Requirements
  requirements: jsonb('requirements'),
  evaluationCriteria: jsonb('evaluation_criteria'),
  terms: text('terms'),
  
  // Status
  status: varchar('status').notNull().default('draft'), // draft, open, evaluation, awarded, cancelled
  awardedVendorId: varchar('awarded_vendor_id'),
  awardedAmount: decimal('awarded_amount', { precision: 10, scale: 2 }),
  
  createdBy: varchar('created_by').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Vendor bids/proposals
export const vendorBids = pgTable('vendor_bids', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  rfpId: varchar('rfp_id').notNull().references(() => rfps.id),
  vendorId: varchar('vendor_id').notNull().references(() => vendors.id),
  bidAmount: decimal('bid_amount', { precision: 10, scale: 2 }).notNull(),
  proposalUrl: varchar('proposal_url'),
  technicalScore: decimal('technical_score', { precision: 5, scale: 2 }),
  priceScore: decimal('price_score', { precision: 5, scale: 2 }),
  totalScore: decimal('total_score', { precision: 5, scale: 2 }),
  status: varchar('status').notNull().default('submitted'), // submitted, under-review, shortlisted, awarded, rejected
  notes: text('notes'),
  submittedAt: timestamp('submitted_at').defaultNow(),
  evaluatedBy: varchar('evaluated_by'),
  evaluatedAt: timestamp('evaluated_at'),
});

// ========== INVENTORY MANAGEMENT ==========

export const inventory = pgTable('inventory', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar('organization_id').notNull().references(() => organizations.id),
  itemCode: varchar('item_code').notNull().unique(),
  name: varchar('name').notNull(),
  description: text('description'),
  category: varchar('category').notNull(),
  unit: varchar('unit').notNull(), // each, box, case, etc
  
  // Stock Levels
  quantityOnHand: integer('quantity_on_hand').notNull().default(0),
  quantityAllocated: integer('quantity_allocated').default(0),
  quantityAvailable: integer('quantity_available').default(0),
  reorderPoint: integer('reorder_point'),
  reorderQuantity: integer('reorder_quantity'),
  maxStock: integer('max_stock'),
  
  // Location
  locationId: varchar('location_id'),
  warehouseZone: varchar('warehouse_zone'),
  shelfLocation: varchar('shelf_location'),
  
  // Financial
  unitCost: decimal('unit_cost', { precision: 10, scale: 2 }),
  totalValue: decimal('total_value', { precision: 10, scale: 2 }),
  
  // Supplier
  preferredVendorId: varchar('preferred_vendor_id'),
  vendorItemCode: varchar('vendor_item_code'),
  
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Inventory transactions
export const inventoryTransactions = pgTable('inventory_transactions', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  inventoryId: varchar('inventory_id').notNull().references(() => inventory.id),
  transactionType: varchar('transaction_type').notNull(), // receipt, issue, adjustment, transfer
  quantity: integer('quantity').notNull(),
  unitCost: decimal('unit_cost', { precision: 10, scale: 2 }),
  totalCost: decimal('total_cost', { precision: 10, scale: 2 }),
  referenceType: varchar('reference_type'), // po, requisition, work_order
  referenceId: varchar('reference_id'),
  fromLocationId: varchar('from_location_id'),
  toLocationId: varchar('to_location_id'),
  notes: text('notes'),
  performedBy: varchar('performed_by').notNull(),
  transactionDate: timestamp('transaction_date').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// ========== WORK ORDERS ==========

export const workOrders = pgTable('work_orders', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar('organization_id').notNull().references(() => organizations.id),
  workOrderNumber: varchar('work_order_number').notNull().unique(),
  title: varchar('title').notNull(),
  description: text('description'),
  category: varchar('category').notNull(), // maintenance, repair, inspection, installation
  priority: varchar('priority').notNull().default('normal'), // low, normal, high, urgent, emergency
  
  // Location and Asset
  locationId: varchar('location_id'),
  assetId: varchar('asset_id'),
  fleetId: varchar('fleet_id'),
  
  // Assignment
  requestedBy: varchar('requested_by').notNull(),
  assignedToEmployeeId: varchar('assigned_to_employee_id'),
  assignedToVendorId: varchar('assigned_to_vendor_id'),
  
  // Timeline
  requestedDate: timestamp('requested_date').notNull(),
  scheduledDate: timestamp('scheduled_date'),
  startedDate: timestamp('started_date'),
  completedDate: timestamp('completed_date'),
  dueDate: timestamp('due_date'),
  
  // Status and Cost
  status: varchar('status').notNull().default('open'), // open, assigned, in-progress, on-hold, completed, cancelled
  estimatedCost: decimal('estimated_cost', { precision: 10, scale: 2 }),
  actualCost: decimal('actual_cost', { precision: 10, scale: 2 }),
  estimatedHours: decimal('estimated_hours', { precision: 5, scale: 2 }),
  actualHours: decimal('actual_hours', { precision: 5, scale: 2 }),
  
  // Details
  partsUsed: jsonb('parts_used'),
  completionNotes: text('completion_notes'),
  
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Contract management
export const contracts = pgTable('contracts', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar('organization_id').notNull().references(() => organizations.id),
  contractNumber: varchar('contract_number').notNull().unique(),
  title: varchar('title').notNull(),
  type: varchar('type').notNull(), // service, supply, lease, employment
  vendorId: varchar('vendor_id'),
  
  // Value and Terms
  totalValue: decimal('total_value', { precision: 10, scale: 2 }),
  paymentTerms: text('payment_terms'),
  deliverables: jsonb('deliverables'),
  
  // Timeline
  startDate: timestamp('start_date').notNull(),
  endDate: timestamp('end_date').notNull(),
  renewalDate: timestamp('renewal_date'),
  cancellationNotice: integer('cancellation_notice_days'),
  
  // Status
  status: varchar('status').notNull().default('draft'), // draft, active, expired, renewed, terminated
  signedDate: timestamp('signed_date'),
  signedBy: varchar('signed_by'),
  
  // Documents
  documentUrl: varchar('document_url'),
  amendments: jsonb('amendments'),
  
  // Management
  managedBy: varchar('managed_by').notNull(),
  department: varchar('department'),
  
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Emergency response system
export const emergencyIncidents = pgTable('emergency_incidents', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar('organization_id').notNull().references(() => organizations.id),
  incidentNumber: varchar('incident_number').notNull().unique(),
  type: varchar('type').notNull(), // fire, flood, accident, security, medical, natural_disaster
  severity: varchar('severity').notNull(), // low, medium, high, critical
  
  // Location and Time
  locationId: varchar('location_id'),
  specificLocation: text('specific_location'),
  reportedAt: timestamp('reported_at').notNull(),
  respondedAt: timestamp('responded_at'),
  resolvedAt: timestamp('resolved_at'),
  
  // People Involved
  reportedBy: varchar('reported_by').notNull(),
  incidentCommander: varchar('incident_commander'),
  responders: jsonb('responders'), // list of responders
  affectedPersonnel: jsonb('affected_personnel'),
  
  // Details
  description: text('description').notNull(),
  actions: jsonb('actions'), // timeline of actions taken
  resources: jsonb('resources'), // resources deployed
  externalAgencies: jsonb('external_agencies'), // police, fire, EMS contacted
  
  // Status and Impact
  status: varchar('status').notNull().default('active'), // active, contained, resolved, closed
  injuries: integer('injuries').default(0),
  fatalities: integer('fatalities').default(0),
  propertyDamage: decimal('property_damage', { precision: 10, scale: 2 }),
  
  // Follow-up
  investigationRequired: boolean('investigation_required').default(false),
  reportUrl: varchar('report_url'),
  lessonsLearned: text('lessons_learned'),
  
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Enhanced Transactions for Multi-Provider Support
export const enhancedTransactions = pgTable("enhanced_transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  currency: varchar("currency").default("USD"),
  type: varchar("type").notNull(), // debit, credit
  paymentType: paymentTypeEnum("payment_type").notNull(),
  provider: paymentProviderEnum("provider").notNull(),
  providerTransactionId: varchar("provider_transaction_id"),
  status: paymentStatusEnum("status").default("pending"),
  description: text("description"),
  fromAccountId: varchar("from_account_id"),
  toAccountId: varchar("to_account_id"),
  walletId: varchar("wallet_id"),
  paymentId: varchar("payment_id"),
  expenseId: varchar("expense_id"),
  grantId: varchar("grant_id"),
  assetId: varchar("asset_id"),
  procurementId: varchar("procurement_id"),
  organizationId: varchar("organization_id").notNull(),
  fees: decimal("fees", { precision: 15, scale: 2 }).default("0"),
  exchangeRate: decimal("exchange_rate", { precision: 10, scale: 6 }),
  settlementDate: timestamp("settlement_date"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Enhanced Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [users.organizationId],
    references: [organizations.id],
  }),
  createdBudgets: many(budgets),
  createdPayments: many(payments),
  submittedExpenses: many(expenses),
  issuedCards: many(issuedCards),
  auditLogs: many(auditLogs),
  managedGrants: many(grants),
  managedAssets: many(assets),
  managedProcurements: many(procurements),
}));

export const organizationsRelations = relations(organizations, ({ many }) => ({
  users: many(users),
  budgets: many(budgets),
  vendors: many(vendors),
  payments: many(payments),
  expenses: many(expenses),
  digitalWallets: many(digitalWallets),
  transactions: many(transactions),
  paymentProviders: many(paymentProviders),
  integrations: many(integrations),
  issuedCards: many(issuedCards),
  bankAccounts: many(bankAccounts),
  complianceRecords: many(complianceRecords),
  auditLogs: many(auditLogs),
  grants: many(grants),
  assets: many(assets),
  procurements: many(procurements),
  citizenServices: many(citizenServices),
  enhancedTransactions: many(enhancedTransactions),
}));

export const budgetsRelations = relations(budgets, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [budgets.organizationId],
    references: [organizations.id],
  }),
  creator: one(users, {
    fields: [budgets.createdBy],
    references: [users.id],
  }),
  categories: many(budgetCategories),
}));

export const budgetCategoriesRelations = relations(budgetCategories, ({ one, many }) => ({
  budget: one(budgets, {
    fields: [budgetCategories.budgetId],
    references: [budgets.id],
  }),
  payments: many(payments),
  expenses: many(expenses),
}));

export const vendorsRelations = relations(vendors, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [vendors.organizationId],
    references: [organizations.id],
  }),
  payments: many(payments),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  vendor: one(vendors, {
    fields: [payments.vendorId],
    references: [vendors.id],
  }),
  budgetCategory: one(budgetCategories, {
    fields: [payments.budgetCategoryId],
    references: [budgetCategories.id],
  }),
  organization: one(organizations, {
    fields: [payments.organizationId],
    references: [organizations.id],
  }),
  creator: one(users, {
    fields: [payments.createdBy],
    references: [users.id],
  }),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
  submitter: one(users, {
    fields: [expenses.submittedBy],
    references: [users.id],
  }),
  budgetCategory: one(budgetCategories, {
    fields: [expenses.budgetCategoryId],
    references: [budgetCategories.id],
  }),
  organization: one(organizations, {
    fields: [expenses.organizationId],
    references: [organizations.id],
  }),
}));

export const digitalWalletsRelations = relations(digitalWallets, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [digitalWallets.organizationId],
    references: [organizations.id],
  }),
  transactions: many(transactions),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  wallet: one(digitalWallets, {
    fields: [transactions.walletId],
    references: [digitalWallets.id],
  }),
  payment: one(payments, {
    fields: [transactions.paymentId],
    references: [payments.id],
  }),
  expense: one(expenses, {
    fields: [transactions.expenseId],
    references: [expenses.id],
  }),
  organization: one(organizations, {
    fields: [transactions.organizationId],
    references: [organizations.id],
  }),
}));

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertOrganizationSchema = createInsertSchema(organizations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertBudgetSchema = createInsertSchema(budgets).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertBudgetCategorySchema = createInsertSchema(budgetCategories).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertVendorSchema = createInsertSchema(vendors).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertPaymentSchema = createInsertSchema(payments).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertExpenseSchema = createInsertSchema(expenses).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertDigitalWalletSchema = createInsertSchema(digitalWallets).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertTransactionSchema = createInsertSchema(transactions).omit({
  id: true,
  createdAt: true,
});

// Additional Relations
export const paymentProvidersRelations = relations(paymentProviders, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [paymentProviders.organizationId],
    references: [organizations.id],
  }),
  issuedCards: many(issuedCards),
  enhancedTransactions: many(enhancedTransactions),
}));

export const integrationsRelations = relations(integrations, ({ one }) => ({
  organization: one(organizations, {
    fields: [integrations.organizationId],
    references: [organizations.id],
  }),
}));

export const issuedCardsRelations = relations(issuedCards, ({ one }) => ({
  organization: one(organizations, {
    fields: [issuedCards.organizationId],
    references: [organizations.id],
  }),
  holder: one(users, {
    fields: [issuedCards.holderId],
    references: [users.id],
  }),
  wallet: one(digitalWallets, {
    fields: [issuedCards.walletId],
    references: [digitalWallets.id],
  }),
  provider: one(paymentProviders, {
    fields: [issuedCards.provider],
    references: [paymentProviders.provider],
  }),
}));

export const bankAccountsRelations = relations(bankAccounts, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [bankAccounts.organizationId],
    references: [organizations.id],
  }),
  enhancedTransactions: many(enhancedTransactions),
}));

export const complianceRecordsRelations = relations(complianceRecords, ({ one }) => ({
  organization: one(organizations, {
    fields: [complianceRecords.organizationId],
    references: [organizations.id],
  }),
  reviewer: one(users, {
    fields: [complianceRecords.reviewedBy],
    references: [users.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  organization: one(organizations, {
    fields: [auditLogs.organizationId],
    references: [organizations.id],
  }),
  user: one(users, {
    fields: [auditLogs.userId],
    references: [users.id],
  }),
}));

export const grantsRelations = relations(grants, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [grants.organizationId],
    references: [organizations.id],
  }),
  manager: one(users, {
    fields: [grants.managedBy],
    references: [users.id],
  }),
  enhancedTransactions: many(enhancedTransactions),
}));

export const assetsRelations = relations(assets, ({ one }) => ({
  organization: one(organizations, {
    fields: [assets.organizationId],
    references: [organizations.id],
  }),
  assignee: one(users, {
    fields: [assets.assignedTo],
    references: [users.id],
  }),
  vendor: one(vendors, {
    fields: [assets.vendorId],
    references: [vendors.id],
  }),
}));

export const procurementsRelations = relations(procurements, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [procurements.organizationId],
    references: [organizations.id],
  }),
  budgetCategory: one(budgetCategories, {
    fields: [procurements.budgetCategoryId],
    references: [budgetCategories.id],
  }),
  manager: one(users, {
    fields: [procurements.managedBy],
    references: [users.id],
  }),
  awardedVendor: one(vendors, {
    fields: [procurements.awardedVendorId],
    references: [vendors.id],
  }),
  enhancedTransactions: many(enhancedTransactions),
}));

export const citizenServicesRelations = relations(citizenServices, ({ one }) => ({
  organization: one(organizations, {
    fields: [citizenServices.organizationId],
    references: [organizations.id],
  }),
}));

export const enhancedTransactionsRelations = relations(enhancedTransactions, ({ one }) => ({
  fromAccount: one(bankAccounts, {
    fields: [enhancedTransactions.fromAccountId],
    references: [bankAccounts.id],
  }),
  toAccount: one(bankAccounts, {
    fields: [enhancedTransactions.toAccountId],
    references: [bankAccounts.id],
  }),
  wallet: one(digitalWallets, {
    fields: [enhancedTransactions.walletId],
    references: [digitalWallets.id],
  }),
  payment: one(payments, {
    fields: [enhancedTransactions.paymentId],
    references: [payments.id],
  }),
  expense: one(expenses, {
    fields: [enhancedTransactions.expenseId],
    references: [expenses.id],
  }),
  grant: one(grants, {
    fields: [enhancedTransactions.grantId],
    references: [grants.id],
  }),
  asset: one(assets, {
    fields: [enhancedTransactions.assetId],
    references: [assets.id],
  }),
  procurement: one(procurements, {
    fields: [enhancedTransactions.procurementId],
    references: [procurements.id],
  }),
  organization: one(organizations, {
    fields: [enhancedTransactions.organizationId],
    references: [organizations.id],
  }),
  provider: one(paymentProviders, {
    fields: [enhancedTransactions.provider],
    references: [paymentProviders.provider],
  }),
}));

// Enhanced Insert Schemas
export const insertPaymentProviderSchema = createInsertSchema(paymentProviders).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertIntegrationSchema = createInsertSchema(integrations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertIssuedCardSchema = createInsertSchema(issuedCards).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertBankAccountSchema = createInsertSchema(bankAccounts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertComplianceRecordSchema = createInsertSchema(complianceRecords).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertAuditLogSchema = createInsertSchema(auditLogs).omit({
  id: true,
  createdAt: true,
});

export const insertGrantSchema = createInsertSchema(grants).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertAssetSchema = createInsertSchema(assets).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertProcurementSchema = createInsertSchema(procurements).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertCitizenServiceSchema = createInsertSchema(citizenServices).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertEnhancedTransactionSchema = createInsertSchema(enhancedTransactions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Approval Workflow Enums
export const workflowStatusEnum = pgEnum("workflow_status", ["pending", "approved", "rejected", "cancelled", "escalated"]);
export const approvalActionEnum = pgEnum("approval_action", ["approve", "reject", "comment", "escalate", "delegate"]);

// Approval Workflow Tables
export const approvalWorkflows = pgTable("approval_workflows", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  entityType: varchar("entity_type").notNull(), // payment, expense, budget, etc.
  description: text("description"),
  conditions: jsonb("conditions"), // Array of rule conditions
  priority: integer("priority").default(1),
  isActive: boolean("is_active").default(true),
  organizationId: varchar("organization_id").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const approvalStages = pgTable("approval_stages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  workflowId: varchar("workflow_id").notNull(),
  name: varchar("name").notNull(),
  level: integer("level").notNull(), // Stage order/level
  approvers: jsonb("approvers").notNull(), // Array of user IDs
  requiredApprovals: integer("required_approvals").default(1),
  allowSelfApproval: boolean("allow_self_approval").default(false),
  autoApprove: boolean("auto_approve").default(false),
  autoApproveConditions: jsonb("auto_approve_conditions"),
  escalationTimeHours: integer("escalation_time_hours"),
  escalationApprovers: jsonb("escalation_approvers"),
  notificationTemplates: jsonb("notification_templates"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const approvalRequests = pgTable("approval_requests", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  workflowId: varchar("workflow_id").notNull(),
  entityType: varchar("entity_type").notNull(),
  entityId: varchar("entity_id").notNull(),
  requesterId: varchar("requester_id").notNull(),
  currentStageId: varchar("current_stage_id").notNull(),
  status: workflowStatusEnum("status").default("pending"),
  requestData: jsonb("request_data"),
  organizationId: varchar("organization_id").notNull(),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const approvalActions = pgTable("approval_actions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  requestId: varchar("request_id").notNull(),
  stageId: varchar("stage_id").notNull(),
  userId: varchar("user_id").notNull(),
  action: approvalActionEnum("action").notNull(),
  comment: text("comment"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Insert schemas for approval workflows
export const insertApprovalWorkflowSchema = createInsertSchema(approvalWorkflows).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertApprovalStageSchema = createInsertSchema(approvalStages).omit({
  id: true,
  createdAt: true,
});

export const insertApprovalRequestSchema = createInsertSchema(approvalRequests).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertApprovalActionSchema = createInsertSchema(approvalActions).omit({
  id: true,
  createdAt: true,
});

// Enhanced Types
export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;
export type Organization = typeof organizations.$inferSelect;
export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;
export type Budget = typeof budgets.$inferSelect;
export type InsertBudget = z.infer<typeof insertBudgetSchema>;
export type BudgetCategory = typeof budgetCategories.$inferSelect;
export type InsertBudgetCategory = z.infer<typeof insertBudgetCategorySchema>;
export type Vendor = typeof vendors.$inferSelect;
export type InsertVendor = z.infer<typeof insertVendorSchema>;
export type Payment = typeof payments.$inferSelect;
export type InsertPayment = z.infer<typeof insertPaymentSchema>;
export type Expense = typeof expenses.$inferSelect;
export type InsertExpense = z.infer<typeof insertExpenseSchema>;
export type DigitalWallet = typeof digitalWallets.$inferSelect;
export type InsertDigitalWallet = z.infer<typeof insertDigitalWalletSchema>;
export type Transaction = typeof transactions.$inferSelect;
export type InsertTransaction = z.infer<typeof insertTransactionSchema>;

// New Types
export type PaymentProvider = typeof paymentProviders.$inferSelect;
export type InsertPaymentProvider = z.infer<typeof insertPaymentProviderSchema>;
export type Integration = typeof integrations.$inferSelect;
export type InsertIntegration = z.infer<typeof insertIntegrationSchema>;
export type IssuedCard = typeof issuedCards.$inferSelect;
export type InsertIssuedCard = z.infer<typeof insertIssuedCardSchema>;
export type BankAccount = typeof bankAccounts.$inferSelect;
export type InsertBankAccount = z.infer<typeof insertBankAccountSchema>;
export type ComplianceRecord = typeof complianceRecords.$inferSelect;
export type InsertComplianceRecord = z.infer<typeof insertComplianceRecordSchema>;
export type AuditLog = typeof auditLogs.$inferSelect;
export type InsertAuditLog = z.infer<typeof insertAuditLogSchema>;
export type Grant = typeof grants.$inferSelect;
export type InsertGrant = z.infer<typeof insertGrantSchema>;
export type Asset = typeof assets.$inferSelect;
export type InsertAsset = z.infer<typeof insertAssetSchema>;
export type Procurement = typeof procurements.$inferSelect;
export type InsertProcurement = z.infer<typeof insertProcurementSchema>;
export type CitizenService = typeof citizenServices.$inferSelect;
export type InsertCitizenService = z.infer<typeof insertCitizenServiceSchema>;
export type EnhancedTransaction = typeof enhancedTransactions.$inferSelect;
export type InsertEnhancedTransaction = z.infer<typeof insertEnhancedTransactionSchema>;

// HR & Employee Types
export type Employee = typeof employees.$inferSelect;
export type JobPosting = typeof jobPostings.$inferSelect;
export type JobApplication = typeof jobApplications.$inferSelect;
export type PerformanceReview = typeof performanceReviews.$inferSelect;
export type Timesheet = typeof timesheets.$inferSelect;
export type LeaveRequest = typeof leaveRequests.$inferSelect;
export type Training = typeof trainings.$inferSelect;

// Location Types
export type Location = typeof locations.$inferSelect;

// Fleet Management Types
export type Fleet = typeof fleet.$inferSelect;
export type FleetMaintenance = typeof fleetMaintenance.$inferSelect;
export type FuelLog = typeof fuelLogs.$inferSelect;

// Procurement Types
export type PurchaseRequisition = typeof purchaseRequisitions.$inferSelect;
export type PurchaseOrder = typeof purchaseOrders.$inferSelect;
export type RFP = typeof rfps.$inferSelect;
export type VendorBid = typeof vendorBids.$inferSelect;

// Inventory Types
export type Inventory = typeof inventory.$inferSelect;
export type InventoryTransaction = typeof inventoryTransactions.$inferSelect;

// Work Order Types
export type WorkOrder = typeof workOrders.$inferSelect;

// Contract Types
export type Contract = typeof contracts.$inferSelect;

// Emergency Types
export type EmergencyIncident = typeof emergencyIncidents.$inferSelect;

// Approval Workflow Types  
export type ApprovalWorkflow = typeof approvalWorkflows.$inferSelect;
export type InsertApprovalWorkflow = z.infer<typeof insertApprovalWorkflowSchema>;
export type ApprovalStage = typeof approvalStages.$inferSelect;
export type InsertApprovalStage = z.infer<typeof insertApprovalStageSchema>;
export type ApprovalRequest = typeof approvalRequests.$inferSelect;
export type InsertApprovalRequest = z.infer<typeof insertApprovalRequestSchema>;
export type ApprovalAction = typeof approvalActions.$inferSelect;
export type InsertApprovalAction = z.infer<typeof insertApprovalActionSchema>;
