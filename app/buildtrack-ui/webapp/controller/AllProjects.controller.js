sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/mvc/XMLView",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox"
], function (
    Controller,
    XMLView,
    JSONModel,
    MessageBox
) {
    "use strict";

    return Controller.extend("buildtrack.controller.AllProjects", {

        // =====================================
        // 1. INITIALIZE PROJECT LIST
        // =====================================

        onInit: function () {

            var oModel = new JSONModel({
                projects: [],
                selectedProject: null
            });

            this.getView().setModel(oModel, "projects");

            this.loadProjects();
        },

        // =====================================
        // 2. AUTHENTICATION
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
                "Accept": "application/json"
            };
        },

        // =====================================
        // 3. LOAD PROJECTS FROM SQLITE
        // =====================================

        loadProjects: async function () {

            try {

                var oResponse = await fetch(
                    "/buildtrack/Projects",
                    {
                        method: "GET",
                        headers: this.getAuthHeaders(),
                        credentials: "same-origin"
                    }
                );

                if (!oResponse.ok) {
                    throw new Error(
                        "Unable to load projects (" +
                        oResponse.status + ")"
                    );
                }

                var oData = await oResponse.json();

                this.getView()
                    .getModel("projects")
                    .setProperty(
                        "/projects",
                        oData.value || []
                    );

            } catch (oError) {

                console.error(oError);

                MessageBox.error(
                    "Failed to load projects: " +
                    oError.message
                );
            }
        },

        // =====================================
        // 4. OPEN SELECTED PROJECT DETAILS
        // =====================================

        onProjectSelect: async function (oEvent) {

            var oItem = oEvent.getParameter("listItem");

            if (!oItem) {
                return;
            }

            var oContext = oItem.getBindingContext("projects");

            if (!oContext) {
                return;
            }

            var oProject = oContext.getObject();

            if (!oProject || !oProject.ID) {
                MessageBox.error(
                    "Unable to identify the selected project."
                );
                return;
            }

            this.getView()
                .getModel("projects")
                .setProperty(
                    "/selectedProject",
                    oProject
                );

            try {

                // Find the main BuildTrack application
                var oApp = sap.ui.getCore()
                    .byId("buildtrackApp");

                if (!oApp) {
                    throw new Error(
                        "BuildTrack navigation is unavailable."
                    );
                }

                // Create the separate Project Details view
                var oDetailsView = await XMLView.create({
                    viewName: "buildtrack.view.ProjectDetails"
                });

                var oDetailsPage =
                    oDetailsView.getContent()[0];

                // Add the Project Details page
                oApp.addPage(oDetailsPage);

                // Load the selected project from CAP
                await oDetailsView
                    .getController()
                    .loadProject(oProject.ID);

                // Navigate to Project Details
                oApp.to(oDetailsPage);

            } catch (oError) {

                console.error(oError);

                MessageBox.error(
                    "Unable to open Project Details: " +
                    oError.message
                );
            }
        },

        // =====================================
        // 5. BACK NAVIGATION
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