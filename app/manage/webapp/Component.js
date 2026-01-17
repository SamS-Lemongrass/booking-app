sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/model/json/JSONModel"
], function (UIComponent, JSONModel) {
    "use strict";

    return UIComponent.extend("lemongrass.booking.manage.Component", {
        metadata: {
            manifest: "json"
        },

        init: function () {
            UIComponent.prototype.init.apply(this, arguments);

            var oModel = new JSONModel({
                events: [],
                event: null,
                bookings: [],
                booking: null,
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

            // Parse path for event-based routing
            // /manage - events list
            // /manage/event/new - create event
            // /manage/event/{slug} - event dashboard
            // /manage/event/{slug}/edit - edit event
            // /manage/event/{slug}/bookings - event bookings
            // /manage/event/{slug}/booking/{bookingId} - booking detail

            var editMatch = sPath.match(/^\/manage\/event\/([^\/]+)\/edit$/);
            var eventMatch = sPath.match(/^\/manage\/event\/([^\/]+)$/);
            var bookingsMatch = sPath.match(/^\/manage\/event\/([^\/]+)\/bookings$/);
            var bookingDetailMatch = sPath.match(/^\/manage\/event\/([^\/]+)\/booking\/([^\/]+)$/);

            if (sPath === "/manage/event/new") {
                oRouter.navTo("newEvent", {}, true);
            } else if (bookingDetailMatch) {
                oRouter.navTo("eventBookingDetail", { 
                    slug: bookingDetailMatch[1], 
                    bookingId: bookingDetailMatch[2] 
                }, true);
            } else if (bookingsMatch) {
                oRouter.navTo("eventBookings", { slug: bookingsMatch[1] }, true);
            } else if (editMatch) {
                oRouter.navTo("editEvent", { slug: editMatch[1] }, true);
            } else if (eventMatch && eventMatch[1] !== "new") {
                oRouter.navTo("eventDashboard", { slug: eventMatch[1] }, true);
            } else if (sPath === "/manage" || sPath === "/manage/") {
                oRouter.navTo("events", {}, true);
            }
        }
    });
});
