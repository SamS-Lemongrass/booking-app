sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function (Controller, MessageBox, MessageToast) {
    "use strict";

    return Controller.extend("lemongrass.booking.manage.controller.BookingDetail", {
        
        formatTimestamp: function (sTimestamp) {
            if (!sTimestamp) return "";
            try {
                var oDate = new Date(sTimestamp);
                return oDate.toLocaleDateString() + " " + oDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
            } catch (e) {
                return sTimestamp;
            }
        },

        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("bookingDetail").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            this._hostId = this.getOwnerComponent().getHostId();
            this._bookingId = oEvent.getParameter("arguments").bookingId;
            
            var oModel = this.getView().getModel();
            oModel.setProperty("/newAction", "");
            oModel.setProperty("/newWho", "");
            oModel.setProperty("/notesChanged", false);
            
            this._loadBookingDetail();
        },

        _loadBookingDetail: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            var sUrl = "/api/host/getBookingDetail(hostId='" + encodeURIComponent(this._hostId) + 
                       "',bookingId='" + encodeURIComponent(this._bookingId) + "')";

            var that = this;
            
            fetch(sUrl)
                .then(function (response) {
                    if (!response.ok) throw new Error("Failed to load booking");
                    return response.json();
                })
                .then(function (data) {
                    // Sort actions by date (newest first)
                    if (data.actions) {
                        data.actions.sort(function(a, b) {
                            return new Date(b.createdAt) - new Date(a.createdAt);
                        });
                    }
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
            window.location.href = "/manage/bookings";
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
                hostId: this._hostId,
                bookingId: this._bookingId,
                notes: sNotes
            };

            var that = this;
            
            fetch("/api/host/updateBookingNotes", {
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
                MessageToast.show("Please enter who did this");
                return;
            }

            oModel.setProperty("/loading", true);

            var oPayload = {
                hostId: this._hostId,
                bookingId: this._bookingId,
                action: sAction.trim(),
                who: sWho.trim()
            };

            var that = this;
            
            fetch("/api/host/addBookingAction", {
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
                // Keep the "who" field populated for convenience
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
                hostId: this._hostId,
                bookingId: this._bookingId,
                actionId: oAction.id,
                done: bDone
            };

            var that = this;
            
            fetch("/api/host/toggleBookingAction", {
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
                // Revert checkbox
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
                hostId: this._hostId,
                bookingId: this._bookingId,
                actionId: sActionId
            };

            var that = this;
            
            fetch("/api/host/deleteBookingAction", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oPayload)
            })
            .then(function (response) {
                if (!response.ok) throw new Error("Failed to delete action");
                return response.json();
            })
            .then(function (data) {
                if (data.actions) {
                    data.actions.sort(function(a, b) {
                        return new Date(b.createdAt) - new Date(a.createdAt);
                    });
                }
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
                hostId: this._hostId,
                bookingId: this._bookingId
            };

            var that = this;
            
            fetch("/api/host/cancelBooking", {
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
                that._loadBookingDetail();
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error("Failed to cancel booking");
            });
        }
    });
});
