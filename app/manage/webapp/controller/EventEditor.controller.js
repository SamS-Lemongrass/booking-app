sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function (Controller, MessageBox, MessageToast) {
    "use strict";

    return Controller.extend("lemongrass.booking.manage.controller.EventEditor", {
        
        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("newEvent").attachPatternMatched(this._onNewEvent, this);
            oRouter.getRoute("editEvent").attachPatternMatched(this._onEditEvent, this);
        },

        _onNewEvent: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/isNew", true);
            oModel.setProperty("/event", {
                slug: "",
                name: "",
                location: "",
                startDate: "",
                endDate: "",
                timezone: "Europe/London",
                slotDurationMins: 15,
                dailyWindows: [{ startTime: "09:00", endTime: "17:00" }],
                dateWindows: []
            });
            oModel.setProperty("/dateWindowsList", []);
            oModel.setProperty("/loading", false);
        },

        _onEditEvent: function (oEvent) {
            var sSlug = oEvent.getParameter("arguments").slug;
            this._slug = sSlug;
            this._isNew = false;
            
            var oModel = this.getView().getModel();
            oModel.setProperty("/isNew", false);
            oModel.setProperty("/loading", true);
            
            this._loadEvent(sSlug);
        },

        _loadEvent: function (sSlug) {
            var oModel = this.getView().getModel();
            var that = this;
            
            fetch("/api/events/getEvent(slug='" + encodeURIComponent(sSlug) + "')")
                .then(function (response) {
                    if (!response.ok) throw new Error("Event not found");
                    return response.json();
                })
                .then(function (data) {
                    // Ensure dailyWindows has at least one entry
                    if (!data.dailyWindows || data.dailyWindows.length === 0) {
                        data.dailyWindows = [{ startTime: "09:00", endTime: "17:00" }];
                    }
                    oModel.setProperty("/event", data);
                    
                    // Build dateWindowsList from existing dateWindows
                    if (data.dateWindows && data.dateWindows.length > 0) {
                        var aDateWindowsList = that._buildDateWindowsList(data.startDate, data.endDate, data.dateWindows);
                        oModel.setProperty("/dateWindowsList", aDateWindowsList);
                    } else {
                        oModel.setProperty("/dateWindowsList", []);
                    }
                    
                    oModel.setProperty("/loading", false);
                })
                .catch(function (error) {
                    oModel.setProperty("/loading", false);
                    MessageBox.error("Failed to load event", {
                        onClose: function () {
                            window.location.href = "/manage";
                        }
                    });
                });
        },
        
        /**
         * Build dateWindowsList from dateWindows for the date range
         */
        _buildDateWindowsList: function (sStartDate, sEndDate, aDateWindows) {
            var aList = [];
            var oStartDate = new Date(sStartDate);
            var oEndDate = new Date(sEndDate);
            
            // Create a map of existing windows by date
            var oWindowsMap = {};
            if (aDateWindows) {
                aDateWindows.forEach(function (dw) {
                    oWindowsMap[dw.date] = dw.windows || [];
                });
            }
            
            // Generate list for each date
            var oCurrentDate = new Date(oStartDate);
            var iDayNum = 1;
            while (oCurrentDate <= oEndDate) {
                var sDateStr = this._formatDateISO(oCurrentDate);
                var aWindows = oWindowsMap[sDateStr] || [{ startTime: "09:00", endTime: "17:00" }];
                
                aList.push({
                    date: sDateStr,
                    dateLabel: this._formatDateLabel(oCurrentDate, iDayNum),
                    windows: JSON.parse(JSON.stringify(aWindows)) // Deep copy
                });
                
                oCurrentDate.setDate(oCurrentDate.getDate() + 1);
                iDayNum++;
            }
            
            return aList;
        },
        
        /**
         * Format date as YYYY-MM-DD
         */
        _formatDateISO: function (oDate) {
            var sYear = oDate.getFullYear();
            var sMonth = String(oDate.getMonth() + 1).padStart(2, "0");
            var sDay = String(oDate.getDate()).padStart(2, "0");
            return sYear + "-" + sMonth + "-" + sDay;
        },
        
        /**
         * Format date label for display
         */
        _formatDateLabel: function (oDate, iDayNum) {
            var aWeekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
            var aMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            return aWeekdays[oDate.getDay()] + ", " + aMonths[oDate.getMonth()] + " " + oDate.getDate() + " (Day " + iDayNum + ")";
        },

        onNavBack: function () {
            var oModel = this.getView().getModel();
            var bIsNew = oModel.getProperty("/isNew");
            if (bIsNew) {
                window.location.href = "/manage";
            } else {
                window.location.href = "/manage/event/" + this._slug;
            }
        },

        onViewBookings: function () {
            window.location.href = "/manage/event/" + this._slug + "/bookings";
        },
        
        /**
         * Generate date windows list from start/end dates
         */
        onGenerateDateWindows: function () {
            var oModel = this.getView().getModel();
            var oEvent = oModel.getProperty("/event");
            
            if (!oEvent.startDate || !oEvent.endDate) {
                MessageToast.show("Please set start and end dates first");
                return;
            }
            
            var oStartDate = new Date(oEvent.startDate);
            var oEndDate = new Date(oEvent.endDate);
            
            if (oStartDate > oEndDate) {
                MessageToast.show("Start date must be before end date");
                return;
            }
            
            // Check date range is reasonable (max 14 days)
            var iDaysDiff = Math.ceil((oEndDate - oStartDate) / (1000 * 60 * 60 * 24)) + 1;
            if (iDaysDiff > 14) {
                MessageBox.warning("Event spans " + iDaysDiff + " days. Are you sure you want to generate availability for all dates?", {
                    actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                    onClose: function (sAction) {
                        if (sAction === MessageBox.Action.YES) {
                            this._doGenerateDateWindows(oModel, oEvent);
                        }
                    }.bind(this)
                });
            } else {
                this._doGenerateDateWindows(oModel, oEvent);
            }
        },
        
        _doGenerateDateWindows: function (oModel, oEvent) {
            var aExisting = oModel.getProperty("/dateWindowsList") || [];
            var aDateWindows = oEvent.dateWindows || [];
            
            var aList = this._buildDateWindowsList(oEvent.startDate, oEvent.endDate, aDateWindows);
            oModel.setProperty("/dateWindowsList", aList);
            
            MessageToast.show("Generated " + aList.length + " date(s)");
        },
        
        /**
         * Add a time window to a specific date
         */
        onAddWindow: function (oEvent) {
            var oModel = this.getView().getModel();
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext();
            var sPath = oContext.getPath();
            
            var aWindows = oModel.getProperty(sPath + "/windows");
            aWindows.push({ startTime: "09:00", endTime: "17:00" });
            oModel.setProperty(sPath + "/windows", aWindows);
        },
        
        /**
         * Remove a time window from a specific date
         */
        onRemoveWindow: function (oEvent) {
            var oModel = this.getView().getModel();
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext();
            var sPath = oContext.getPath();
            
            // sPath looks like /dateWindowsList/0/windows/1
            var aParts = sPath.split("/");
            var iWindowIndex = parseInt(aParts.pop(), 10);
            aParts.pop(); // Remove "windows"
            var sDatePath = aParts.join("/");
            
            var aWindows = oModel.getProperty(sDatePath + "/windows");
            
            if (aWindows.length <= 1) {
                MessageToast.show("Each date must have at least one window");
                return;
            }
            
            aWindows.splice(iWindowIndex, 1);
            oModel.setProperty(sDatePath + "/windows", aWindows);
        },
        
        /**
         * Copy windows from one date to all other dates
         */
        onCopyToAllDates: function (oEvent) {
            var oModel = this.getView().getModel();
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext();
            var sPath = oContext.getPath();
            
            var oSourceDate = oModel.getProperty(sPath);
            var aSourceWindows = oSourceDate.windows;
            
            var aDateWindowsList = oModel.getProperty("/dateWindowsList");
            
            aDateWindowsList.forEach(function (oDateItem) {
                // Deep copy windows to each date
                oDateItem.windows = JSON.parse(JSON.stringify(aSourceWindows));
            });
            
            oModel.setProperty("/dateWindowsList", aDateWindowsList);
            MessageToast.show("Copied to all " + aDateWindowsList.length + " dates");
        },
        
        /**
         * Handle time change (for validation if needed)
         */
        onWindowTimeChange: function (oEvent) {
            // Can add validation here if needed
        },
        
        /**
         * Convert dateWindowsList to dateWindows format for saving
         */
        _getDateWindowsFromList: function () {
            var oModel = this.getView().getModel();
            var aDateWindowsList = oModel.getProperty("/dateWindowsList") || [];
            
            return aDateWindowsList.map(function (oItem) {
                return {
                    date: oItem.date,
                    windows: oItem.windows.map(function (w) {
                        return {
                            startTime: w.startTime,
                            endTime: w.endTime
                        };
                    })
                };
            });
        },

        onSave: function () {
            var oModel = this.getView().getModel();
            var oEvent = oModel.getProperty("/event");
            var bIsNew = oModel.getProperty("/isNew");

            // Validation
            if (!oEvent.name || !oEvent.name.trim()) {
                MessageToast.show("Please enter an event name");
                return;
            }
            if (!oEvent.slug || !oEvent.slug.trim()) {
                MessageToast.show("Please enter a URL slug");
                return;
            }
            if (!/^[a-z0-9-]+$/.test(oEvent.slug)) {
                MessageToast.show("Slug must contain only lowercase letters, numbers, and hyphens");
                return;
            }
            if (!oEvent.startDate || !oEvent.endDate) {
                MessageToast.show("Please enter start and end dates");
                return;
            }

            oModel.setProperty("/loading", true);

            var sUrl = bIsNew ? "/api/events/createEvent" : "/api/events/updateEvent";
            
            // Get dateWindows from the UI list
            var aDateWindows = this._getDateWindowsFromList();
            
            // Explicitly construct event object with only valid fields
            // This prevents OData metadata like @odata.context from being sent
            var oCleanEvent = {
                slug: oEvent.slug,
                name: oEvent.name,
                location: oEvent.location || "",
                startDate: oEvent.startDate,
                endDate: oEvent.endDate,
                timezone: oEvent.timezone || "Europe/London",
                slotDurationMins: oEvent.slotDurationMins || 15,
                dailyWindows: oEvent.dailyWindows || [{ startTime: "09:00", endTime: "17:00" }],
                dateWindows: aDateWindows
            };
            
            var oPayload = bIsNew 
                ? { event: oCleanEvent }
                : { slug: this._slug, event: oCleanEvent };

            var that = this;
            
            fetch(sUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                if (!response.ok) {
                    return response.json().then(function(err) {
                        throw new Error(err.error?.message || "Failed to save");
                    });
                }
                return response.json();
            })
            .then(function (data) {
                oModel.setProperty("/loading", false);
                MessageToast.show(bIsNew ? "Event created!" : "Event saved!");
                
                if (bIsNew) {
                    // Navigate to dashboard
                    window.location.href = "/manage/event/" + oEvent.slug;
                } else {
                    // Go back to dashboard
                    window.location.href = "/manage/event/" + that._slug;
                }
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error(error.message || "Failed to save event");
            });
        },

        onDeleteEvent: function () {
            var oModel = this.getView().getModel();
            var sSlug = oModel.getProperty("/event/slug");
            var sName = oModel.getProperty("/event/name");
            var that = this;

            MessageBox.confirm(
                "Delete event '" + sName + "'?\n\nThis will also delete all bookings for this event.",
                {
                    title: "Delete Event",
                    emphasizedAction: MessageBox.Action.CANCEL,
                    onClose: function (sAction) {
                        if (sAction === MessageBox.Action.OK) {
                            that._deleteEvent(sSlug);
                        }
                    }
                }
            );
        },

        _deleteEvent: function (sSlug) {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            fetch("/api/events/deleteEvent", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ slug: sSlug })
            })
            .then(function (response) {
                if (!response.ok) throw new Error("Failed to delete");
                return response.json();
            })
            .then(function () {
                MessageToast.show("Event deleted");
                window.location.href = "/manage";
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error("Failed to delete event");
            });
        }
    });
});

