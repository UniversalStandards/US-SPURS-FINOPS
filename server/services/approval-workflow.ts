import { db } from '../db';
import { 
  approvalWorkflows, 
  approvalStages, 
  approvalRequests, 
  approvalActions,
  workflowStatusEnum,
  approvalActionEnum
} from '@shared/schema';
import { eq, and, or, gte, lte, sql } from 'drizzle-orm';

// Workflow types and interfaces
export interface WorkflowRule {
  field: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'in';
  value: any;
}

export interface WorkflowStage {
  id: string;
  name: string;
  level: number;
  approvers: string[]; // User IDs
  requiredApprovals: number;
  allowSelfApproval: boolean;
  autoApprove: boolean;
  autoApproveConditions?: WorkflowRule[];
  escalationTimeHours?: number;
  escalationApprovers?: string[];
  notificationTemplates?: {
    pending?: string;
    approved?: string;
    rejected?: string;
    escalated?: string;
  };
}

export interface ApprovalRequest {
  id: string;
  workflowId: string;
  entityType: string;
  entityId: string;
  requesterId: string;
  currentStage: number;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  data: Record<string, any>;
  history: ApprovalAction[];
}

export interface ApprovalAction {
  id: string;
  requestId: string;
  stageId: string;
  action: 'approve' | 'reject' | 'comment' | 'escalate';
  userId: string;
  comment?: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

// Workflow Engine
export class WorkflowEngine {
  
  // Create a new workflow
  async createWorkflow(params: {
    name: string;
    entityType: string;
    description?: string;
    conditions: WorkflowRule[];
    stages: WorkflowStage[];
    organizationId: string;
  }) {
    try {
      // Create workflow
      const [workflow] = await db.insert(approvalWorkflows).values({
        name: params.name,
        entityType: params.entityType,
        description: params.description,
        conditions: params.conditions,
        isActive: true,
        organizationId: params.organizationId,
      }).returning();
      
      // Create stages
      for (const stage of params.stages) {
        await db.insert(approvalStages).values({
          workflowId: workflow.id,
          name: stage.name,
          level: stage.level,
          approvers: stage.approvers,
          requiredApprovals: stage.requiredApprovals,
          allowSelfApproval: stage.allowSelfApproval,
          autoApprove: stage.autoApprove,
          autoApproveConditions: stage.autoApproveConditions,
          escalationTimeHours: stage.escalationTimeHours,
          escalationApprovers: stage.escalationApprovers,
          notificationTemplates: stage.notificationTemplates,
        });
      }
      
      return workflow;
    } catch (error) {
      throw new Error(`Failed to create workflow: ${error}`);
    }
  }
  
  // Find applicable workflows
  async findApplicableWorkflows(params: {
    entityType: string;
    data: Record<string, any>;
    organizationId: string;
  }): Promise<any[]> {
    try {
      const workflows = await db.select()
        .from(approvalWorkflows)
        .where(and(
          eq(approvalWorkflows.entityType, params.entityType),
          eq(approvalWorkflows.organizationId, params.organizationId),
          eq(approvalWorkflows.isActive, true)
        ));
      
      // Filter by conditions
      const applicable = workflows.filter(workflow => {
        const conditions = workflow.conditions as WorkflowRule[];
        if (!conditions || conditions.length === 0) return true;
        
        return conditions.every(condition => {
          const fieldValue = params.data[condition.field];
          
          switch (condition.operator) {
            case 'eq':
              return fieldValue === condition.value;
            case 'neq':
              return fieldValue !== condition.value;
            case 'gt':
              return fieldValue > condition.value;
            case 'gte':
              return fieldValue >= condition.value;
            case 'lt':
              return fieldValue < condition.value;
            case 'lte':
              return fieldValue <= condition.value;
            case 'contains':
              return String(fieldValue).includes(condition.value);
            case 'in':
              return condition.value.includes(fieldValue);
            default:
              return false;
          }
        });
      });
      
      return applicable;
    } catch (error) {
      throw new Error(`Failed to find workflows: ${error}`);
    }
  }
  
