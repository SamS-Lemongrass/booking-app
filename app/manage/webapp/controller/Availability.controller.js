sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function (Controller, MessageBox, MessageToast) {
    "use strict";

    var WEEKDAYS = [
        { weekday: "Mon", weekdayLabel: "Monday", startTime: "09:00", endTime: "17:00", enabled: true },
        { weekday: "Tue", weekdayLabel: "Tuesday", startTime: "09:00", endTime: "17:00", enabled: true },
        { weekday: "Wed", weekdayLabel: "Wednesday", startTime: "09:00", endTime: "17:00", enabled: true },
        { weekday: "Thu", weekdayLabel: "Thursday", startTime: "09:00", endTime: "17:00", enabled: true },
        { weekday: "Fri", weekdayLabel: "Friday", startTime: "09:00", endTime: "17:00", enabled: true },
        { weekday: "Sat", weekdayLabel: "Saturday", startTime: "09:00", endTime: "17:00", enabled: false },
        { weekday: "Sun", weekdayLabel: "Sunday", startTime: "09:00", endTime: "17:00", enabled: false }
    ];

    var TIMEZONES = [
        { key: "Europe/London", text: "Europe/London (GMT/BST)" },
        { key: "Europe/Paris", text: "Europe/Paris (CET/CEST)" },
        { key: "Europe/Berlin", text: "Europe/Berlin (CET/CEST)" },
        { key: "America/New_York", text: "America/New_York (EST/EDT)" },
        { key: "America/Chicago", text: "America/Chicago (CST/CDT)" },
        { key: "America/Denver", text: "America/Denver (MST/MDT)" },
        { key: "America/Los_Angeles", text: "America/Los_Angeles (PST/PDT)" },
        { key: "Asia/Tokyo", text: "Asia/Tokyo (JST)" },
        { key: "Asia/Singapore", text: "Asia/Singapore (SGT)" },
        { key: "Asia/Dubai", text: "Asia/Dubai (GST)" },
        { key: "Australia/Sydney", text: "Australia/Sydney (AEST/AEDT)" },
        { key: "UTC", text: "UTC" }
    ];

    return Controller.extend("lemongrass.booking.manage.controller.Availability", {
        
        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("availability").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this._hostId = this.getOwnerComponent().getHostId();
            
            var oModel = this.getView().getModel();
            oModel.setProperty("/timezones", TIMEZONES);
            
            this._loadAvailability();
        },

        _loadAvailability: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            var that = this;
            
            fetch("/api/host/getAvailability(hostId='" + encodeURIComponent(this._hostId) + "')")
                .then(function (response) {
                    return response.json();
                })
                .then(function (data) {
                    oModel.setProperty("/availability", data);
                    
                    var weeklyWindows = that._mergeWeeklyWindows(data.weeklyWindows || []);
                    oModel.setProperty("/weeklyWindows", weeklyWindows);
                    
                    oModel.setProperty("/loading", false);
                })
                .catch(function (error) {
                    oModel.setProperty("/availability", {
                        timezone: "Europe/London",
                        slotDurationMins: 15,
                        bufferMins: 0,
                        eventStartDate: null,
                        eventEndDate: null
                    });
                    oModel.setProperty("/weeklyWindows", JSON.parse(JSON.stringify(WEEKDAYS)));
                    oModel.setProperty("/loading", false);
                });
        },

        _mergeWeeklyWindows: function (savedWindows) {
            var merged = JSON.parse(JSON.stringify(WEEKDAYS));
            
            savedWindows.forEach(function (saved) {
                var idx = merged.findIndex(function (w) {
                    return w.weekday === saved.weekday;
                });
                if (idx >= 0) {
                    merged[idx].startTime = saved.startTime || merged[idx].startTime;
                    merged[idx].endTime = saved.endTime || merged[idx].endTime;
                    merged[idx].enabled = saved.enabled !== false;
                }
            });
            
            return merged;
        },

        onNavBack: function () {
            window.location.href = "/manage";
        },

        onSave: function () {
            var oModel = this.getView().getModel();
            var oAvailability = oModel.getProperty("/availability");
            var aWeeklyWindows = oModel.getProperty("/weeklyWindows");

            if (!oAvailability.timezone) {
                MessageBox.error("Please select a timezone");
                return;
            }
            if (!oAvailability.slotDurationMins || oAvailability.slotDurationMins < 5) {
                MessageBox.error("Slot duration must be at least 5 minutes");
                return;
            }

            oModel.setProperty("/saving", true);

            var weeklyWindowsToSave = aWeeklyWindows
                .filter(function (w) { return w.enabled; })
                .map(function (w) {
                    return {
                        weekday: w.weekday,
                        startTime: w.startTime,
                        endTime: w.endTime
                    };
                });

            var oPayload = {
                hostId: this._hostId,
                availability: {
                    timezone: oAvailability.timezone,
                    slotDurationMins: oAvailability.slotDurationMins,
                    bufferMins: oAvailability.bufferMins || 0,
                    eventStartDate: oAvailability.eventStartDate || null,
                    eventEndDate: oAvailability.eventEndDate || null,
                    weeklyWindows: weeklyWindowsToSave,
                    dateOverrides: oAvailability.dateOverrides || []
                }
            };

            var that = this;
            
            fetch("/api/host/updateAvailability", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                return response.json();
            })
            .then(function (data) {
                oModel.setProperty("/availability", data);
                oModel.setProperty("/saving", false);
                MessageToast.show("Availability saved successfully");
            })
            .catch(function (error) {
                oModel.setProperty("/saving", false);
                MessageBox.error("Failed to save availability");
            });
        }
    });
});
