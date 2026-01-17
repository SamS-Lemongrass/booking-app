sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel"
], function (Controller, JSONModel) {
    "use strict";

    return Controller.extend("lemongrass.booking.manage.controller.Dashboard", {
        
        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("dashboard").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this._hostId = this.getOwnerComponent().getHostId();
            this._loadDashboardData();
        },

        _loadDashboardData: function () {
            var oModel = this.getView().getModel();
            var sHostId = this._hostId;
            oModel.setProperty("/loading", true);
            oModel.setProperty("/error", null);

            var that = this;

            Promise.all([
                fetch("/api/host/getProfile(hostId='" + encodeURIComponent(sHostId) + "')").then(r => {
                    if (!r.ok) throw new Error("Failed to load profile");
                    return r.json();
                }),
                fetch("/api/host/getBookingStats(hostId='" + encodeURIComponent(sHostId) + "')").then(r => {
                    if (!r.ok) throw new Error("Failed to load stats");
                    return r.json();
                }),
                fetch("/api/host/getBookings(hostId='" + encodeURIComponent(sHostId) + "',fromDate=null,toDate=null,status=null)").then(r => {
                    if (!r.ok) throw new Error("Failed to load bookings");
                    return r.json();
                })
            ])
            .then(function (results) {
                var profile = results[0];
                var stats = results[1];
                var bookingsData = results[2];

                if (profile.error) {
                    throw new Error(profile.error.message || "Host not found");
                }

                oModel.setProperty("/profile", profile);
                oModel.setProperty("/stats", stats);
                
                // OData returns array in 'value' property
                var bookings = bookingsData.value || bookingsData || [];
                
                var today = new Date().toISOString().split('T')[0];
                var upcomingBookings = bookings
                    .filter(function (b) {
                        return b.status === 'CONFIRMED' && b.date >= today;
                    })
                    .slice(0, 5);
                oModel.setProperty("/upcomingBookings", upcomingBookings);
                
                oModel.setProperty("/error", null);  // Clear any previous error
                oModel.setProperty("/loading", false);
            })
            .catch(function (error) {
                oModel.setProperty("/error", "Unable to load data. Please try again.");
                oModel.setProperty("/loading", false);
            });
        },

        onProfilePress: function () {
            window.location.href = "/manage/profile";
        },

        onAvailabilityPress: function () {
            window.location.href = "/manage/availability";
        },

        onBookingsPress: function () {
            window.location.href = "/manage/bookings";
        }
    });
});
