sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function (Controller, MessageBox, MessageToast) {
    "use strict";

    return Controller.extend("lemongrass.booking.manage.controller.Bookings", {
        
        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("bookings").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this._hostId = this.getOwnerComponent().getHostId();
            
            var oModel = this.getView().getModel();
            oModel.setProperty("/filter", {
                fromDate: null,
                toDate: null,
                status: ""
            });
            oModel.setProperty("/selectedBooking", null);
            
            this._loadBookings();
        },

        _loadBookings: function () {
            var oModel = this.getView().getModel();
            var oFilter = oModel.getProperty("/filter");
            oModel.setProperty("/loading", true);

            // Build OData function call URL - all params required
            var sFromDate = oFilter.fromDate || "null";
            var sToDate = oFilter.toDate || "null";
            var sStatus = oFilter.status ? "'" + oFilter.status + "'" : "null";
            var sUrl = "/api/host/getBookings(hostId='" + encodeURIComponent(this._hostId) + "',fromDate=" + sFromDate + ",toDate=" + sToDate + ",status=" + sStatus + ")";

            var that = this;
            
            fetch(sUrl)
                .then(function (response) {
                    return response.json();
                })
                .then(function (data) {
                    // OData returns array in 'value' property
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
            window.location.href = "/manage";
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
            
            // Navigate to booking detail page
            window.location.href = "/manage/booking/" + oBooking.bookingId;
        },

        onDeleteBooking: function (oEvent) {
            // Stop event propagation so we don't also navigate
            oEvent.stopPropagation();
            
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext();
            var oBooking = oContext.getObject();

            var that = this;

            MessageBox.confirm(
                "Delete this booking?\n\n" +
                oBooking.attendee.name + "\n" +
                oBooking.date + " at " + oBooking.startTime + "\n\n" +
                "This cannot be undone.",
                {
                    title: "Delete Booking",
                    emphasizedAction: MessageBox.Action.CANCEL,
                    onClose: function (sAction) {
                        if (sAction === MessageBox.Action.OK) {
                            that._deleteBooking(oBooking.bookingId);
                        }
                    }
                }
            );
        },

        _deleteBooking: function (sBookingId) {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            var oPayload = {
                hostId: this._hostId,
                bookingId: sBookingId
            };

            var that = this;
            
            fetch("/api/host/deleteBooking", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                if (!response.ok) {
                    throw new Error("Failed to delete booking");
                }
                return response.json();
            })
            .then(function (data) {
                MessageToast.show("Booking deleted");
                that._loadBookings();
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error("Failed to delete booking");
            });
        }
    });
});
