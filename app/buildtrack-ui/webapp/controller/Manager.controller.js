sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/mvc/XMLView",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/model/json/JSONModel",
    "sap/m/ColumnListItem",
    "sap/m/Text"
], function (
    Controller,
    XMLView,
    MessageToast,
    MessageBox,
    JSONModel,
    ColumnListItem,
    Text
) {
    "use strict";

    var MAX_FILE_SIZE = 10 * 1024 * 1024;

    var ALLOWED_TYPES = [
        "application/pdf",
        "image/jpeg",
        "image/png"
    ];

    return Controller.extend("buildtrack.controller.Manager", {

        // =====================================
        // 1. INITIALIZATION
        // =====================================

        onInit: function () {

            this.getView().setModel(
                new JSONModel({
                    projects: []
                }),
                "projects"
            );

            this._selectedProjectPlan = null;
            this._savingProject = false;
        },

        // =====================================
        // 2. PANEL NAVIGATION
        // =====================================

        showPanel: function (sPanelId) {

            var aPanels = [
                "createPanel",
                "projectsPanel",
                "budgetPanel",
                "approvalsPanel",
                "progressPanel",
                "aiPanel"
            ];

            aPanels.forEach(function (sId) {

                var oPanel = this.byId(sId);

                if (oPanel) {
                    oPanel.setVisible(sId === sPanelId);
                }

            }, this);
        },

        onCreateProject: function () {
            this.showPanel("createPanel");
        },

        // =====================================
        // 3. ALL PROJECTS NAVIGATION
        // =====================================

        onAllProjects: async function () {

            try {

                var oApp = sap.ui.getCore()
                    .byId("buildtrackApp");

                if (!oApp) {
                    throw new Error(
                        "BuildTrack navigation is unavailable."
                    );
                }

                var oView = await XMLView.create({
                    viewName: "buildtrack.view.AllProjects"
                });

                var oPage = oView.getContent()[0];

                oApp.addPage(oPage);
                oApp.to(oPage);

            } catch (oError) {

                console.error(oError);

                MessageBox.error(
                    "Unable to open All Projects: " +
                    oError.message
                );
            }
        },

        onBudget: function () {
            this.showPanel("budgetPanel");
        },

        onApprovals: function () {
            this.showPanel("approvalsPanel");
        },

        onProgress: function () {
            this.showPanel("progressPanel");
        },

        onAI: function () {
            this.showPanel("aiPanel");
        },

        // =====================================
        // 4. LOCAL AUTHENTICATION
        // =====================================

        getAuthHeaders: function () {

            var oSession = window.buildtrackSession;

            if (
                !oSession ||
                oSession.role !== "Manager" ||
                !oSession.authorization
            ) {
                throw new Error(
                    "Manager login required. Please sign in again."
                );
            }

            return {
                "Authorization": oSession.authorization,
                "Accept": "application/json",
                "Content-Type": "application/json"
            };
        },

        // =====================================
        // 5. ODATA REQUEST HELPER
        // =====================================

        apiRequest: async function (
            sUrl,
            sMethod,
            oBody
        ) {

            var oOptions = {
                method: sMethod,
                credentials: "same-origin",
                headers: this.getAuthHeaders()
            };

            if (oBody !== undefined) {
                oOptions.body = JSON.stringify(oBody);
            }

            var oResponse = await fetch(
                sUrl,
                oOptions
            );

            if (!oResponse.ok) {

                throw new Error(
                    "Request failed (" +
                    oResponse.status +
                    "): " +
                    await oResponse.text()
                );
            }

            if (oResponse.status === 204) {
                return null;
            }

            return oResponse.json();
        },

        // =====================================
        // 6. VALIDATE SELECTED FILE
        // =====================================

        validateProjectPlan: function (oFile) {

            if (!oFile) {
                return "Select a construction plan first.";
            }

            if (!ALLOWED_TYPES.includes(oFile.type)) {
                return "Only PDF, JPG and PNG files are allowed.";
            }

            if (oFile.size <= 0) {
                return "The selected file is empty.";
            }

            if (oFile.size > MAX_FILE_SIZE) {
                return "The maximum file size is 10 MB.";
            }

            return null;
        },

        // =====================================
        // 7. SELECT CONSTRUCTION PLAN
        // =====================================

        onProjectPlanSelected: function (oEvent) {

            this._selectedProjectPlan = null;

            var oUploader = this.byId(
                "projectPlanUploader"
            );

            var aFiles = oEvent.getParameter("files");

            var oFile = aFiles && aFiles[0];

            if (!oFile) {

                var oInput = oUploader.getFocusDomRef();

                if (oInput && oInput.files) {
                    oFile = oInput.files[0];
                }
            }

            if (!oFile) {

                this.byId("projectPlanFileName")
                    .setText("No document selected");

                return;
            }

            var sError = this.validateProjectPlan(oFile);

            if (sError) {

                MessageBox.error(sError);

                oUploader.clear();

                this.byId("projectPlanFileName")
                    .setText("No document selected");

                return;
            }

            this._selectedProjectPlan = oFile;

            this.byId("projectPlanFileName")
                .setText(
                    "Selected: " + oFile.name
                );

            MessageToast.show(
                "Construction plan selected."
            );
        },

        // =====================================
        // 8. UPLOAD FILE TO SQLITE THROUGH CAP
        // =====================================

        uploadProjectPlan: async function (
            sProjectId,
            oFile
        ) {

            var sError = this.validateProjectPlan(oFile);

            if (sError) {
                throw new Error(sError);
            }

            // First create the document metadata.

            var oDocument = await this.apiRequest(
                "/buildtrack/ProjectDocuments",
                "POST",
                {
                    project_ID: sProjectId,
                    documentName: oFile.name,
                    documentType: "Construction Plan",
                    fileName: oFile.name,
                    mimeType: oFile.type
                }
            );

            if (!oDocument || !oDocument.ID) {
                throw new Error(
                    "Document record was not created."
                );
            }

            // Then upload the actual binary content.

            var sUploadUrl =
                "/buildtrack/ProjectDocuments(" +
                oDocument.ID +
                ")/content";

            var oResponse = await fetch(
                sUploadUrl,
                {
                    method: "PUT",
                    credentials: "same-origin",
                    headers: {
                        "Authorization":
                            this.getAuthHeaders().Authorization,
                        "Content-Type": oFile.type
                    },
                    body: oFile
                }
            );

            if (!oResponse.ok) {

                throw new Error(
                    "PDF/image upload failed (" +
                    oResponse.status +
                    "): " +
                    await oResponse.text()
                );
            }

            return oDocument;
        },

        // =====================================
        // 9. CREATE PROJECT
        // =====================================

        onSaveProject: async function () {

            if (this._savingProject) {
                return;
            }

            var oView = this.getView();

            var sName = this.byId("projectName")
                .getValue().trim();

            var sDescription = this.byId(
                "projectDescription"
            ).getValue().trim();

            var sLocation = this.byId(
                "projectLocation"
            ).getValue().trim();

            var sBuildingType = this.byId(
                "buildingType"
            ).getSelectedKey();

            var sArea = this.byId(
                "projectArea"
            ).getValue();

            var sFloors = this.byId(
                "buildingFloors"
            ).getSelectedKey();

            var sQuality = this.byId(
                "constructionQuality"
            ).getSelectedKey();

            var sBudget = this.byId(
                "projectBudget"
            ).getValue();

            var sStartDate = this.byId(
                "startDate"
            ).getValue();

            var sEndDate = this.byId(
                "endDate"
            ).getValue();

            var sEmails = this.byId(
                "staffEmails"
            ).getValue().trim();

            // =====================================
            // 10. PROJECT VALIDATION
            // =====================================

            if (!sName || !sLocation) {

                MessageBox.error(
                    "Enter project name and location."
                );

                return;
            }

            if (
                !Number.isFinite(Number(sArea)) ||
                Number(sArea) <= 0
            ) {

                MessageBox.error(
                    "Enter a valid building area."
                );

                return;
            }

            if (
                !Number.isFinite(Number(sBudget)) ||
                Number(sBudget) <= 0
            ) {

                MessageBox.error(
                    "Enter a valid estimated budget."
                );

                return;
            }

            if (!sEmails) {

                MessageBox.error(
                    "Enter at least one Staff email."
                );

                return;
            }

            if (
                sStartDate &&
                sEndDate &&
                sEndDate < sStartDate
            ) {

                MessageBox.error(
                    "Completion date cannot be before start date."
                );

                return;
            }

            // =====================================
            // 11. STAFF EMAIL VALIDATION
            // =====================================

            var aEmails = sEmails
                .split(",")
                .map(function (sEmail) {
                    return sEmail.trim().toLowerCase();
                });

            var bValid = aEmails.every(function (sEmail) {

                return /^[^\s@]+@[^\s@]+\.[^\s@]+$/
                    .test(sEmail);
            });

            if (!bValid) {

                MessageBox.error(
                    "Enter valid Staff emails separated by commas."
                );

                return;
            }

            aEmails = [...new Set(aEmails)];

            // =====================================
            // 12. FLOOR CONVERSION
            // =====================================

            var iFloors = sFloors === "G"
                ? 1
                : Number(sFloors.split("+")[1]) + 1;

            if (
                !Number.isInteger(iFloors) ||
                iFloors < 1
            ) {

                MessageBox.error(
                    "Select a valid number of floors."
                );

                return;
            }

            // =====================================
            // 13. FILE VALIDATION
            // =====================================

            var oSelectedFile = this._selectedProjectPlan;

            // PDF is optional for now.
            // If selected, it must be valid.

            if (oSelectedFile) {

                var sFileError = this.validateProjectPlan(
                    oSelectedFile
                );

                if (sFileError) {

                    MessageBox.error(sFileError);

                    return;
                }
            }

            // =====================================
            // 14. PROJECT DATA
            // =====================================

            var oProject = {

                projectName: sName,

                projectDescription: sDescription,

                location: sLocation,

                buildingType: sBuildingType,

                areaSqFt: Number(sArea),

                numberOfFloors: iFloors,

                constructionQuality: sQuality,

                estimatedBudget: Number(sBudget),

                startDate: sStartDate || null,

                expectedEndDate: sEndDate || null,

                status: "Planned"
            };

            // =====================================
            // 15. SAVE PROJECT
            // =====================================

            var oSaveButton = oView
                .findAggregatedObjects(
                    true,
                    function (oControl) {

                        return (
                            oControl.isA("sap.m.Button") &&
                            oControl.getText() ===
                                "Create Project" &&
                            oControl.getType() ===
                                "Emphasized"
                        );
                    }
                )[0];

            this._savingProject = true;

            if (oSaveButton) {
                oSaveButton.setEnabled(false);
            }

            var oSavedProject = null;

            try {

                oSavedProject = await this.apiRequest(
                    "/buildtrack/Projects",
                    "POST",
                    oProject
                );

                if (
                    !oSavedProject ||
                    !oSavedProject.ID
                ) {

                    throw new Error(
                        "Project creation did not return an ID."
                    );
                }

                // =====================================
                // 16. SAVE STAFF ASSIGNMENTS
                // =====================================

                var aFailedEmails = [];

                for (var sEmail of aEmails) {

                    try {

                        await this.apiRequest(
                            "/buildtrack/ProjectAssignments",
                            "POST",
                            {
                                project_ID: oSavedProject.ID,
                                staffEmail: sEmail,
                                status: "Active"
                            }
                        );

                    } catch (oAssignmentError) {

                        console.error(
                            "Staff assignment failed:",
                            sEmail,
                            oAssignmentError
                        );

                        aFailedEmails.push(sEmail);
                    }
                }

                // =====================================
                // 17. UPLOAD CONSTRUCTION PLAN
                // =====================================

                var sUploadError = null;

                if (oSelectedFile) {

                    try {

                        await this.uploadProjectPlan(
                            oSavedProject.ID,
                            oSelectedFile
                        );

                    } catch (oUploadError) {

                        console.error(
                            "Construction plan upload failed:",
                            oUploadError
                        );

                        sUploadError = oUploadError.message;
                    }
                }

                // =====================================
                // 18. HANDLE PARTIAL FAILURES
                // =====================================

                if (
                    aFailedEmails.length > 0 ||
                    sUploadError
                ) {

                    var aWarnings = [
                        "Project created successfully.",
                        "Project ID: " + oSavedProject.ID
                    ];

                    if (aFailedEmails.length > 0) {

                        aWarnings.push(
                            "Staff assignments failed for: " +
                            aFailedEmails.join(", ")
                        );
                    }

                    if (sUploadError) {

                        aWarnings.push(
                            "Construction plan upload failed: " +
                            sUploadError
                        );
                    }

                    aWarnings.push(
                        "Open the saved project to review " +
                        "the incomplete information. " +
                        "Do not create the project again."
                    );

                    MessageBox.warning(
                        aWarnings.join("\n\n")
                    );

                    return;
                }

                // =====================================
                // 19. SUCCESS
                // =====================================

                MessageToast.show(
                    oSelectedFile
                        ? "Project, Staff and construction plan saved!"
                        : "Project and Staff saved successfully!"
                );

                this.clearProjectForm();

                await this.onAllProjects();

            } catch (oError) {

                console.error(oError);

                MessageBox.error(
                    oSavedProject
                        ? "Project was created, but a later operation failed. " +
                          "Project ID: " + oSavedProject.ID +
                          ". Error: " + oError.message
                        : "Unable to create project: " +
                          oError.message
                );

            } finally {

                this._savingProject = false;

                if (oSaveButton) {
                    oSaveButton.setEnabled(true);
                }
            }
        },

        // =====================================
        // 20. CLEAR PROJECT FORM
        // =====================================

        clearProjectForm: function () {

            var aFields = [
                "projectName",
                "projectDescription",
                "projectLocation",
                "projectArea",
                "projectBudget",
                "projectMaterials",
                "startDate",
                "endDate",
                "staffEmails"
            ];

            aFields.forEach(function (sId) {

                var oControl = this.byId(sId);

                if (
                    oControl &&
                    oControl.setValue
                ) {
                    oControl.setValue("");
                }

            }, this);

            this.byId("buildingFloors")
                .setSelectedKey("G");

            this.byId("constructionQuality")
                .setSelectedKey("Standard");

            this.byId("buildingType")
                .setSelectedKey("Residential");

            this._selectedProjectPlan = null;

            var oUploader = this.byId(
                "projectPlanUploader"
            );

            if (oUploader) {
                oUploader.clear();
            }

            var oFileName = this.byId(
                "projectPlanFileName"
            );

            if (oFileName) {
                oFileName.setText(
                    "No document selected"
                );
            }
        },

        // =====================================
        // 21. LEGACY PROJECT LIST
        // =====================================

        loadProjects: async function () {

            try {

                var oData = await this.apiRequest(
                    "/buildtrack/Projects",
                    "GET"
                );

                var oModel = this.getView()
                    .getModel("projects");

                oModel.setProperty(
                    "/projects",
                    oData.value || []
                );

                var oTable = this.byId(
                    "projectsTable"
                );

                if (!oTable.getBinding("items")) {

                    oTable.bindItems({

                        path: "projects>/projects",

                        template: new ColumnListItem({

                            cells: [

                                new Text({
                                    text: "{projects>projectName}"
                                }),

                                new Text({
                                    text: "{projects>location}"
                                }),

                                new Text({
                                    text: "{projects>estimatedBudget}"
                                }),

                                new Text({
                                    text: "{projects>status}"
                                })

                            ]
                        })
                    });
                }

            } catch (oError) {

                console.error(oError);

                MessageBox.error(
                    "Failed to load projects: " +
                    oError.message
                );
            }
        }

    });
});