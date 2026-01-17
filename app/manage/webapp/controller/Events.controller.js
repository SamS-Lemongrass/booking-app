sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox"
], function (Controller, MessageBox) {
    "use strict";

    return Controller.extend("lemongrass.booking.manage.controller.Events", {
        
        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("events").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this._loadEvents();
        },

        _loadEvents: function () {
            var oModel = this.getView().getModel();
            oModel.setProperty("/loading", true);

            var that = this;
            
            fetch("/api/events/getEvents()")
                .then(function (response) {
                    if (!response.ok) throw new Error("Failed to load events");
                    return response.json();
                })
                .then(function (data) {
                    var events = data.value || data || [];
                    oModel.setProperty("/events", events);
                    oModel.setProperty("/loading", false);
                })
                .catch(function (error) {
                    oModel.setProperty("/events", []);
                    oModel.setProperty("/loading", false);
                    MessageBox.error("Failed to load events");
                });
        },

        onCreateEvent: function () {
            window.location.href = "/manage/event/new";
        },

        onEventPress: function (oEvent) {
            var oItem = oEvent.getSource();
            var oContext = oItem.getBindingContext();
            var oEventData = oContext.getObject();
            
            window.location.href = "/manage/event/" + oEventData.slug;
        }
    });
});

