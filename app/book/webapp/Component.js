sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/model/json/JSONModel"
], function (UIComponent, JSONModel) {
    "use strict";

    return UIComponent.extend("lemongrass.booking.book.Component", {
        metadata: {
            manifest: "json"
        },

        init: function () {
            UIComponent.prototype.init.apply(this, arguments);

            // Set up global model for app state
            var oModel = new JSONModel({
                event: null,
                slots: [],
                selectedSlot: null,
                attendee: {
                    name: "",
                    email: "",
                    company: "",
                    jobTitle: "",
                    phone: "",
                    areasOfInterest: []
                },
                loading: false,
                error: null
            });
            this.setModel(oModel);

            // Initialize router
            this.getRouter().initialize();

            // Handle simple path routing
            this._handlePathRouting();
        },

        _handlePathRouting: function () {
            var sPath = window.location.pathname;
            var oRouter = this.getRouter();

            // Routes:
            // /book/privacy - privacy policy page (standalone)
            // /book/data-rights - data rights page (standalone)
            // /book/{eventSlug} - event booking page
            // /book/{eventSlug}/confirm/{bookingId} - confirmation page
            // /book/{eventSlug}/privacy - privacy page (event context)
            // /book/{eventSlug}/data-rights - data rights page (event context)
            // /book/host - host booking page (booth mode)

            var confirmMatch = sPath.match(/^\/book\/([^\/]+)\/confirm\/([^\/]+)$/);
            var eventPrivacyMatch = sPath.match(/^\/book\/([^\/]+)\/privacy\/?$/);
            var eventDataRightsMatch = sPath.match(/^\/book\/([^\/]+)\/data-rights\/?$/);
            var eventMatch = sPath.match(/^\/book\/([^\/]+)$/);

            if (sPath === "/book/privacy" || sPath === "/book/privacy/") {
                // Standalone privacy page
                oRouter.navTo("privacy", {}, true);
            } else if (sPath === "/book/data-rights" || sPath === "/book/data-rights/") {
                // Standalone data rights page
                oRouter.navTo("dataRights", {}, true);
            } else if (eventPrivacyMatch) {
                // Event-specific privacy page
                oRouter.navTo("privacy", {}, true);
            } else if (eventDataRightsMatch) {
                // Event-specific data rights page
                oRouter.navTo("dataRights", {}, true);
            } else if (confirmMatch) {
                oRouter.navTo("confirmation", { bookingId: confirmMatch[2] }, true);
            } else if (sPath === "/book/host" || sPath === "/book/host/") {
                oRouter.navTo("host", {}, true);
            } else if (eventMatch && eventMatch[1] !== "host") {
                oRouter.navTo("event", {}, true);
            }
        }
    });
});
