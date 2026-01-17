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

            // Parse path for routing
            // Event management routes:
            // /manage - events list
            // /manage/event/new - create event
            // /manage/event/{slug} - event dashboard
            // /manage/event/{slug}/edit - edit event
            // /manage/event/{slug}/bookings - event bookings
            // /manage/event/{slug}/booking/{bookingId} - booking detail
            // Host management routes:
            // /manage/dashboard - host dashboard
            // /manage/profile - host profile
            // /manage/availability - availability settings
            // /manage/bookings - all bookings
            // /manage/booking/{bookingId} - booking detail

            var editMatch = sPath.match(/^\/manage\/event\/([^\/]+)\/edit$/);
            var eventMatch = sPath.match(/^\/manage\/event\/([^\/]+)$/);
            var eventBookingsMatch = sPath.match(/^\/manage\/event\/([^\/]+)\/bookings$/);
            var eventBookingDetailMatch = sPath.match(/^\/manage\/event\/([^\/]+)\/booking\/([^\/]+)$/);
            var hostBookingDetailMatch = sPath.match(/^\/manage\/booking\/([^\/]+)$/);

            if (sPath === "/manage/event/new") {
                oRouter.navTo("newEvent", {}, true);
            } else if (eventBookingDetailMatch) {
                oRouter.navTo("eventBookingDetail", { 
                    slug: eventBookingDetailMatch[1], 
                    bookingId: eventBookingDetailMatch[2] 
                }, true);
            } else if (eventBookingsMatch) {
                oRouter.navTo("eventBookings", { slug: eventBookingsMatch[1] }, true);
            } else if (editMatch) {
                oRouter.navTo("editEvent", { slug: editMatch[1] }, true);
            } else if (eventMatch && eventMatch[1] !== "new") {
                oRouter.navTo("eventDashboard", { slug: eventMatch[1] }, true);
            } else if (sPath === "/manage/dashboard") {
                oRouter.navTo("dashboard", {}, true);
            } else if (sPath === "/manage/profile") {
                oRouter.navTo("profile", {}, true);
            } else if (sPath === "/manage/availability") {
                oRouter.navTo("availability", {}, true);
            } else if (sPath === "/manage/bookings") {
                oRouter.navTo("bookings", {}, true);
            } else if (hostBookingDetailMatch) {
                oRouter.navTo("bookingDetail", { bookingId: hostBookingDetailMatch[1] }, true);
            } else if (sPath === "/manage" || sPath === "/manage/") {
                oRouter.navTo("events", {}, true);
            }
        }
    });
});
