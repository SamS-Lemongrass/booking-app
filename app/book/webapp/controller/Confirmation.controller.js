sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ui/core/format/DateFormat"
], function (Controller, JSONModel, DateFormat) {
    "use strict";

    return Controller.extend("lemongrass.booking.book.controller.Confirmation", {
        
        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("confirmation").attachPatternMatched(this._onRouteMatched, this);
            
            this._dateFormatter = DateFormat.getDateInstance({
                pattern: "EEEE, MMMM d, yyyy"
            });
        },

        _onRouteMatched: function (oEvent) {
            var sBookingId = oEvent.getParameter("arguments").bookingId;
            this._bookingId = sBookingId;
            this._loadBooking(sBookingId);
        },

        _loadBooking: function (sBookingId) {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);
            oModel.setProperty("/error", null);
            oModel.setProperty("/booking", null);

            var that = this;
            
            // Use OData function syntax
            fetch("/api/public/getBooking(bookingId='" + encodeURIComponent(sBookingId) + "')")
                .then(function (response) {
                    if (!response.ok) {
                        throw new Error("Booking not found");
                    }
                    return response.json();
                })
                .then(function (data) {
                    // Format date for display
                    data.dateFormatted = that._dateFormatter.format(new Date(data.date));
                    
                    oModel.setProperty("/booking", data);
                    oModel.setProperty("/loading", false);
                })
                .catch(function (error) {
                    oModel.setProperty("/error", "Unable to load booking details. The booking may not exist.");
                    oModel.setProperty("/loading", false);
                });
        },

        onDownloadICS: function () {
            // Create download link for ICS file
            var sUrl = "/api/public/getBookingIcs?bookingId=" + encodeURIComponent(this._bookingId);
            
            // Create a temporary link and trigger download
            var oLink = document.createElement("a");
            oLink.href = sUrl;
            oLink.download = "booking-" + this._bookingId + ".ics";
            document.body.appendChild(oLink);
            oLink.click();
            document.body.removeChild(oLink);
        }
    });
});

