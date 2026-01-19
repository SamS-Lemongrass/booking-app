sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function (Controller, MessageBox, MessageToast) {
    "use strict";

    return Controller.extend("lemongrass.booking.book.controller.DataRights", {
        
        onInit: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/email", "");
            oModel.setProperty("/loading", false);
            oModel.setProperty("/exportData", null);
            oModel.setProperty("/correction", {
                bookingId: "",
                name: "",
                company: "",
                jobTitle: "",
                phone: ""
            });
            oModel.setProperty("/deletion", {
                reason: ""
            });
        },

        onNavBack: function () {
            window.history.back();
        },

        _validateEmail: function () {
            var oModel = this.getView().getModel();
            var email = oModel.getProperty("/email");
            
            if (!email || !email.trim()) {
                MessageToast.show("Please enter your email address");
                return null;
            }
            
            var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                MessageToast.show("Please enter a valid email address");
                return null;
            }
            
            return email.trim();
        },

        /**
         * Export all personal data for the email
         */
        onExportData: function () {
            var email = this._validateEmail();
            if (!email) return;

            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);
            oModel.setProperty("/exportData", null);

            var that = this;

            fetch("/api/gdpr/requestDataExport", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: email })
            })
            .then(function (response) {
                if (!response.ok) {
                    return response.json().then(function(err) {
                        throw new Error(err.error?.message || "Export failed");
                    });
                }
                return response.json();
            })
            .then(function (data) {
                oModel.setProperty("/loading", false);
                
                // Format the export data for display
                var exportData = {
                    exportedAt: that._formatDateTime(data.exportedAt),
                    personalData: data.personalData || {},
                    bookings: data.bookings || [],
                    bookingCount: (data.bookings || []).length,
                    consents: data.consents || [],
                    raw: data // Keep raw data for download
                };
                
                oModel.setProperty("/exportData", exportData);
                
                if (exportData.bookings.length === 0) {
                    MessageToast.show("No data found for this email address");
                } else {
                    MessageToast.show("Data export complete");
                }
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error(error.message || "Failed to export data. Please try again.");
            });
        },

        /**
         * Download export as JSON file
         */
        onDownloadExport: function () {
            var oModel = this.getView().getModel();
            var exportData = oModel.getProperty("/exportData/raw");
            
            if (!exportData) {
                MessageToast.show("No data to download");
                return;
            }

            var dataStr = JSON.stringify(exportData, null, 2);
            var dataBlob = new Blob([dataStr], { type: "application/json" });
            var url = URL.createObjectURL(dataBlob);
            
            var a = document.createElement("a");
            a.href = url;
            a.download = "my-data-export-" + new Date().toISOString().split("T")[0] + ".json";
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
            MessageToast.show("Download started");
        },

        /**
         * Update personal information on a booking
         */
        onUpdateData: function () {
            var email = this._validateEmail();
            if (!email) return;

            var oModel = this.getView().getModel();
            var correction = oModel.getProperty("/correction");

            if (!correction.bookingId || !correction.bookingId.trim()) {
                MessageToast.show("Please enter a Booking ID");
                return;
            }

            oModel.setProperty("/loading", true);

            fetch("/api/gdpr/updateAttendeeInfo", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    bookingId: correction.bookingId.trim(),
                    email: email,
                    name: correction.name || undefined,
                    company: correction.company || undefined,
                    jobTitle: correction.jobTitle || undefined,
                    phone: correction.phone || undefined
                })
            })
            .then(function (response) {
                if (!response.ok) {
                    return response.json().then(function(err) {
                        throw new Error(err.error?.message || "Update failed");
                    });
                }
                return response.json();
            })
            .then(function () {
                oModel.setProperty("/loading", false);
                MessageBox.success("Your information has been updated successfully.");
                
                // Clear the form
                oModel.setProperty("/correction", {
                    bookingId: "",
                    name: "",
                    company: "",
                    jobTitle: "",
                    phone: ""
                });
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error(error.message || "Failed to update information.");
            });
        },

        /**
         * Withdraw marketing consent
         */
        onWithdrawConsent: function () {
            var email = this._validateEmail();
            if (!email) return;

            var oModel = this.getView().getModel();
            var that = this;

            MessageBox.confirm(
                "Are you sure you want to withdraw your marketing consent? You will no longer receive marketing communications from us.",
                {
                    title: "Withdraw Consent",
                    onClose: function (action) {
                        if (action === MessageBox.Action.OK) {
                            that._performWithdrawConsent(email);
                        }
                    }
                }
            );
        },

        _performWithdrawConsent: function (email) {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            fetch("/api/gdpr/withdrawConsent", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: email,
                    consentType: "marketing"
                })
            })
            .then(function (response) {
                if (!response.ok) {
                    return response.json().then(function(err) {
                        throw new Error(err.error?.message || "Failed to withdraw consent");
                    });
                }
                return response.json();
            })
            .then(function () {
                oModel.setProperty("/loading", false);
                MessageBox.success("Your marketing consent has been withdrawn successfully.");
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error(error.message || "Failed to withdraw consent.");
            });
        },

        /**
         * Request deletion of all personal data
         */
        onDeleteData: function () {
            var email = this._validateEmail();
            if (!email) return;

            var oModel = this.getView().getModel();
            var reason = oModel.getProperty("/deletion/reason");
            var that = this;

            MessageBox.warning(
                "This will permanently delete all your personal data and cancel any future bookings. This action cannot be undone.\n\nAre you absolutely sure?",
                {
                    title: "Delete All Data",
                    actions: [MessageBox.Action.DELETE, MessageBox.Action.CANCEL],
                    emphasizedAction: MessageBox.Action.CANCEL,
                    onClose: function (action) {
                        if (action === MessageBox.Action.DELETE) {
                            that._performDeleteData(email, reason);
                        }
                    }
                }
            );
        },

        _performDeleteData: function (email, reason) {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            fetch("/api/gdpr/requestDataDeletion", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    request: {
                        email: email,
                        reason: reason || "User requested deletion"
                    }
                })
            })
            .then(function (response) {
                if (!response.ok) {
                    return response.json().then(function(err) {
                        throw new Error(err.error?.message || "Deletion failed");
                    });
                }
                return response.json();
            })
            .then(function (data) {
                oModel.setProperty("/loading", false);
                oModel.setProperty("/exportData", null);
                oModel.setProperty("/deletion/reason", "");
                
                MessageBox.success(
                    data.message || "Your data has been deleted.",
                    {
                        title: "Data Deleted",
                        details: "Request ID: " + data.requestId + "\nBookings affected: " + data.bookingsDeleted
                    }
                );
            })
            .catch(function (error) {
                oModel.setProperty("/loading", false);
                MessageBox.error(error.message || "Failed to delete data.");
            });
        },

        _formatDateTime: function (isoString) {
            if (!isoString) return "";
            try {
                var date = new Date(isoString);
                return date.toLocaleString('en-GB', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                });
            } catch (e) {
                return isoString;
            }
        }
    });
});
