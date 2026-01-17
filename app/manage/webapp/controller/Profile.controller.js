sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function (Controller, MessageBox, MessageToast) {
    "use strict";

    return Controller.extend("lemongrass.booking.manage.controller.Profile", {
        
        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("profile").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this._hostId = this.getOwnerComponent().getHostId();
            this._loadProfile();
        },

        _loadProfile: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            var that = this;
            
            fetch("/api/host/getProfile(hostId='" + encodeURIComponent(this._hostId) + "')")
                .then(function (response) {
                    return response.json();
                })
                .then(function (data) {
                    oModel.setProperty("/profile", data);
                    oModel.setProperty("/loading", false);
                })
                .catch(function (error) {
                    MessageBox.error("Failed to load profile");
                    oModel.setProperty("/loading", false);
                });
        },

        onNavBack: function () {
            window.location.href = "/manage";
        },

        onSave: function () {
            var oModel = this.getView().getModel();
            var oProfile = oModel.getProperty("/profile");

            if (!oProfile.displayName || !oProfile.displayName.trim()) {
                MessageBox.error("Display name is required");
                return;
            }

            oModel.setProperty("/saving", true);

            var oPayload = {
                hostId: this._hostId,
                profile: {
                    displayName: oProfile.displayName,
                    title: oProfile.title,
                    email: oProfile.email,
                    location: oProfile.location,
                    meetingUrl: oProfile.meetingUrl,
                    description: oProfile.description
                }
            };

            var that = this;
            
            fetch("/api/host/updateProfile", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                return response.json();
            })
            .then(function (data) {
                oModel.setProperty("/profile", data);
                oModel.setProperty("/saving", false);
                MessageToast.show("Profile saved successfully");
            })
            .catch(function (error) {
                oModel.setProperty("/saving", false);
                MessageBox.error("Failed to save profile");
            });
        },

        onCopyLink: function () {
            var sLink = window.location.origin + "/book";
            
            navigator.clipboard.writeText(sLink).then(function () {
                MessageToast.show("Link copied to clipboard");
            }).catch(function () {
                MessageToast.show("Failed to copy link");
            });
        }
    });
});
