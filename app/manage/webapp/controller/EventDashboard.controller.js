sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function (Controller, MessageBox, MessageToast) {
    "use strict";

    return Controller.extend("lemongrass.booking.manage.controller.EventDashboard", {
        
        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("eventDashboard").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            this._slug = oEvent.getParameter("arguments").slug;
            this._loadData();
        },

        _loadData: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);
            oModel.setProperty("/error", null);

            var that = this;
            
            // Load event info and stats in parallel
            Promise.all([
                fetch("/api/events/getEvent(slug='" + encodeURIComponent(this._slug) + "')").then(r => r.json()),
                fetch("/api/events/getEventBookingStats(slug='" + encodeURIComponent(this._slug) + "')").then(r => r.json()),
                fetch("/api/events/getEventBookings(slug='" + encodeURIComponent(this._slug) + "',fromDate=null,toDate=null,status='CONFIRMED')").then(r => r.json())
            ])
            .then(function (results) {
                var event = results[0];
                var stats = results[1];
                var bookingsResponse = results[2];
                var bookings = bookingsResponse.value || bookingsResponse || [];
                
                // Sort and take first 5 upcoming
                var today = new Date().toISOString().split('T')[0];
                var upcoming = bookings
                    .filter(b => b.date >= today)
                    .sort((a, b) => {
                        if (a.date !== b.date) return a.date.localeCompare(b.date);
                        return a.startTime.localeCompare(b.startTime);
                    })
                    .slice(0, 5);
                
                oModel.setProperty("/event", event);
                oModel.setProperty("/stats", stats);
                oModel.setProperty("/upcomingBookings", upcoming);
                oModel.setProperty("/loading", false);
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                oModel.setProperty("/error", "Failed to load event data");
            });
        },

        onNavBack: function () {
            window.location.href = "/manage";
        },

        onEditEvent: function () {
            window.location.href = "/manage/event/" + this._slug + "/edit";
        },

        onBookingsPress: function () {
            window.location.href = "/manage/event/" + this._slug + "/bookings";
        },

        onBookingPress: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext();
            var sBookingId = oContext.getProperty("bookingId");
            window.location.href = "/manage/event/" + this._slug + "/booking/" + sBookingId;
        },

        onCopyLink: function () {
            var sLink = window.location.origin + "/book/" + this._slug;
            var oModel = this.getView().getModel();
            oModel.setProperty("/shareLink", sLink);
            
            // Open share dialog
            var oDialog = this.byId("shareDialog");
            oDialog.open();
            
            // Generate QR code after dialog opens
            var that = this;
            setTimeout(function() {
                that._generateQRCode(sLink);
            }, 100);
        },

        _generateQRCode: function (sLink) {
            // Clear previous QR code
            var qrContainer = document.getElementById("qrcode");
            if (qrContainer) {
                qrContainer.innerHTML = "";
                
                // Use QR code API to generate QR code image
                var qrImg = document.createElement("img");
                qrImg.src = "https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=" + encodeURIComponent(sLink);
                qrImg.alt = "QR Code";
                qrImg.style.width = "200px";
                qrImg.style.height = "200px";
                qrContainer.appendChild(qrImg);
            }
        },

        onCopyLinkFromDialog: function () {
            var oModel = this.getView().getModel();
            var sLink = oModel.getProperty("/shareLink");
            
            if (navigator.clipboard) {
                navigator.clipboard.writeText(sLink).then(function () {
                    MessageToast.show("Link copied to clipboard!");
                }).catch(function () {
                    MessageToast.show("Failed to copy - please copy manually");
                });
            } else {
                // Fallback: select the input text
                var oInput = this.byId("shareLinkInput");
                oInput.focus();
                MessageToast.show("Press Ctrl+C to copy");
            }
        },

        onCloseShareDialog: function () {
            this.byId("shareDialog").close();
        }
    });
});

