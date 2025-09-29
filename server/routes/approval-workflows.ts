import { Router } from 'express';
import { z } from 'zod';
import { workflowEngine } from '../services/approval-workflow';
import { db } from '../db';
import { approvalWorkflows, approvalRequests, approvalActions } from '@shared/schema';
import { eq, and, or } from 'drizzle-orm';

const router = Router();

// Schema for workflow creation
const createWorkflowSchema = z.object({
  name: z.string(),
  entityType: z.string(),
  description: z.string().optional(),
  conditions: z.array(z.object({
    field: z.string(),
    operator: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'in']),
    value: z.any(),
  })),
  stages: z.array(z.object({
    name: z.string(),
    level: z.number(),
    approvers: z.array(z.string()),
    requiredApprovals: z.number(),
    allowSelfApproval: z.boolean().default(false),
    autoApprove: z.boolean().default(false),
    autoApproveConditions: z.array(z.object({
      field: z.string(),
      operator: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'in']),
      value: z.any(),
    })).optional(),
    escalationTimeHours: z.number().optional(),
    escalationApprovers: z.array(z.string()).optional(),
    notificationTemplates: z.object({
      pending: z.string().optional(),
      approved: z.string().optional(),
      rejected: z.string().optional(),
      escalated: z.string().optional(),
    }).optional(),
  })),
  organizationId: z.string(),
});

// Schema for approval submission
const submitApprovalSchema = z.object({
  entityType: z.string(),
  entityId: z.string(),
  data: z.record(z.any()),
  organizationId: z.string(),
});

// Schema for approval action
const approvalActionSchema = z.object({
  requestId: z.string(),
  action: z.enum(['approve', 'reject', 'comment', 'escalate']),
  comment: z.string().optional(),
  metadata: z.record(z.any()).optional(),
});

