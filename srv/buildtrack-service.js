import cds from '@sap/cds';

const { SELECT } = cds.ql;

const ALLOWED_MIME_TYPES = [
    'application/pdf',
    'image/jpeg',
    'image/png'
];

const MAX_FILE_SIZE = 10 * 1024 * 1024;

export default class BuildTrackService extends cds.ApplicationService {

    async init() {

        // ==========================================
        // 1. DATABASE HELPERS
        // ==========================================

        const getProject = async (req, projectId) => {

            return cds.tx(req).run(
                SELECT.one.from('buildtrack.Projects')
                    .where({ ID: projectId })
            );
        };

        const getDocument = async (req, documentId) => {

            return cds.tx(req).run(
                SELECT.one.from('buildtrack.ProjectDocuments')
                    .columns(
                        'ID',
                        'project_ID',
                        'fileName',
                        'mimeType'
                    )
                    .where({ ID: documentId })
            );
        };

        const getAssignedProjectIds = async (req) => {

            const assignments = await cds.tx(req).run(
                SELECT.from('buildtrack.ProjectAssignments')
                    .columns('project_ID')
                    .where({
                        staffEmail: req.user.id,
                        status: 'Active'
                    })
            );

            return assignments.map(
                assignment => assignment.project_ID
            );
        };

        const getManagedProjectIds = async (req) => {

            const projects = await cds.tx(req).run(
                SELECT.from('buildtrack.Projects')
                    .columns('ID')
                    .where({
                        managerEmail: req.user.id
                    })
            );

            return projects.map(project => project.ID);
        };

        // ==========================================
        // 2. PROJECT MANAGER AUTHORIZATION
        // ==========================================

        const requireProjectManager = async (
            req,
            projectId
        ) => {

            if (!req.user.is('Manager')) {

                return req.reject(
                    403,
                    'Only Managers can modify project information'
                );
            }

            const project = await getProject(
                req,
                projectId
            );

            if (!project) {

                return req.reject(
                    404,
                    'Project not found'
                );
            }

            if (project.managerEmail !== req.user.id) {

                return req.reject(
                    403,
                    'Only the Manager who created this project can modify it'
                );
            }

            return project;
        };

        // ==========================================
        // 3. PROJECT VIEW AUTHORIZATION
        // ==========================================

        const requireProjectAccess = async (
            req,
            projectId
        ) => {

            const project = await getProject(
                req,
                projectId
            );

            if (!project) {

                return req.reject(
                    404,
                    'Project not found'
                );
            }

            if (
                req.user.is('Manager') &&
                project.managerEmail === req.user.id
            ) {
                return project;
            }

            if (req.user.is('Staff')) {

                const assignedIds =
                    await getAssignedProjectIds(req);

                if (assignedIds.includes(projectId)) {
                    return project;
                }
            }

            return req.reject(
                403,
                'You are not authorized to access this project'
            );
        };

        // ==========================================
        // 4. READ ACCESS CONTROL
        // ==========================================

        this.before('READ', '*', async (req) => {

            // ProjectDocuments has its own handler.
            if (
                req.target.name ===
                'BuildTrackService.ProjectDocuments'
            ) {
                return;
            }

            if (req.user.is('Manager')) {

                // Restrict project lists to owned projects.
                if (
                    req.target.name ===
                    'BuildTrackService.Projects'
                ) {

                    const ids =
                        await getManagedProjectIds(req);

                    req.query.where({
                        ID: { in: ids }
                    });
                }

                return;
            }

            if (!req.user.is('Staff')) {

                return req.reject(
                    403,
                    'Access denied'
                );
            }

            if (
                req.target.name ===
                'BuildTrackService.Projects'
            ) {

                const ids =
                    await getAssignedProjectIds(req);

                if (ids.length === 0) {

                    return req.reject(
                        403,
                        'You are not assigned to any project'
                    );
                }

                req.query.where({
                    ID: { in: ids }
                });

                return;
            }

            return req.reject(
                403,
                'This module is not yet available for Staff'
            );
        });

        // ==========================================
        // 5. MANAGER-ONLY MODIFICATIONS
        // ==========================================

        this.before(
            ['CREATE', 'UPDATE', 'DELETE'],
            '*',
            (req) => {

                if (!req.user.is('Manager')) {

                    return req.reject(
                        403,
                        'Only Managers can modify this information'
                    );
                }
            }
        );

        // ==========================================
        // 6. PROJECT VALIDATION
        // ==========================================

        const validateProject = (req, isCreate) => {

            const project = req.data;

            if (
                (isCreate ||
                    project.projectName !== undefined) &&
                !project.projectName?.trim()
            ) {

                return req.reject(
                    400,
                    'Project name is required'
                );
            }

            if (
                (isCreate ||
                    project.location !== undefined) &&
                !project.location?.trim()
            ) {

                return req.reject(
                    400,
                    'Project location is required'
                );
            }

            if (
                (isCreate ||
                    project.areaSqFt !== undefined) &&
                (
                    project.areaSqFt == null ||
                    !Number.isFinite(
                        Number(project.areaSqFt)
                    ) ||
                    Number(project.areaSqFt) <= 0
                )
            ) {

                return req.reject(
                    400,
                    'Area must be greater than zero'
                );
            }

            if (
                (isCreate ||
                    project.numberOfFloors !== undefined) &&
                (
                    project.numberOfFloors == null ||
                    !Number.isInteger(
                        Number(project.numberOfFloors)
                    ) ||
                    Number(project.numberOfFloors) < 1
                )
            ) {

                return req.reject(
                    400,
                    'Number of floors must be at least 1'
                );
            }

            if (
                project.estimatedBudget !== undefined &&
                (
                    project.estimatedBudget == null ||
                    !Number.isFinite(
                        Number(project.estimatedBudget)
                    ) ||
                    Number(project.estimatedBudget) < 0
                )
            ) {

                return req.reject(
                    400,
                    'Estimated budget cannot be negative'
                );
            }

            if (
                project.startDate &&
                project.expectedEndDate &&
                project.expectedEndDate <
                project.startDate
            ) {

                return req.reject(
                    400,
                    'Completion date cannot be before start date'
                );
            }
        };

        // ==========================================
        // 7. CREATE PROJECT
        // ==========================================

        this.before('CREATE', 'Projects', (req) => {

            validateProject(req, true);

            req.data.status = 'Planned';

            req.data.managerEmail = req.user.id;
        });

        // ==========================================
        // 8. UPDATE PROJECT
        // ==========================================

        this.before('UPDATE', 'Projects', async (req) => {

            const projectId =
                req.params?.[0]?.ID ||
                req.data.ID;

            if (!projectId) {

                return req.reject(
                    400,
                    'Project ID is required'
                );
            }

            const existingProject =
                await requireProjectManager(
                    req,
                    projectId
                );

            if (
                req.data.ID !== undefined &&
                req.data.ID !== projectId
            ) {

                return req.reject(
                    400,
                    'Project ID cannot be changed'
                );
            }

            if (
                req.data.managerEmail !== undefined &&
                req.data.managerEmail !==
                existingProject.managerEmail
            ) {

                return req.reject(
                    403,
                    'Project Manager cannot be changed'
                );
            }

            const protectedFields = [
                'createdAt',
                'createdBy',
                'modifiedAt',
                'modifiedBy'
            ];

            for (const field of protectedFields) {

                if (
                    Object.prototype.hasOwnProperty.call(
                        req.data,
                        field
                    )
                ) {

                    return req.reject(
                        400,
                        `${field} cannot be modified directly`
                    );
                }
            }

            validateProject(req, false);
        });

        // ==========================================
        // 9. DELETE PROJECT
        // ==========================================

        this.before('DELETE', 'Projects', async (req) => {

            const projectId =
                req.params?.[0]?.ID ||
                req.data.ID;

            if (!projectId) {

                return req.reject(
                    400,
                    'Project ID is required'
                );
            }

            await requireProjectManager(
                req,
                projectId
            );
        });

        // ==========================================
        // 10. CREATE STAFF ASSIGNMENT
        // ==========================================

        this.before(
            'CREATE',
            'ProjectAssignments',
            async (req) => {

                const assignment = req.data;

                if (!assignment.project_ID) {

                    return req.reject(
                        400,
                        'Project ID is required'
                    );
                }

                if (!assignment.staffEmail?.trim()) {

                    return req.reject(
                        400,
                        'Staff email is required'
                    );
                }

                const email =
                    assignment.staffEmail
                        .trim()
                        .toLowerCase();

                const emailPattern =
                    /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

                if (!emailPattern.test(email)) {

                    return req.reject(
                        400,
                        'Enter a valid Staff email address'
                    );
                }

                assignment.staffEmail = email;

                await requireProjectManager(
                    req,
                    assignment.project_ID
                );

                const existingAssignment =
                    await cds.tx(req).run(

                        SELECT.one.from(
                            'buildtrack.ProjectAssignments'
                        ).where({
                            project_ID:
                                assignment.project_ID,
                            staffEmail: email
                        })
                    );

                if (existingAssignment) {

                    return req.reject(
                        409,
                        'This Staff member is already assigned to the project'
                    );
                }

                assignment.status = 'Active';

                assignment.assignedDate =
                    new Date()
                        .toISOString()
                        .slice(0, 10);
            }
        );

        // ==========================================
        // 11. MODIFY STAFF ASSIGNMENT
        // ==========================================

        this.before(
            ['UPDATE', 'DELETE'],
            'ProjectAssignments',
            async (req) => {

                const assignmentId =
                    req.params?.[0]?.ID ||
                    req.data.ID;

                if (!assignmentId) {

                    return req.reject(
                        400,
                        'Assignment ID is required'
                    );
                }

                const assignment =
                    await cds.tx(req).run(

                        SELECT.one.from(
                            'buildtrack.ProjectAssignments'
                        ).where({
                            ID: assignmentId
                        })
                    );

                if (!assignment) {

                    return req.reject(
                        404,
                        'Assignment not found'
                    );
                }

                await requireProjectManager(
                    req,
                    assignment.project_ID
                );

                if (
                    req.data.project_ID !== undefined &&
                    req.data.project_ID !==
                    assignment.project_ID
                ) {

                    return req.reject(
                        400,
                        'Cannot change the assigned project'
                    );
                }

                if (
                    req.data.staffEmail !== undefined &&
                    req.data.staffEmail !==
                    assignment.staffEmail
                ) {

                    return req.reject(
                        400,
                        'Cannot change the assigned email'
                    );
                }
            }
        );

        // ==========================================
        // 12. DOCUMENT CREATE VALIDATION
        // ==========================================

        this.before(
            'CREATE',
            'ProjectDocuments',
            async (req) => {

                const document = req.data;

                if (!document.project_ID) {

                    return req.reject(
                        400,
                        'Project ID is required'
                    );
                }

                await requireProjectManager(
                    req,
                    document.project_ID
                );

                if (!document.fileName?.trim()) {

                    return req.reject(
                        400,
                        'Document filename is required'
                    );
                }

                if (
                    !ALLOWED_MIME_TYPES.includes(
                        document.mimeType
                    )
                ) {

                    return req.reject(
                        400,
                        'Only PDF, JPG and PNG files are allowed'
                    );
                }

                document.uploadedBy = req.user.id;

                document.uploadedAt =
                    new Date().toISOString();
            }
        );

        // ==========================================
        // 13. DOCUMENT UPDATE / DELETE
        // ==========================================

        this.before(
            ['UPDATE', 'DELETE'],
            'ProjectDocuments',
            async (req) => {

                const documentId =
                    req.params?.[0]?.ID ||
                    req.data.ID;

                if (!documentId) {

                    return req.reject(
                        400,
                        'Document ID is required'
                    );
                }

                const document = await getDocument(
                    req,
                    documentId
                );

                if (!document) {

                    return req.reject(
                        404,
                        'Document not found'
                    );
                }

                await requireProjectManager(
                    req,
                    document.project_ID
                );

                if (
                    req.data.project_ID !== undefined &&
                    req.data.project_ID !==
                    document.project_ID
                ) {

                    return req.reject(
                        400,
                        'Cannot move a document to another project'
                    );
                }

                if (
                    req.data.uploadedBy !== undefined &&
                    req.data.uploadedBy !== req.user.id
                ) {

                    return req.reject(
                        403,
                        'Document uploader cannot be changed'
                    );
                }

                if (
                    req.data.mimeType !== undefined &&
                    !ALLOWED_MIME_TYPES.includes(
                        req.data.mimeType
                    )
                ) {

                    return req.reject(
                        400,
                        'Unsupported document type'
                    );
                }

                // Preliminary check for ordinary requests.
                // Streamed uploads require separate byte-level
                // enforcement before production use.
                const contentLength = Number(
                    req.http?.req?.headers?.[
                        'content-length'
                    ]
                );

                if (
                    Number.isFinite(contentLength) &&
                    contentLength > MAX_FILE_SIZE
                ) {

                    return req.reject(
                        413,
                        'Maximum document size is 10 MB'
                    );
                }

                if (
                    Buffer.isBuffer(req.data.content) &&
                    req.data.content.length > MAX_FILE_SIZE
                ) {

                    return req.reject(
                        413,
                        'Maximum document size is 10 MB'
                    );
                }
            }
        );

        // ==========================================
        // 14. DOCUMENT READ AUTHORIZATION
        // ==========================================

        this.before(
            'READ',
            'ProjectDocuments',
            async (req) => {

                if (
                    !req.user.is('Manager') &&
                    !req.user.is('Staff')
                ) {

                    return req.reject(
                        403,
                        'Access denied'
                    );
                }

                // A direct document request must be
                // checked against its actual project.
                const documentId =
                    req.params?.[0]?.ID;

                if (documentId) {

                    const document = await getDocument(
                        req,
                        documentId
                    );

                    if (!document) {

                        return req.reject(
                            404,
                            'Document not found'
                        );
                    }

                    await requireProjectAccess(
                        req,
                        document.project_ID
                    );

                    return;
                }

                // Collection requests are filtered
                // to authorized projects.
                const projectIds =
                    req.user.is('Manager')
                        ? await getManagedProjectIds(req)
                        : await getAssignedProjectIds(req);

                if (projectIds.length === 0) {

                    return req.reject(
                        403,
                        'No authorized projects available'
                    );
                }

                req.query.where({
                    project_ID: {
                        in: projectIds
                    }
                });
            }
        );

        return super.init();
    }
}