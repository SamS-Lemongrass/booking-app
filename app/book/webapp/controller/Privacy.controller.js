sap.ui.define([
    "sap/ui/core/mvc/Controller"
], function (Controller) {
    "use strict";

    return Controller.extend("lemongrass.booking.book.controller.Privacy", {
        
        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("privacy").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this._loadPrivacyPolicy();
        },

        _loadPrivacyPolicy: function () {
            var oModel = this.getView().getModel();
            var that = this;

            // Load privacy policy info from API
            fetch("/api/gdpr/getPrivacyPolicy()")
                .then(function (response) {
                    if (!response.ok) {
                        throw new Error("Failed to load privacy policy");
                    }
                    return response.json();
                })
                .then(function (data) {
                    oModel.setProperty("/policy", {
                        version: data.version || "1.0.0",
                        effectiveDate: that._formatDate(data.effectiveDate) || "January 2026",
                        lastUpdated: that._formatDate(data.lastUpdated) || "January 2026",
                        contactEmail: data.contactEmail || "privacy@lemongrass.com",
                        dataRetentionDays: data.dataRetentionDays || 365
                    });
                })
                .catch(function (error) {
                    console.warn("Could not load privacy policy from API:", error);
                    // Use defaults
                    oModel.setProperty("/policy", {
                        version: "1.0.0",
                        effectiveDate: "January 19, 2026",
                        lastUpdated: "January 19, 2026",
                        contactEmail: "privacy@lemongrass.com",
                        dataRetentionDays: 365
                    });
                });
        },

        _formatDate: function (dateStr) {
            if (!dateStr) return null;
            try {
                var date = new Date(dateStr);
                return date.toLocaleDateString('en-GB', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                });
            } catch (e) {
                return dateStr;
            }
        },

        onNavBack: function () {
            // If we have history, go back; otherwise go to root
            if (window.history.length > 1) {
                window.history.back();
            } else {
                window.location.href = "/";
            }
        },

        onManageData: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("dataRights");
        }
    });
});
