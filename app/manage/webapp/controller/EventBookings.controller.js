sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox"
], function (Controller, MessageBox) {
    "use strict";

    return Controller.extend("lemongrass.booking.manage.controller.EventBookings", {
        
        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("eventBookings").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            this._slug = oEvent.getParameter("arguments").slug;
            
            var oModel = this.getView().getModel();
            oModel.setProperty("/filter", {
                fromDate: null,
                toDate: null,
                status: ""
            });
            
            this._loadEvent();
            this._loadBookings();
        },

        _loadEvent: function () {
            var oModel = this.getView().getModel();
            var that = this;
            
            fetch("/api/events/getEvent(slug='" + encodeURIComponent(this._slug) + "')")
                .then(function (response) {
                    if (!response.ok) throw new Error("Event not found");
                    return response.json();
                })
                .then(function (data) {
                    oModel.setProperty("/event", data);
                })
                .catch(function (error) {
                    console.error("Failed to load event:", error);
                });
        },

        _loadBookings: function () {
            var oModel = this.getView().getModel();
            var oFilter = oModel.getProperty("/filter") || {};
            oModel.setProperty("/loading", true);

            var sFromDate = oFilter.fromDate ? "'" + oFilter.fromDate + "'" : "null";
            var sToDate = oFilter.toDate ? "'" + oFilter.toDate + "'" : "null";
            var sStatus = oFilter.status ? "'" + oFilter.status + "'" : "null";
            
            var sUrl = "/api/events/getEventBookings(slug='" + encodeURIComponent(this._slug) + 
                       "',fromDate=" + sFromDate + ",toDate=" + sToDate + ",status=" + sStatus + ")";

            var that = this;
            
            fetch(sUrl)
                .then(function (response) {
                    if (!response.ok) throw new Error("Failed to load bookings");
                    return response.json();
                })
                .then(function (data) {
                    var aBookings = data.value || data || [];
                    oModel.setProperty("/bookings", aBookings);
                    oModel.setProperty("/loading", false);
                })
                .catch(function (error) {
                    oModel.setProperty("/bookings", []);
                    oModel.setProperty("/loading", false);
                    MessageBox.error("Failed to load bookings");
                });
        },

        onNavBack: function () {
            // Go back to event dashboard
            window.location.href = "/manage/event/" + this._slug;
        },

        onRefresh: function () {
            this._loadBookings();
        },

        onFilterChange: function () {
            this._loadBookings();
        },

        onClearFilters: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/filter", {
                fromDate: null,
                toDate: null,
                status: ""
            });
            this._loadBookings();
        },

        onBookingPress: function (oEvent) {
            var oItem = oEvent.getSource();
            var oContext = oItem.getBindingContext();
            var oBooking = oContext.getObject();
            
            window.location.href = "/manage/event/" + this._slug + "/booking/" + oBooking.bookingId;
        }
    });
});

