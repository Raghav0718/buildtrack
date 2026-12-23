using { buildtrack as db } from '../db/schema';

@path: '/buildtrack'
service BuildTrackService {

    // Construction projects
    entity Projects
        as projection on db.Projects;

    // Assigned staff
    entity ProjectAssignments
        as projection on db.ProjectAssignments;

    // Planned construction activities
    entity ProjectActivities
        as projection on db.ProjectActivities;

    // Estimated materials and costs
    entity CostEstimates
        as projection on db.CostEstimates;

    // Construction plans and PDFs
    entity ProjectDocuments
        as projection on db.ProjectDocuments;

    // Staff expense submissions
    entity ActualExpenses
        as projection on db.ActualExpenses;

    // Uploaded bills
    entity ExpenseAttachments
        as projection on db.ExpenseAttachments;

    // Construction progress
    entity ProgressUpdates
        as projection on db.ProgressUpdates;

    // Site photographs
    entity ProgressAttachments
        as projection on db.ProgressAttachments;

    // Actual material consumption
    entity MaterialUsage
        as projection on db.MaterialUsage;

    // Manager approval history
    entity ApprovalHistory
        as projection on db.ApprovalHistory;

    // AI Agent conversation history
    entity AIConversations
        as projection on db.AIConversations;
}