namespace buildtrack;

using { cuid, managed } from '@sap/cds/common';

// ==========================================
// 1. PROJECTS
// ==========================================

entity Projects : cuid, managed {

    projectName         : String(100);
    projectDescription  : String(1000);
    location            : String(100);
    buildingType        : String(30);

    areaSqFt            : Decimal(12,2);
    numberOfFloors      : Integer;
    constructionQuality : String(30);

    estimatedBudget     : Decimal(15,2);

    startDate           : Date;
    expectedEndDate     : Date;

    status              : String(30) default 'Planned';
    managerEmail        : String(150);
}

// ==========================================
// 2. PROJECT STAFF ASSIGNMENTS
// ==========================================

entity ProjectAssignments : cuid, managed {

    project             : Association to Projects;
    staffEmail          : String(150);
    assignedDate        : Date;
    status              : String(30) default 'Active';
}

// ==========================================
// 3. CONSTRUCTION ACTIVITIES
// ==========================================

entity ProjectActivities : cuid, managed {

    project             : Association to Projects;
    activityName        : String(100);
    plannedQuantity     : Decimal(12,2);
    unit                : String(30);
    activityWeight      : Decimal(5,2);

    plannedStartDate    : Date;
    plannedEndDate      : Date;

    status              : String(30) default 'Not Started';
}

// ==========================================
// 4. COST ESTIMATES
// ==========================================

entity CostEstimates : cuid, managed {

    project             : Association to Projects;
    category            : String(50);
    materialName        : String(100);

    estimatedQuantity   : Decimal(12,2);
    unit                : String(30);

    estimatedUnitCost   : Decimal(15,2);
    estimatedCost       : Decimal(15,2);
}

// ==========================================
// 5. CONSTRUCTION DOCUMENTS
// ==========================================

entity ProjectDocuments : cuid, managed {

    project             : Association to Projects;

    documentName        : String(255);
    documentType        : String(50);

    fileName            : String(255);

    mimeType            : String(100)
                          @Core.IsMediaType;

    @Core.MediaType: mimeType
    @Core.ContentDisposition.Filename: fileName
    content             : LargeBinary;

    uploadedBy          : String(150);
    uploadedAt          : Timestamp;
}

// ==========================================
// 6. ACTUAL EXPENSES
// ==========================================

entity ActualExpenses : cuid, managed {

    project             : Association to Projects;

    category            : String(50);
    materialName        : String(100);
    supplierName        : String(150);
    invoiceNumber       : String(100);

    quantity            : Decimal(12,2);
    unit                : String(30);
    actualCost          : Decimal(15,2);
    expenseDate         : Date;

    submittedBy         : String(150);

    approvalStatus      : String(30) default 'Pending';
    reviewedBy          : String(150);
    reviewedAt          : Timestamp;
    rejectionReason     : String(500);
}

// ==========================================
// 7. BILL ATTACHMENTS
// ==========================================

entity ExpenseAttachments : cuid, managed {

    expense             : Association to ActualExpenses;

    fileName            : String(255);

    mimeType            : String(100)
                          @Core.IsMediaType;

    @Core.MediaType: mimeType
    @Core.ContentDisposition.Filename: fileName
    content             : LargeBinary;

    uploadedBy          : String(150);
    uploadedAt          : Timestamp;
}

// ==========================================
// 8. PROGRESS UPDATES
// ==========================================

entity ProgressUpdates : cuid, managed {

    project             : Association to Projects;
    activity            : Association to ProjectActivities;

    completedQuantity   : Decimal(12,2);
    updateDate          : Date;
    remarks             : String(500);

    submittedBy         : String(150);

    approvalStatus      : String(30) default 'Pending';
    reviewedBy          : String(150);
    reviewedAt          : Timestamp;
    rejectionReason     : String(500);
}

// ==========================================
// 9. PROGRESS PHOTOGRAPHS
// ==========================================

entity ProgressAttachments : cuid, managed {

    progressUpdate      : Association to ProgressUpdates;

    fileName            : String(255);

    mimeType            : String(100)
                          @Core.IsMediaType;

    @Core.MediaType: mimeType
    @Core.ContentDisposition.Filename: fileName
    content             : LargeBinary;

    uploadedBy          : String(150);
    uploadedAt          : Timestamp;
}

// ==========================================
// 10. MATERIAL USAGE
// ==========================================

entity MaterialUsage : cuid, managed {

    project             : Association to Projects;
    activity            : Association to ProjectActivities;

    materialName        : String(100);
    quantityUsed        : Decimal(12,2);
    unit                : String(30);
    usageDate           : Date;
    remarks             : String(500);

    submittedBy         : String(150);

    approvalStatus      : String(30) default 'Pending';
    reviewedBy          : String(150);
    reviewedAt          : Timestamp;
    rejectionReason     : String(500);
}

// ==========================================
// 11. APPROVAL HISTORY
// ==========================================

entity ApprovalHistory : cuid, managed {

    project             : Association to Projects;

    expense             : Association to ActualExpenses;
    progressUpdate      : Association to ProgressUpdates;
    materialUsage       : Association to MaterialUsage;

    approvalType        : String(30);
    decision            : String(30);

    reviewedBy          : String(150);
    reviewDate          : Timestamp;
    comments            : String(500);
}

// ==========================================
// 12. AI AGENT CONVERSATIONS
// ==========================================

entity AIConversations : cuid, managed {

    project             : Association to Projects;

    userEmail           : String(150);
    userQuestion        : LargeString;
    agentResponse       : LargeString;

    createdAt           : Timestamp;
}