  // Submit approval request
  async submitForApproval(params: {
    entityType: string;
    entityId: string;
    requesterId: string;
    data: Record<string, any>;
    organizationId: string;
  }) {
    try {
      // Find applicable workflows
      const workflows = await this.findApplicableWorkflows({
        entityType: params.entityType,
        data: params.data,
        organizationId: params.organizationId,
      });
      
      if (workflows.length === 0) {
        throw new Error('No applicable workflow found');
      }
      
      // Use the first matching workflow (could be enhanced to handle multiple)
      const workflow = workflows[0];
      
      // Get first stage
      const stages = await db.select()
        .from(approvalStages)
        .where(eq(approvalStages.workflowId, workflow.id))
        .orderBy(approvalStages.level);
      
      if (stages.length === 0) {
        throw new Error('No stages defined in workflow');
      }
      
      const firstStage = stages[0];
      
      // Check if auto-approve conditions are met
      if (firstStage.autoApprove && this.checkAutoApproveConditions(
        firstStage.autoApproveConditions as WorkflowRule[],
        params.data
      )) {
        // Auto-approve and move to next stage or complete
        const [request] = await db.insert(approvalRequests).values({
          workflowId: workflow.id,
          entityType: params.entityType,
          entityId: params.entityId,
          requesterId: params.requesterId,
          currentStageId: firstStage.id,
          status: stages.length === 1 ? 'approved' : 'pending',
          requestData: params.data,
          organizationId: params.organizationId,
        }).returning();
        
        // Record auto-approval action
        await db.insert(approvalActions).values({
          requestId: request.id,
          stageId: firstStage.id,
          userId: 'system',
          action: 'approve',
          comment: 'Auto-approved based on conditions',
        });
        
        if (stages.length > 1) {
          // Move to next stage
          await this.moveToNextStage(request.id, stages[1].id);
        }
        
        return request;
      }
      
      // Create approval request
      const [request] = await db.insert(approvalRequests).values({
        workflowId: workflow.id,
        entityType: params.entityType,
        entityId: params.entityId,
        requesterId: params.requesterId,
        currentStageId: firstStage.id,
        status: 'pending',
        requestData: params.data,
        organizationId: params.organizationId,
      }).returning();
      
      // Send notifications to approvers
      await this.notifyApprovers(firstStage.id, request.id);
      
      return request;
    } catch (error) {
      throw new Error(`Failed to submit for approval: ${error}`);
    }
  }
  
  // Process approval action
  async processApprovalAction(params: {
    requestId: string;
    userId: string;
    action: 'approve' | 'reject' | 'comment' | 'escalate';
    comment?: string;
    metadata?: Record<string, any>;
  }) {
    try {
      // Get request details
      const [request] = await db.select()
        .from(approvalRequests)
        .where(eq(approvalRequests.id, params.requestId));
      
      if (!request) {
        throw new Error('Approval request not found');
      }
      
      if (request.status !== 'pending') {
        throw new Error('Request is not pending');
      }
      
      // Get current stage
      const [currentStage] = await db.select()
        .from(approvalStages)
        .where(eq(approvalStages.id, request.currentStageId));
      
      if (!currentStage) {
        throw new Error('Current stage not found');
      }
      
      // Check if user is authorized approver
      const approvers = currentStage.approvers as string[];
      if (!approvers.includes(params.userId) && params.action !== 'comment') {
        throw new Error('User not authorized to approve at this stage');
      }
      
      // Check self-approval
      if (!currentStage.allowSelfApproval && 
          request.requesterId === params.userId && 
          params.action === 'approve') {
        throw new Error('Self-approval not allowed');
      }
      
      // Record action
      await db.insert(approvalActions).values({
        requestId: params.requestId,
        stageId: currentStage.id,
        userId: params.userId,
        action: params.action,
        comment: params.comment,
        metadata: params.metadata,
      });
      
      // Handle different actions
      switch (params.action) {
        case 'approve':
          await this.handleApproval(request, currentStage);
          break;
        case 'reject':
          await this.handleRejection(request, currentStage);
          break;
        case 'escalate':
          await this.handleEscalation(request, currentStage);
          break;
      }
      
      return { success: true };
    } catch (error) {
      throw new Error(`Failed to process approval: ${error}`);
    }
  }
  
  // Handle approval
  private async handleApproval(request: any, stage: any) {
    // Count approvals for this stage
    const actions = await db.select()
      .from(approvalActions)
      .where(and(
        eq(approvalActions.requestId, request.id),
        eq(approvalActions.stageId, stage.id),
        eq(approvalActions.action, 'approve')
      ));
    
    const approvalCount = actions.length;
    const requiredApprovals = stage.requiredApprovals || 1;
    
    if (approvalCount >= requiredApprovals) {
      // Get all stages
      const stages = await db.select()
        .from(approvalStages)
        .where(eq(approvalStages.workflowId, request.workflowId))
        .orderBy(approvalStages.level);
      
      const currentIndex = stages.findIndex(s => s.id === stage.id);
      
      if (currentIndex < stages.length - 1) {
        // Move to next stage
        const nextStage = stages[currentIndex + 1];
        await this.moveToNextStage(request.id, nextStage.id);
      } else {
        // All stages complete - approve request
        await db.update(approvalRequests)
          .set({ 
            status: 'approved',
            completedAt: new Date(),
          })
          .where(eq(approvalRequests.id, request.id));
      }
    }
  }
  