// Create workflow
router.post('/workflows', async (req: any, res) => {
  try {
    const validatedData = createWorkflowSchema.parse(req.body);
    
    const workflow = await workflowEngine.createWorkflow({
      ...validatedData,
      stages: validatedData.stages.map((stage, index) => ({
        ...stage,
        id: `stage_${index}`,
      })),
    });
    
    res.status(201).json({
      success: true,
      workflow,
    });
  } catch (error) {
    console.error('Error creating workflow:', error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: 'Invalid workflow data', 
        errors: error.errors 
      });
    }
    res.status(500).json({ 
      message: 'Failed to create workflow',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get workflows
router.get('/workflows', async (req: any, res) => {
  try {
    const { organizationId, entityType } = req.query;
    
    let query = db.select().from(approvalWorkflows);
    const conditions: any[] = [];
    
    if (organizationId) {
      conditions.push(eq(approvalWorkflows.organizationId, organizationId));
    }
    
    if (entityType) {
      conditions.push(eq(approvalWorkflows.entityType, entityType));
    }
    
    if (conditions.length > 0) {
      query = query.where(and(...conditions));
    }
    
    const workflows = await query;
    
    res.json({
      success: true,
      workflows,
    });
  } catch (error) {
    console.error('Error fetching workflows:', error);
    res.status(500).json({ 
      message: 'Failed to fetch workflows',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Submit for approval
router.post('/submit', async (req: any, res) => {
  try {
    const validatedData = submitApprovalSchema.parse(req.body);
    const userId = req.user?.id || req.body.requesterId;
    
    const request = await workflowEngine.submitForApproval({
      ...validatedData,
      requesterId: userId,
    });
    
    res.status(201).json({
      success: true,
      request,
    });
  } catch (error) {
    console.error('Error submitting for approval:', error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: 'Invalid approval data', 
        errors: error.errors 
      });
    }
    res.status(500).json({ 
      message: 'Failed to submit for approval',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Process approval action
router.post('/action', async (req: any, res) => {
  try {
    const validatedData = approvalActionSchema.parse(req.body);
    const userId = req.user?.id || req.body.userId;
    
    const result = await workflowEngine.processApprovalAction({
      ...validatedData,
      userId,
    });
    
    res.json({
      success: true,
      result,
    });
  } catch (error) {
    console.error('Error processing approval action:', error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: 'Invalid action data', 
        errors: error.errors 
      });
    }
    res.status(500).json({ 
      message: 'Failed to process approval action',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get pending approvals for user
router.get('/pending', async (req: any, res) => {
  try {
    const userId = req.user?.id || req.query.userId;
    const organizationId = req.query.organizationId;
    
    if (!userId || !organizationId) {
      return res.status(400).json({ message: 'User ID and Organization ID required' });
    }
    
    const pendingApprovals = await workflowEngine.getPendingApprovals(
      userId,
      organizationId
    );
    
    res.json({
      success: true,
      approvals: pendingApprovals,
    });
  } catch (error) {
    console.error('Error fetching pending approvals:', error);
    res.status(500).json({ 
      message: 'Failed to fetch pending approvals',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get approval request details
router.get('/requests/:id', async (req, res) => {
  try {
    const request = await db.select()
      .from(approvalRequests)
      .where(eq(approvalRequests.id, req.params.id))
      .limit(1);
    
    if (request.length === 0) {
      return res.status(404).json({ message: 'Approval request not found' });
    }
    
    // Get history
    const history = await workflowEngine.getApprovalHistory(req.params.id);
    
    res.json({
      success: true,
      request: request[0],
      history,
    });
  } catch (error) {
    console.error('Error fetching approval request:', error);
    res.status(500).json({ 
      message: 'Failed to fetch approval request',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get all approval requests
router.get('/requests', async (req: any, res) => {
  try {
    const { organizationId, status, entityType } = req.query;
    
    let query = db.select().from(approvalRequests);
    const conditions: any[] = [];
    
    if (organizationId) {
      conditions.push(eq(approvalRequests.organizationId, organizationId));
    }
    
    if (status) {
      conditions.push(eq(approvalRequests.status, status));
    }
    
    if (entityType) {
      conditions.push(eq(approvalRequests.entityType, entityType));
    }
    
    if (conditions.length > 0) {
      query = query.where(and(...conditions));
    }
    
    const requests = await query;
    
    res.json({
      success: true,
      requests,
    });
  } catch (error) {
    console.error('Error fetching approval requests:', error);
    res.status(500).json({ 
      message: 'Failed to fetch approval requests',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get approval history
router.get('/history/:requestId', async (req, res) => {
  try {
    const history = await workflowEngine.getApprovalHistory(req.params.requestId);
    
    res.json({
      success: true,
      history,
    });
  } catch (error) {
    console.error('Error fetching approval history:', error);
    res.status(500).json({ 
      message: 'Failed to fetch approval history',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Pre-defined workflow templates
router.get('/templates', async (req, res) => {
  const templates = [
    {
      name: 'Expense Approval',
      entityType: 'expense',
      description: 'Standard expense approval workflow',
      conditions: [
        { field: 'amount', operator: 'gt', value: 0 }
      ],
      stages: [
        {
          name: 'Manager Approval',
          level: 1,
          approvers: [], // Will be populated
          requiredApprovals: 1,
          allowSelfApproval: false,
          autoApprove: true,
          autoApproveConditions: [
            { field: 'amount', operator: 'lte', value: 100 }
          ],
        },
        {
          name: 'Finance Approval',
          level: 2,
          approvers: [],
          requiredApprovals: 1,
          allowSelfApproval: false,
          autoApprove: false,
          escalationTimeHours: 48,
        },
      ],
    },
    {
      name: 'Payment Approval',
      entityType: 'payment',
      description: 'Payment approval with amount thresholds',
      conditions: [
        { field: 'paymentType', operator: 'in', value: ['vendor', 'expense'] }
      ],
      stages: [
        {
          name: 'Department Head',
          level: 1,
          approvers: [],
          requiredApprovals: 1,
          allowSelfApproval: false,
          autoApprove: true,
          autoApproveConditions: [
            { field: 'amount', operator: 'lte', value: 500 }
          ],
        },
        {
          name: 'CFO Approval',
          level: 2,
          approvers: [],
          requiredApprovals: 1,
          allowSelfApproval: false,
          autoApprove: false,
          escalationTimeHours: 24,
        },
      ],
    },
    {
      name: 'Budget Modification',
      entityType: 'budget',
      description: 'Budget change approval workflow',
      conditions: [],
      stages: [
        {
          name: 'Budget Manager',
          level: 1,
          approvers: [],
          requiredApprovals: 2,
          allowSelfApproval: false,
          autoApprove: false,
        },
        {
          name: 'Executive Approval',
          level: 2,
          approvers: [],
          requiredApprovals: 1,
          allowSelfApproval: false,
          autoApprove: false,
          escalationTimeHours: 72,
        },
      ],
    },
  ];
  
  res.json({
    success: true,
    templates,
  });
});

export default router;