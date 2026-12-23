sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function (
    Controller,
    JSONModel,
    MessageBox,
    MessageToast
) {
    "use strict";

    return Controller.extend("buildtrack.controller.Documents", {

        onInit: function () {

            this.getView().setModel(
                new JSONModel({
                    projectId: "",
                    projectName: "",
                    location: "",
                    canEdit: false,
                    files: []
                }),
                "documents"
            );

            this._selectedFile = null;
        },

        getAuthHeaders: function () {

            var oSession = window.buildtrackSession;

            if (!oSession || !oSession.authorization) {
                throw new Error("Please sign in again.");
            }

            return {
                "Authorization": oSession.authorization,
                "Accept": "application/json"
            };
        },

        apiRequest: async function (sUrl, sMethod, oBody) {

            var oOptions = {
                method: sMethod,
                credentials: "same-origin",
                headers: this.getAuthHeaders()
            };

            if (oBody !== undefined) {
                oOptions.headers["Content-Type"] =
                    "application/json";

                oOptions.body = JSON.stringify(oBody);
            }

            var oResponse = await fetch(sUrl, oOptions);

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
        // LOAD SELECTED PROJECT
        // =====================================

        loadProject: async function (sProjectId) {

            try {

                var oProject = await this.apiRequest(
                    "/buildtrack/Projects(" + sProjectId + ")",
                    "GET"
                );

                var oSession = window.buildtrackSession;

                var oModel =
                    this.getView().getModel("documents");

                oModel.setProperty("/projectId", sProjectId);

                oModel.setProperty(
                    "/projectName",
                    oProject.projectName
                );

                oModel.setProperty(
                    "/location",
                    oProject.location
                );

                oModel.setProperty(
                    "/canEdit",
                    oSession.role === "Manager" &&
                    oProject.managerEmail === oSession.email
                );

                await this.loadDocuments();

            } catch (oError) {

                console.error(oError);

                MessageBox.error(
                    "Unable to load documents: " +
                    oError.message
                );
            }
        },

        // =====================================
        // LOAD DOCUMENT LIST
        // =====================================

        loadDocuments: async function () {

            try {

                var oModel =
                    this.getView().getModel("documents");

                var sProjectId =
                    oModel.getProperty("/projectId");

                var sFilter =
                    "$filter=project_ID eq " + sProjectId;

                var oData = await this.apiRequest(
                    "/buildtrack/ProjectDocuments?" +
                    encodeURI(sFilter) +
                    "&$select=ID,documentName,fileName,mimeType,uploadedAt",
                    "GET"
                );

                oModel.setProperty(
                    "/files",
                    oData.value || []
                );

            } catch (oError) {

                console.error(oError);

                MessageBox.error(
                    "Unable to retrieve documents: " +
                    oError.message
                );
            }
        },

        // =====================================
        // FILE SELECTION
        // =====================================

        onFileSelected: function (oEvent) {

            var aFiles =
                oEvent.getParameter("files");

            var oFile =
                aFiles && aFiles[0];

            if (!oFile) {
                return;
            }

            var aAllowedTypes = [
                "application/pdf",
                "image/jpeg",
                "image/png"
            ];

            if (!aAllowedTypes.includes(oFile.type)) {

                MessageBox.error(
                    "Only PDF, JPG and PNG files are allowed."
                );

                return;
            }

            if (oFile.size > 10 * 1024 * 1024) {

                MessageBox.error(
                    "Maximum file size is 10 MB."
                );

                return;
            }

            this._selectedFile = oFile;

            this.byId("selectedFileText").setText(
                oFile.name
            );

            this.byId("uploadButton").setEnabled(true);
        },

        // =====================================
        // UPLOAD DOCUMENT
        // =====================================

        onUpload: async function () {

            var oModel =
                this.getView().getModel("documents");

            if (!oModel.getProperty("/canEdit")) {
                MessageBox.error(
                    "Only the project Manager can upload documents."
                );
                return;
            }

            if (!this._selectedFile) {
                MessageBox.error("Select a file first.");
                return;
            }

            var oFile = this._selectedFile;

            var sProjectId =
                oModel.getProperty("/projectId");

            var oButton = this.byId("uploadButton");

            oButton.setEnabled(false);

            try {

                // Step 1: Create document metadata
                var oDocument = await this.apiRequest(
                    "/buildtrack/ProjectDocuments",
                    "POST",
                    {
                        project_ID: sProjectId,
                        documentName: oFile.name,
                        documentType: "Construction Plan",
                        fileName: oFile.name,
                        mimeType: oFile.type,
                        uploadedAt:
                            new Date().toISOString()
                    }
                );

                // Step 2: Upload binary content
                var oResponse = await fetch(
                    "/buildtrack/ProjectDocuments(" +
                    oDocument.ID +
                    ")/content",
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
                        "File upload failed (" +
                        oResponse.status + ")"
                    );
                }

                MessageToast.show(
                    "Document uploaded successfully!"
                );

                this._selectedFile = null;

                this.byId("documentUploader").clear();

                this.byId("selectedFileText").setText(
                    "No file selected"
                );

                await this.loadDocuments();

            } catch (oError) {

                console.error(oError);

                MessageBox.error(
                    "Upload failed: " + oError.message
                );

            } finally {

                oButton.setEnabled(
                    Boolean(this._selectedFile)
                );
            }
        },

        // =====================================
        // VIEW DOCUMENT
        // =====================================

        onViewDocument: function (oEvent) {

            var oDocument = oEvent.getSource()
                .getBindingContext("documents")
                .getObject();

            var sUrl =
                "/buildtrack/ProjectDocuments(" +
                oDocument.ID +
                ")/content";

            window.open(
                sUrl,
                "_blank",
                "noopener,noreferrer"
            );
        },

        // =====================================
        // DOWNLOAD DOCUMENT
        // =====================================

        onDownloadDocument: async function (oEvent) {

            try {

                var oDocument = oEvent.getSource()
                    .getBindingContext("documents")
                    .getObject();

                var oResponse = await fetch(
                    "/buildtrack/ProjectDocuments(" +
                    oDocument.ID +
                    ")/content",
                    {
                        headers: this.getAuthHeaders(),
                        credentials: "same-origin"
                    }
                );

                if (!oResponse.ok) {
                    throw new Error(
                        "Download failed: " +
                        oResponse.status
                    );
                }

                var oBlob = await oResponse.blob();

                var sUrl =
                    URL.createObjectURL(oBlob);

                var oLink =
                    document.createElement("a");

                oLink.href = sUrl;
                oLink.download =
                    oDocument.fileName || "document";

                document.body.appendChild(oLink);

                oLink.click();

                oLink.remove();

                URL.revokeObjectURL(sUrl);

            } catch (oError) {

                MessageBox.error(oError.message);
            }
        },

        // =====================================
        // DELETE DOCUMENT
        // =====================================

        onDeleteDocument: function (oEvent) {

            var oDocument = oEvent.getSource()
                .getBindingContext("documents")
                .getObject();

            MessageBox.confirm(
                "Delete " + oDocument.fileName + "?",
                {
                    onClose: async (sAction) => {

                        if (sAction !== MessageBox.Action.OK) {
                            return;
                        }

                        try {

                            var oResponse = await fetch(
                                "/buildtrack/ProjectDocuments(" +
                                oDocument.ID +
                                ")",
                                {
                                    method: "DELETE",
                                    headers: this.getAuthHeaders(),
                                    credentials: "same-origin"
                                }
                            );

                            if (!oResponse.ok) {
                                throw new Error(
                                    "Delete failed: " +
                                    oResponse.status
                                );
                            }

                            MessageToast.show(
                                "Document deleted."
                            );

                            await this.loadDocuments();

                        } catch (oError) {

                            MessageBox.error(
                                oError.message
                            );
                        }
                    }
                }
            );
        },

        // =====================================
        // BACK NAVIGATION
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