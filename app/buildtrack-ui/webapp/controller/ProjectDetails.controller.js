sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/mvc/XMLView",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function (
    Controller,
    XMLView,
    JSONModel,
    MessageBox,
    MessageToast
) {
    "use strict";

    return Controller.extend("buildtrack.controller.ProjectDetails", {

        // =====================================
        // 1. INITIALIZATION
        // =====================================

        onInit: function () {

            this.getView().setModel(
                new JSONModel({
                    project: {},
                    staff: [],
                    materials: [],
                    documents: [],
                    canEdit: false,
                    editMode: false
                }),
                "details"
            );

            this._originalProject = null;
        },

        // =====================================
        // 2. AUTHENTICATION HEADERS
        // =====================================

        getAuthHeaders: function () {

            var oSession = window.buildtrackSession;

            if (!oSession || !oSession.authorization) {
                throw new Error(
                    "Please sign in to BuildTrack again."
                );
            }

            return {
                "Authorization": oSession.authorization,
                "Accept": "application/json",
                "Content-Type": "application/json"
            };
        },

        // =====================================
        // 3. API REQUEST HELPER
        // =====================================

        apiRequest: async function (sUrl, sMethod, oBody) {

            var oOptions = {
                method: sMethod,
                headers: this.getAuthHeaders(),
                credentials: "same-origin"
            };

            if (oBody !== undefined) {
                oOptions.body = JSON.stringify(oBody);
            }

            var oResponse = await fetch(sUrl, oOptions);

            if (!oResponse.ok) {

                var sError = await oResponse.text();

                throw new Error(
                    "Request failed (" +
                    oResponse.status +
                    "): " +
                    sError
                );
            }

            if (oResponse.status === 204) {
                return null;
            }

            return oResponse.json();
        },

        // =====================================
        // 4. LOAD PROJECT DETAILS
        // =====================================

        loadProject: async function (sProjectId) {

            try {

                if (!sProjectId) {
                    throw new Error("Project ID is missing.");
                }

                var oModel = this.getView()
                    .getModel("details");

                var oSession = window.buildtrackSession;

                if (!oSession) {
                    throw new Error("Please sign in again.");
                }

                var oProject = await this.apiRequest(
                    "/buildtrack/Projects(" +
                    sProjectId +
                    ")",
                    "GET"
                );

                this._originalProject = JSON.parse(
                    JSON.stringify(oProject)
                );

                oModel.setProperty(
                    "/project",
                    oProject
                );

                oModel.setProperty(
                    "/editMode",
                    false
                );

                var bCanEdit =
                    oSession.role === "Manager" &&
                    oProject.managerEmail === oSession.email;

                oModel.setProperty(
                    "/canEdit",
                    bCanEdit
                );

                // Clear previous related data
                oModel.setProperty("/staff", []);
                oModel.setProperty("/materials", []);
                oModel.setProperty("/documents", []);

                // Related entities currently have
                // Manager-oriented access rules.
                if (oSession.role === "Manager") {

                    var aResults = await Promise.all([

                        this.apiRequest(
                            "/buildtrack/ProjectAssignments?" +
                            "$filter=project_ID eq " +
                            sProjectId,
                            "GET"
                        ),

                        this.apiRequest(
                            "/buildtrack/CostEstimates?" +
                            "$filter=project_ID eq " +
                            sProjectId,
                            "GET"
                        ),

                        this.apiRequest(
                            "/buildtrack/ProjectDocuments?" +
                            "$filter=project_ID eq " +
                            sProjectId +
                            "&$select=ID,documentName,fileName,mimeType",
                            "GET"
                        )

                    ]);

                    oModel.setProperty(
                        "/staff",
                        aResults[0].value || []
                    );

                    oModel.setProperty(
                        "/materials",
                        aResults[1].value || []
                    );

                    oModel.setProperty(
                        "/documents",
                        aResults[2].value || []
                    );
                }

            } catch (oError) {

                console.error(oError);

                MessageBox.error(
                    "Unable to load project details: " +
                    oError.message
                );
            }
        },

        // =====================================
        // 5. ENABLE PROJECT EDITING
        // =====================================

        onEdit: function () {

            var oModel = this.getView()
                .getModel("details");

            if (!oModel.getProperty("/canEdit")) {

                MessageBox.error(
                    "Only the project's Manager can edit it."
                );

                return;
            }

            this._originalProject = JSON.parse(
                JSON.stringify(
                    oModel.getProperty("/project")
                )
            );

            oModel.setProperty(
                "/editMode",
                true
            );
        },

        // =====================================
        // 6. CANCEL EDITING
        // =====================================

        onCancel: function () {

            var oModel = this.getView()
                .getModel("details");

            if (this._originalProject) {

                oModel.setProperty(
                    "/project",
                    JSON.parse(
                        JSON.stringify(
                            this._originalProject
                        )
                    )
                );
            }

            oModel.setProperty(
                "/editMode",
                false
            );
        },

        // =====================================
        // 7. SAVE PROJECT CHANGES
        // =====================================

        onSave: async function () {

            var oModel = this.getView()
                .getModel("details");

            if (!oModel.getProperty("/canEdit")) {

                MessageBox.error(
                    "Editing is not permitted."
                );

                return;
            }

            var oProject = oModel.getProperty("/project");

            // Validate project name
            if (
                !oProject.projectName ||
                !oProject.projectName.trim()
            ) {

                MessageBox.error(
                    "Project name is required."
                );

                return;
            }

            // Validate location
            if (
                !oProject.location ||
                !oProject.location.trim()
            ) {

                MessageBox.error(
                    "Project location is required."
                );

                return;
            }

            // Validate area
            if (
                !Number.isFinite(Number(oProject.areaSqFt)) ||
                Number(oProject.areaSqFt) <= 0
            ) {

                MessageBox.error(
                    "Enter a valid building area."
                );

                return;
            }

            // Validate floors
            if (
                !Number.isInteger(
                    Number(oProject.numberOfFloors)
                ) ||
                Number(oProject.numberOfFloors) < 1
            ) {

                MessageBox.error(
                    "Enter a valid number of floors."
                );

                return;
            }

            // Validate budget
            if (
                !Number.isFinite(
                    Number(oProject.estimatedBudget)
                ) ||
                Number(oProject.estimatedBudget) < 0
            ) {

                MessageBox.error(
                    "Enter a valid estimated budget."
                );

                return;
            }

            // Validate dates
            if (
                oProject.startDate &&
                oProject.expectedEndDate &&
                oProject.expectedEndDate <
                oProject.startDate
            ) {

                MessageBox.error(
                    "Completion date cannot be before start date."
                );

                return;
            }

            var oUpdate = {

                projectName:
                    oProject.projectName.trim(),

                projectDescription:
                    oProject.projectDescription || "",

                location:
                    oProject.location.trim(),

                buildingType:
                    oProject.buildingType || "",

                areaSqFt:
                    Number(oProject.areaSqFt),

                numberOfFloors:
                    Number(oProject.numberOfFloors),

                constructionQuality:
                    oProject.constructionQuality || "",

                estimatedBudget:
                    Number(oProject.estimatedBudget),

                startDate:
                    oProject.startDate || null,

                expectedEndDate:
                    oProject.expectedEndDate || null
            };

            try {

                await this.apiRequest(
                    "/buildtrack/Projects(" +
                    oProject.ID +
                    ")",
                    "PATCH",
                    oUpdate
                );

                oModel.setProperty(
                    "/editMode",
                    false
                );

                MessageToast.show(
                    "Project changes saved successfully!"
                );

                await this.loadProject(oProject.ID);

            } catch (oError) {

                console.error(oError);

                MessageBox.error(
                    "Unable to save changes: " +
                    oError.message
                );
            }
        },

        // =====================================
        // 8. OPEN CONSTRUCTION DOCUMENTS
        // =====================================

        onOpenDocuments: async function () {

            var oProject = this.getView()
                .getModel("details")
                .getProperty("/project");

            if (!oProject || !oProject.ID) {

                MessageBox.error(
                    "Select a project first."
                );

                return;
            }

            try {

                var oApp = sap.ui.getCore()
                    .byId("buildtrackApp");

                if (!oApp) {

                    throw new Error(
                        "BuildTrack navigation is unavailable."
                    );
                }

                // Create the separate Documents view
                var oDocumentsView = await XMLView.create({
                    viewName: "buildtrack.view.Documents"
                });

                var oDocumentsPage =
                    oDocumentsView.getContent()[0];

                // Add the page to BuildTrack
                oApp.addPage(oDocumentsPage);

                // Pass the selected Project ID
                await oDocumentsView
                    .getController()
                    .loadProject(oProject.ID);

                // Open the Documents screen
                oApp.to(oDocumentsPage);

            } catch (oError) {

                console.error(oError);

                MessageBox.error(
                    "Unable to open Construction Documents: " +
                    oError.message
                );
            }
        },

        // =====================================
        // 9. BACK NAVIGATION
        // =====================================

        onBack: function () {

            var oApp = sap.ui.getCore()
                .byId("buildtrackApp");

            if (oApp) {
                oApp.back();
            }
        }

    });
});