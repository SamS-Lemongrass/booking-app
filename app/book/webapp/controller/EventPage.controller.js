sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/ui/core/format/DateFormat",
    "sap/m/SegmentedButtonItem",
    "sap/m/Button"
], function (Controller, MessageBox, MessageToast, DateFormat, SegmentedButtonItem, Button) {
    "use strict";

    return Controller.extend("lemongrass.booking.book.controller.EventPage", {
        
        onInit: function () {
            this._dateFormatter = DateFormat.getDateInstance({
                pattern: "EEEE, MMM d"
            });
            this._shortDateFormatter = DateFormat.getDateInstance({
                pattern: "EEE"
            });
            
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("event").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            var sPath = window.location.pathname;
            var match = sPath.match(/^\/book\/([^\/]+)/);
            this._eventSlug = match ? match[1] : null;
            
            if (!this._eventSlug) {
                var oModel = this.getView().getModel();
                oModel.setProperty("/error", "Invalid event URL. Please check your booking link.");
                oModel.setProperty("/loading", false);
                return;
            }
            
            this._loadEventAndSlots();
        },

        _loadEventAndSlots: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);
            oModel.setProperty("/error", null);
            oModel.setProperty("/selectedDate", null);
            oModel.setProperty("/attendee", {
                name: "",
                email: "",
                company: "",
                jobTitle: "",
                phone: "",
                areasOfInterest: []
            });
            oModel.setProperty("/consent", {
                privacyPolicyAccepted: false,
                marketingConsent: false
            });

            var that = this;
            
            fetch("/api/public/getEventSlots(eventSlug='" + encodeURIComponent(this._eventSlug) + "')")
                .then(function (response) {
                    if (!response.ok) throw new Error("Event not found");
                    return response.json();
                })
                .then(function (data) {
                    oModel.setProperty("/event", data.event);
                    
                    // Build date selector and slots
                    that._buildDateSelector(data.slots || []);
                    
                    oModel.setProperty("/loading", false);
                })
                .catch(function (error) {
                    oModel.setProperty("/loading", false);
                    oModel.setProperty("/error", "Event not found. Please check your booking link.");
                });
        },

        _buildDateSelector: function (slots) {
            var oSelector = this.byId("dateSelector");
            oSelector.destroyItems();
            
            if (!slots || slots.length === 0) {
                return;
            }
            
            // Group slots by date
            this._slotsByDate = {};
            var that = this;
            
            slots.forEach(function (slot) {
                if (!that._slotsByDate[slot.date]) {
                    that._slotsByDate[slot.date] = [];
                }
                that._slotsByDate[slot.date].push(slot);
            });
            
            // Create segment for each date
            var dates = Object.keys(this._slotsByDate).sort();
            var firstDate = null;
            
            dates.forEach(function (date, index) {
                var oDate = new Date(date + "T12:00:00");
                var displayText = that._shortDateFormatter.format(oDate);
                
                // Count available slots
                var availableCount = that._slotsByDate[date].filter(function(s) { 
                    return s.available; 
                }).length;
                
                var oItem = new SegmentedButtonItem({
                    key: date,
                    text: displayText,
                    enabled: availableCount > 0
                });
                
                oSelector.addItem(oItem);
                
                if (index === 0 && availableCount > 0) {
                    firstDate = date;
                }
            });
            
            // Select first date with available slots
            if (firstDate) {
                oSelector.setSelectedKey(firstDate);
                this._showSlotsForDate(firstDate);
            }
        },

        onDateChange: function (oEvent) {
            var sDate = oEvent.getParameter("item").getKey();
            this._showSlotsForDate(sDate);
        },

        _showSlotsForDate: function (date) {
            var oModel = this.getView().getModel();
            var slots = this._slotsByDate[date] || [];
            
            // Filter to only available slots
            var availableSlots = slots.filter(function(s) { return s.available; });
            
            // Update model
            oModel.setProperty("/selectedDate", date);
            var oDate = new Date(date + "T12:00:00");
            oModel.setProperty("/selectedDateFormatted", this._dateFormatter.format(oDate));
            
            // Build slot buttons
            this._buildSlotButtons(availableSlots, date);
        },

        _buildSlotButtons: function (slots, date) {
            var oContainer = this.byId("slotsContainer");
            var oNoSlotsMsg = this.byId("noSlotsMessage");
            
            oContainer.destroyItems();
            
            if (!slots || slots.length === 0) {
                oNoSlotsMsg.setVisible(true);
                return;
            }
            
            oNoSlotsMsg.setVisible(false);
            
            var that = this;
            var oDate = new Date(date + "T12:00:00");
            var dateFormatted = this._dateFormatter.format(oDate);
            
            slots.forEach(function (slot) {
                var oButton = new Button({
                    text: slot.startTime,
                    type: "Default",
                    press: function () {
                        that._onSlotSelect(slot, dateFormatted);
                    }
                });
                oButton.addStyleClass("slotTimeButton");
                oContainer.addItem(oButton);
            });
        },

        _onSlotSelect: function (slot, dateFormatted) {
            var oModel = this.getView().getModel();
            
            oModel.setProperty("/selectedSlot", {
                date: slot.date,
                startTime: slot.startTime,
                endTime: slot.endTime,
                dateFormatted: dateFormatted
            });
            
            this.byId("bookingDialog").open();
        },

        onCancelBooking: function () {
            this.byId("bookingDialog").close();
        },

        onConfirmBooking: function () {
            var oModel = this.getView().getModel();
            var oAttendee = oModel.getProperty("/attendee");
            var oSlot = oModel.getProperty("/selectedSlot");
            var oConsent = oModel.getProperty("/consent");

            if (!oAttendee.name || !oAttendee.name.trim()) {
                MessageToast.show("Please enter your name");
                return;
            }
            if (!oAttendee.email || !oAttendee.email.trim()) {
                MessageToast.show("Please enter your email");
                return;
            }
            var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(oAttendee.email)) {
                MessageToast.show("Please enter a valid email address");
                return;
            }

            // GDPR: Validate privacy policy consent
            if (!oConsent || !oConsent.privacyPolicyAccepted) {
                MessageToast.show("Please accept the privacy policy to continue");
                return;
            }

            oModel.setProperty("/loading", true);
            this.byId("bookingDialog").close();

            var oPayload = {
                eventSlug: this._eventSlug,
                booking: {
                    date: oSlot.date,
                    startTime: oSlot.startTime,
                    attendee: {
                        name: oAttendee.name.trim(),
                        email: oAttendee.email.trim(),
                        company: oAttendee.company ? oAttendee.company.trim() : null,
                        jobTitle: oAttendee.jobTitle ? oAttendee.jobTitle.trim() : null,
                        phone: oAttendee.phone ? oAttendee.phone.trim() : null,
                        areasOfInterest: oAttendee.areasOfInterest || []
                    },
                    // GDPR consent data
                    consent: {
                        privacyPolicyAccepted: oConsent.privacyPolicyAccepted,
                        privacyPolicyVersion: "1.0.0",
                        marketingConsent: oConsent.marketingConsent || false,
                        consentTimestamp: new Date().toISOString()
                    }
                }
            };

            var that = this;
            
            fetch("/api/public/createBooking", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                if (!response.ok) {
                    return response.json().then(function(err) {
                        throw new Error(err.error?.message || "Booking failed");
                    });
                }
                return response.json();
            })
            .then(function (data) {
                oModel.setProperty("/loading", false);
                window.location.href = "/book/" + that._eventSlug + "/confirm/" + data.bookingId;
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error(error.message || "Failed to create booking. Please try again.");
            });
        }
    });
});
