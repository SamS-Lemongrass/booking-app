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
            // /book/{eventSlug} - event booking page
            // /book/{eventSlug}/confirm/{bookingId} - confirmation page
            // /book/host - host booking page (booth mode)

            var confirmMatch = sPath.match(/^\/book\/([^\/]+)\/confirm\/([^\/]+)$/);
            var eventMatch = sPath.match(/^\/book\/([^\/]+)$/);

            if (confirmMatch) {
                oRouter.navTo("confirmation", { bookingId: confirmMatch[2] }, true);
            } else if (sPath === "/book/host" || sPath === "/book/host/") {
                oRouter.navTo("host", {}, true);
            } else if (eventMatch && eventMatch[1] !== "host") {
                oRouter.navTo("event", {}, true);
            }
        }
    });
});
