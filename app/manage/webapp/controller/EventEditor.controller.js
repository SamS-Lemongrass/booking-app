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
                dailyWindows: [{ startTime: "09:00", endTime: "17:00" }]
            });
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
            var oPayload = bIsNew 
                ? { event: oEvent }
                : { slug: this._slug, event: oEvent };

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