  // Handle rejection
  private async handleRejection(request: any, stage: any) {
    await db.update(approvalRequests)
      .set({ 
        status: 'rejected',
        completedAt: new Date(),
      })
      .where(eq(approvalRequests.id, request.id));
  }
  
  // Handle escalation
  private async handleEscalation(request: any, stage: any) {
    const escalationApprovers = stage.escalationApprovers as string[];
    if (escalationApprovers && escalationApprovers.length > 0) {
      // Update stage approvers to escalation approvers
      await db.update(approvalStages)
        .set({ 
          approvers: escalationApprovers,
        })
        .where(eq(approvalStages.id, stage.id));
      
      // Notify escalation approvers
      await this.notifyApprovers(stage.id, request.id);
    }
  }
  
  // Move to next stage
  private async moveToNextStage(requestId: string, nextStageId: string) {
    await db.update(approvalRequests)
      .set({ 
        currentStageId: nextStageId,
      })
      .where(eq(approvalRequests.id, requestId));
    
    // Notify next stage approvers
    await this.notifyApprovers(nextStageId, requestId);
  }
  
  // Check auto-approve conditions
  private checkAutoApproveConditions(
    conditions: WorkflowRule[] | undefined, 
    data: Record<string, any>
  ): boolean {
    if (!conditions || conditions.length === 0) return false;
    
    return conditions.every(condition => {
      const fieldValue = data[condition.field];
      
      switch (condition.operator) {
        case 'eq':
          return fieldValue === condition.value;
        case 'neq':
          return fieldValue !== condition.value;
        case 'gt':
          return fieldValue > condition.value;
        case 'gte':
          return fieldValue >= condition.value;
        case 'lt':
          return fieldValue < condition.value;
        case 'lte':
          return fieldValue <= condition.value;
        case 'contains':
          return String(fieldValue).includes(condition.value);
        case 'in':
          return condition.value.includes(fieldValue);
        default:
          return false;
      }
    });
  }
  
  // Notify approvers
  private async notifyApprovers(stageId: string, requestId: string) {
    // Implementation would send notifications via email, SMS, or in-app
    // This is a placeholder for notification logic
    const [stage] = await db.select()
      .from(approvalStages)
      .where(eq(approvalStages.id, stageId));
    
    if (stage) {
      const approvers = stage.approvers as string[];
      // Send notifications to approvers
      console.log(`Notifying approvers: ${approvers.join(', ')} for request ${requestId}`);
    }
  }
  
  // Check for escalations
  async checkEscalations() {
    try {
      const pendingRequests = await db.select()
        .from(approvalRequests)
        .where(eq(approvalRequests.status, 'pending'));
      
      for (const request of pendingRequests) {
        const [stage] = await db.select()
          .from(approvalStages)
          .where(eq(approvalStages.id, request.currentStageId));
        
        if (stage && stage.escalationTimeHours && request.createdAt) {
          const hoursElapsed = (Date.now() - request.createdAt.getTime()) / (1000 * 60 * 60);
          
          if (hoursElapsed >= stage.escalationTimeHours) {
            await this.handleEscalation(request, stage);
          }
        }
      }
    } catch (error) {
      console.error('Error checking escalations:', error);
    }
  }
  
  // Get approval history
  async getApprovalHistory(requestId: string) {
    return await db.select()
      .from(approvalActions)
      .where(eq(approvalActions.requestId, requestId))
      .orderBy(approvalActions.createdAt);
  }
  
  // Get pending approvals for user
  async getPendingApprovals(userId: string, organizationId: string) {
    const requests = await db.select()
      .from(approvalRequests)
      .innerJoin(
        approvalStages,
        eq(approvalRequests.currentStageId, approvalStages.id)
      )
      .where(and(
        eq(approvalRequests.status, 'pending'),
        eq(approvalRequests.organizationId, organizationId)
      ));
    
    // Filter by approver
    return requests.filter(r => {
      const approvers = r.approval_stages.approvers as string[];
      return approvers.includes(userId);
    });
  }
}

// Export singleton instance
export const workflowEngine = new WorkflowEngine();

// Scheduled job to check escalations (run every hour)
setInterval(() => {
  workflowEngine.checkEscalations();
}, 60 * 60 * 1000);