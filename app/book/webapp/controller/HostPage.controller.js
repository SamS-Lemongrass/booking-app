sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/ui/core/format/DateFormat"
], function (Controller, JSONModel, MessageBox, MessageToast, DateFormat) {
    "use strict";

    return Controller.extend("lemongrass.booking.book.controller.HostPage", {
        
        // Default host ID for the booth
        _defaultHostId: "lg-booth",

        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("host").attachPatternMatched(this._onHostMatched, this);
            
            // Date formatter
            this._dateFormatter = DateFormat.getDateInstance({
                pattern: "EEEE, MMMM d, yyyy"
            });
        },

        _onHostMatched: function (oEvent) {
            // Always use the default booth
            this._hostId = this._defaultHostId;
            this._loadHost();
        },

        _loadHost: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);
            oModel.setProperty("/error", null);
            oModel.setProperty("/host", null);
            oModel.setProperty("/slots", []);
            oModel.setProperty("/selectedDate", null);

            var that = this;
            
            fetch("/api/public/getHostById(hostId='" + encodeURIComponent(this._hostId) + "')")
                .then(function (response) {
                    if (!response.ok) {
                        throw new Error("Host not found");
                    }
                    return response.json();
                })
                .then(function (data) {
                    oModel.setProperty("/host", data);
                    
                    // Set calendar date constraints
                    var oToday = new Date();
                    oModel.setProperty("/calendarStartDate", oToday);
                    oModel.setProperty("/minDate", data.eventStartDate ? new Date(data.eventStartDate) : oToday);
                    oModel.setProperty("/maxDate", data.eventEndDate ? new Date(data.eventEndDate) : null);
                    
                    oModel.setProperty("/loading", false);
                })
                .catch(function (error) {
                    oModel.setProperty("/error", "Unable to load booking page. Please try again later.");
                    oModel.setProperty("/loading", false);
                });
        },

        onDateSelect: function (oEvent) {
            var oCalendar = oEvent.getSource();
            var aSelectedDates = oCalendar.getSelectedDates();
            
            if (aSelectedDates.length === 0) {
                return;
            }

            var oDate = aSelectedDates[0].getStartDate();
            var sDate = this._formatDateISO(oDate);
            
            var oModel = this.getView().getModel();
            oModel.setProperty("/selectedDate", sDate);
            oModel.setProperty("/selectedDateFormatted", this._dateFormatter.format(oDate));
            
            this._loadSlots(sDate);
        },

        _formatDateISO: function (oDate) {
            var year = oDate.getFullYear();
            var month = String(oDate.getMonth() + 1).padStart(2, '0');
            var day = String(oDate.getDate()).padStart(2, '0');
            return year + '-' + month + '-' + day;
        },

        _loadSlots: function (sDate) {
            var oModel = this.getView().getModel();
            oModel.setProperty("/slotsLoading", true);
            oModel.setProperty("/slots", []);
            oModel.setProperty("/slotsMessage", null);

            var that = this;
            var sUrl = "/api/public/getSlots(hostToken=null,hostId='" + encodeURIComponent(this._hostId) + "',date=" + sDate + ")";
            
            fetch(sUrl)
                .then(function (response) {
                    return response.json();
                })
                .then(function (data) {
                    oModel.setProperty("/slots", data.slots || []);
                    oModel.setProperty("/slotsMessage", data.message || null);
                    oModel.setProperty("/slotsLoading", false);
                })
                .catch(function (error) {
                    oModel.setProperty("/slotsMessage", "Failed to load available times");
                    oModel.setProperty("/slotsLoading", false);
                });
        },

        onSlotSelect: function (oEvent) {
            var oItem = oEvent.getParameter("listItem");
            var oContext = oItem.getBindingContext();
            var oSlot = oContext.getObject();
            
            var oModel = this.getView().getModel();
            oModel.setProperty("/selectedSlot", oSlot);
            oModel.setProperty("/booking", {
                attendeeName: "",
                attendeeEmail: "",
                attendeeCompany: "",
                attendeeJobTitle: "",
                attendeePhone: "",
                attendeeNotes: "",
                interests: {
                    rise: false,
                    btp: false,
                    data: false,
                    advisory: false,
                    cloud: false,
                    general: false
                }
            });
            
            // Open booking dialog
            var oDialog = this.byId("bookingDialog");
            oDialog.open();
        },

        onBookingConfirm: function () {
            var oModel = this.getView().getModel();
            var oBooking = oModel.getProperty("/booking");
            var oSlot = oModel.getProperty("/selectedSlot");
            var sDate = oModel.getProperty("/selectedDate");
            
            // Validate
            if (!oBooking.attendeeName || !oBooking.attendeeName.trim()) {
                MessageBox.error("Please enter your name");
                return;
            }
            if (!oBooking.attendeeEmail || !this._validateEmail(oBooking.attendeeEmail)) {
                MessageBox.error("Please enter a valid email address");
                return;
            }

            oModel.setProperty("/bookingInProgress", true);

            // Collect selected areas of interest
            var aAreasOfInterest = [];
            var oInterests = oBooking.interests || {};
            if (oInterests.rise) aAreasOfInterest.push("RISE Migration");
            if (oInterests.btp) aAreasOfInterest.push("BTP (Business Technology Platform)");
            if (oInterests.data) aAreasOfInterest.push("Data & Analytics");
            if (oInterests.advisory) aAreasOfInterest.push("Advisory Services");
            if (oInterests.cloud) aAreasOfInterest.push("SAP on AWS/Azure");
            if (oInterests.general) aAreasOfInterest.push("General Discussion");

            var oPayload = {
                hostToken: null,
                hostId: this._hostId,
                booking: {
                    date: sDate,
                    startTime: oSlot.startTime,
                    attendee: {
                        name: oBooking.attendeeName.trim(),
                        email: oBooking.attendeeEmail.trim(),
                        company: oBooking.attendeeCompany ? oBooking.attendeeCompany.trim() : null,
                        jobTitle: oBooking.attendeeJobTitle ? oBooking.attendeeJobTitle.trim() : null,
                        phone: oBooking.attendeePhone ? oBooking.attendeePhone.trim() : null,
                        areasOfInterest: aAreasOfInterest,
                        notes: oBooking.attendeeNotes ? oBooking.attendeeNotes.trim() : null
                    }
                }
            };

            var that = this;
            
            fetch("/api/public/createBooking", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                if (response.status === 409) {
                    throw new Error("SLOT_UNAVAILABLE");
                }
                if (!response.ok) {
                    throw new Error("BOOKING_FAILED");
                }
                return response.json();
            })
            .then(function (data) {
                oModel.setProperty("/bookingInProgress", false);
                that.byId("bookingDialog").close();
                
                // Navigate to confirmation page
                var oRouter = that.getOwnerComponent().getRouter();
                oRouter.navTo("confirmation", {
                    bookingId: data.bookingId
                });
            })
            .catch(function (error) {
                oModel.setProperty("/bookingInProgress", false);
                
                if (error.message === "SLOT_UNAVAILABLE") {
                    MessageBox.error("This time slot is no longer available. Please select another time.", {
                        onClose: function () {
                            that.byId("bookingDialog").close();
                            that._loadSlots(sDate);
                        }
                    });
                } else {
                    MessageBox.error("Failed to create booking. Please try again.");
                }
            });
        },

        onBookingCancel: function () {
            this.byId("bookingDialog").close();
        },

        onDialogBeforeClose: function () {
            // Deselect slot in list
            var oList = this.byId("slotsList");
            if (oList) {
                oList.removeSelections(true);
            }
        },

        _validateEmail: function (sEmail) {
            var regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            return regex.test(sEmail);
        }
    });
});

