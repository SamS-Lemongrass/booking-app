sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function (Controller, MessageBox, MessageToast) {
    "use strict";

    return Controller.extend("lemongrass.booking.manage.controller.EventBookingDetail", {
        
        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("eventBookingDetail").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            var oArgs = oEvent.getParameter("arguments");
            this._slug = oArgs.slug;
            this._bookingId = oArgs.bookingId;
            
            var oModel = this.getView().getModel();
            oModel.setProperty("/newAction", "");
            oModel.setProperty("/newWho", "");
            oModel.setProperty("/notesChanged", false);
            
            this._loadBooking();
        },

        _loadBooking: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            var sUrl = "/api/events/getEventBooking(slug='" + encodeURIComponent(this._slug) + 
                       "',bookingId='" + encodeURIComponent(this._bookingId) + "')";

            var that = this;
            
            fetch(sUrl)
                .then(function (response) {
                    if (!response.ok) throw new Error("Failed to load booking");
                    return response.json();
                })
                .then(function (data) {
                    oModel.setProperty("/booking", data);
                    oModel.setProperty("/loading", false);
                    oModel.setProperty("/notesChanged", false);
                })
                .catch(function (error) {
                    oModel.setProperty("/loading", false);
                    MessageBox.error("Failed to load booking details");
                });
        },

        onNavBack: function () {
            window.location.href = "/manage/event/" + this._slug + "/bookings";
        },

        onPhonePress: function () {
            var oModel = this.getView().getModel();
            var sPhone = oModel.getProperty("/booking/attendee/phone");
            if (sPhone) {
                window.location.href = "tel:" + sPhone;
            }
        },

        onEmailPress: function () {
            var oModel = this.getView().getModel();
            var sEmail = oModel.getProperty("/booking/attendee/email");
            if (sEmail) {
                window.location.href = "mailto:" + sEmail;
            }
        },

        // Notes handling
        onNotesChange: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/notesChanged", true);
        },

        onSaveNotes: function () {
            var oModel = this.getView().getModel();
            var sNotes = oModel.getProperty("/booking/freeformNotes") || "";

            oModel.setProperty("/loading", true);

            var oPayload = {
                slug: this._slug,
                bookingId: this._bookingId,
                notes: sNotes
            };

            var that = this;
            
            fetch("/api/events/updateEventBookingNotes", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                if (!response.ok) throw new Error("Failed to save notes");
                return response.json();
            })
            .then(function (data) {
                oModel.setProperty("/notesChanged", false);
                oModel.setProperty("/loading", false);
                MessageToast.show("Notes saved");
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error("Failed to save notes");
            });
        },

        // Actions handling
        onAddAction: function () {
            var oModel = this.getView().getModel();
            var sAction = oModel.getProperty("/newAction");
            var sWho = oModel.getProperty("/newWho");

            if (!sAction || !sAction.trim()) {
                MessageToast.show("Please enter an action");
                return;
            }
            if (!sWho || !sWho.trim()) {
                MessageToast.show("Please enter who is assigned");
                return;
            }

            oModel.setProperty("/loading", true);

            var oPayload = {
                slug: this._slug,
                bookingId: this._bookingId,
                action: sAction.trim(),
                who: sWho.trim()
            };

            var that = this;
            
            fetch("/api/events/addEventBookingAction", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                if (!response.ok) throw new Error("Failed to add action");
                return response.json();
            })
            .then(function (data) {
                oModel.setProperty("/booking", data);
                oModel.setProperty("/newAction", "");
                oModel.setProperty("/loading", false);
                MessageToast.show("Action added");
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error("Failed to add action");
            });
        },

        onToggleAction: function (oEvent) {
            var oCheckBox = oEvent.getSource();
            var oContext = oCheckBox.getBindingContext();
            var oAction = oContext.getObject();
            var bDone = oCheckBox.getSelected();

            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            var oPayload = {
                slug: this._slug,
                bookingId: this._bookingId,
                actionId: oAction.id,
                done: bDone
            };

            var that = this;
            
            fetch("/api/events/toggleEventBookingAction", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                if (!response.ok) throw new Error("Failed to update action");
                return response.json();
            })
            .then(function (data) {
                oModel.setProperty("/booking", data);
                oModel.setProperty("/loading", false);
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                oCheckBox.setSelected(!bDone);
                MessageBox.error("Failed to update action");
            });
        },

        onDeleteAction: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext();
            var oAction = oContext.getObject();
            var that = this;

            MessageBox.confirm("Delete this action?", {
                title: "Delete",
                onClose: function (sAction) {
                    if (sAction === MessageBox.Action.OK) {
                        that._deleteAction(oAction.id);
                    }
                }
            });
        },

        _deleteAction: function (sActionId) {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            var oPayload = {
                slug: this._slug,
                bookingId: this._bookingId,
                actionId: sActionId
            };

            var that = this;
            
            fetch("/api/events/deleteEventBookingAction", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                if (!response.ok) throw new Error("Failed to delete action");
                return response.json();
            })
            .then(function (data) {
                oModel.setProperty("/booking", data);
                oModel.setProperty("/loading", false);
                MessageToast.show("Action deleted");
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error("Failed to delete action");
            });
        },

        onCancelBooking: function () {
            var that = this;
            var oModel = this.getView().getModel();
            var oBooking = oModel.getProperty("/booking");

            MessageBox.confirm(
                "Cancel this booking?",
                {
                    title: "Cancel Booking",
                    onClose: function (sAction) {
                        if (sAction === MessageBox.Action.OK) {
                            that._cancelBooking();
                        }
                    }
                }
            );
        },

        _cancelBooking: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            var oPayload = {
                slug: this._slug,
                bookingId: this._bookingId
            };

            var that = this;
            
            fetch("/api/events/cancelEventBooking", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                if (!response.ok) throw new Error("Failed to cancel booking");
                return response.json();
            })
            .then(function (data) {
                MessageToast.show("Booking cancelled");
                that._loadBooking();
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error("Failed to cancel booking");
            });
        },

        onDeleteBooking: function () {
            var that = this;

            MessageBox.confirm(
                "Permanently delete this booking?\n\nThis cannot be undone.",
                {
                    title: "Delete Booking",
                    emphasizedAction: MessageBox.Action.CANCEL,
                    onClose: function (sAction) {
                        if (sAction === MessageBox.Action.OK) {
                            that._deleteBooking();
                        }
                    }
                }
            );
        },

        _deleteBooking: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            var oPayload = {
                slug: this._slug,
                bookingId: this._bookingId
            };

            var that = this;
            
            fetch("/api/events/deleteEventBooking", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                if (!response.ok) throw new Error("Failed to delete booking");
                return response.json();
            })
            .then(function () {
                MessageToast.show("Booking deleted");
                window.location.href = "/manage/event/" + that._slug + "/bookings";
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error("Failed to delete booking");
            });
        }
    });
});

