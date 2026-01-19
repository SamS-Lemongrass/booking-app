const storage = require('./lib/storage-adapter');

module.exports = function (srv) {

  /**
   * Helper to format booking response
   */
  function bookingResponse(booking) {
    return {
      bookingId: booking.bookingId,
      eventSlug: booking.eventSlug,
      date: booking.date,
      startTime: booking.startTime,
      endTime: booking.endTime,
      attendee: booking.attendee,
      status: booking.status,
      createdAt: booking.createdAt,
      freeformNotes: booking.freeformNotes || '',
      actions: booking.actions || []
    };
  }

  // ==================== Event CRUD ====================

  /**
   * GET /api/events/getEvents
   * List all events with booking counts
   */
  srv.on('getEvents', async (req) => {
    const events = await storage.listEvents();
    
    const summaries = [];
    for (const event of events) {
      const stats = await storage.countEventBookings(event.slug);
      summaries.push({
        slug: event.slug,
        name: event.name,
        location: event.location || '',
        startDate: event.startDate,
        endDate: event.endDate,
        bookingCount: stats.confirmed
      });
    }
    
    return summaries;
  });

  /**
   * GET /api/events/getEvent
   * Get event configuration
   */
  srv.on('getEvent', async (req) => {
    const { slug } = req.data;
    
    if (!slug) {
      req.error(400, 'Event slug is required');
      return;
    }

    const event = await storage.getEvent(slug);
    if (!event) {
      req.error(404, 'Event not found');
      return;
    }

    return event;
  });

  /**
   * POST /api/events/createEvent
   * Create a new event
   */
  srv.on('createEvent', async (req) => {
    const { event } = req.data;
    
    if (!event || !event.slug || !event.name) {
      req.error(400, 'Event slug and name are required');
      return;
    }

    // Check if slug already exists
    const existing = await storage.getEvent(event.slug);
    if (existing) {
      req.error(409, 'Event with this slug already exists');
      return;
    }

    // Validate slug format (URL-safe)
    if (!/^[a-z0-9-]+$/.test(event.slug)) {
      req.error(400, 'Slug must contain only lowercase letters, numbers, and hyphens');
      return;
    }

    const eventConfig = {
      slug: event.slug,
      name: event.name,
      location: event.location || '',
      startDate: event.startDate,
      endDate: event.endDate,
      timezone: event.timezone || 'Europe/London',
      slotDurationMins: event.slotDurationMins || 15,
      dailyWindows: event.dailyWindows || [{ startTime: '09:00', endTime: '17:00' }],
      dateWindows: event.dateWindows || []
    };

    await storage.saveEvent(event.slug, eventConfig);

    return eventConfig;
  });

  /**
   * POST /api/events/updateEvent
   * Update an existing event
   */
  srv.on('updateEvent', async (req) => {
    const { slug, event } = req.data;
    
    if (!slug) {
      req.error(400, 'Event slug is required');
      return;
    }

    const existing = await storage.getEvent(slug);
    if (!existing) {
      req.error(404, 'Event not found');
      return;
    }

    const updatedConfig = {
      slug: slug, // Cannot change slug
      name: event.name || existing.name,
      location: event.location ?? existing.location,
      startDate: event.startDate || existing.startDate,
      endDate: event.endDate || existing.endDate,
      timezone: event.timezone || existing.timezone,
      slotDurationMins: event.slotDurationMins || existing.slotDurationMins,
      dailyWindows: event.dailyWindows || existing.dailyWindows,
      dateWindows: event.dateWindows ?? existing.dateWindows ?? []
    };

    await storage.saveEvent(slug, updatedConfig);

    return updatedConfig;
  });

  /**
   * POST /api/events/deleteEvent
   * Delete an event
   */
  srv.on('deleteEvent', async (req) => {
    const { slug } = req.data;
    
    if (!slug) {
      req.error(400, 'Event slug is required');
      return;
    }

    const deleted = await storage.deleteEvent(slug);
    return deleted;
  });

  // ==================== Event Bookings ====================

  /**
   * GET /api/events/getEventBookings
   * Get bookings for an event
   */
  srv.on('getEventBookings', async (req) => {
    const { slug, fromDate, toDate, status } = req.data;
    
    if (!slug) {
      req.error(400, 'Event slug is required');
      return;
    }

    const bookings = await storage.getEventBookings(slug, {
      fromDate: fromDate || null,
      toDate: toDate || null,
      status: status || null
    });

    return bookings.map(bookingResponse);
  });

  /**
   * GET /api/events/getEventBooking
   * Get a single booking
   */
  srv.on('getEventBooking', async (req) => {
    const { slug, bookingId } = req.data;
    
    if (!slug || !bookingId) {
      req.error(400, 'Event slug and booking ID are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking || booking.eventSlug !== slug) {
      req.error(404, 'Booking not found');
      return;
    }

    return bookingResponse(booking);
  });

  /**
   * GET /api/events/getEventBookingStats
   * Get booking statistics for an event
   */
  srv.on('getEventBookingStats', async (req) => {
    const { slug } = req.data;
    
    if (!slug) {
      req.error(400, 'Event slug is required');
      return;
    }

    return await storage.countEventBookings(slug);
  });

  /**
   * POST /api/events/updateEventBookingNotes
   * Update notes on a booking
   */
  srv.on('updateEventBookingNotes', async (req) => {
    const { slug, bookingId, notes } = req.data;
    
    if (!slug || !bookingId) {
      req.error(400, 'Event slug and booking ID are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking || booking.eventSlug !== slug) {
      req.error(404, 'Booking not found');
      return;
    }

    booking.freeformNotes = notes || '';
    await storage.saveEventBooking(slug, booking);

    return bookingResponse(booking);
  });

  /**
   * POST /api/events/addEventBookingAction
   * Add an action to a booking
   */
  srv.on('addEventBookingAction', async (req) => {
    const { slug, bookingId, action, who } = req.data;
    
    if (!slug || !bookingId || !action || !who) {
      req.error(400, 'Event slug, booking ID, action, and who are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking || booking.eventSlug !== slug) {
      req.error(404, 'Booking not found');
      return;
    }

    if (!booking.actions) {
      booking.actions = [];
    }

    booking.actions.push({
      id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
      action: action,
      who: who,
      done: false
    });

    await storage.saveEventBooking(slug, booking);

    return bookingResponse(booking);
  });

  /**
   * POST /api/events/toggleEventBookingAction
   * Toggle action done status
   */
  srv.on('toggleEventBookingAction', async (req) => {
    const { slug, bookingId, actionId, done } = req.data;
    
    if (!slug || !bookingId || !actionId) {
      req.error(400, 'Event slug, booking ID, and action ID are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking || booking.eventSlug !== slug) {
      req.error(404, 'Booking not found');
      return;
    }

    if (booking.actions) {
      const action = booking.actions.find(a => a.id === actionId);
      if (action) {
        action.done = done;
      }
    }

    await storage.saveEventBooking(slug, booking);

    return bookingResponse(booking);
  });

  /**
   * POST /api/events/deleteEventBookingAction
   * Delete an action from a booking
   */
  srv.on('deleteEventBookingAction', async (req) => {
    const { slug, bookingId, actionId } = req.data;
    
    if (!slug || !bookingId || !actionId) {
      req.error(400, 'Event slug, booking ID, and action ID are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking || booking.eventSlug !== slug) {
      req.error(404, 'Booking not found');
      return;
    }

    if (booking.actions) {
      booking.actions = booking.actions.filter(a => a.id !== actionId);
    }

    await storage.saveEventBooking(slug, booking);

    return bookingResponse(booking);
  });

  /**
   * POST /api/events/cancelEventBooking
   * Cancel a booking
   */
  srv.on('cancelEventBooking', async (req) => {
    const { slug, bookingId } = req.data;
    
    if (!slug || !bookingId) {
      req.error(400, 'Event slug and booking ID are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking || booking.eventSlug !== slug) {
      req.error(404, 'Booking not found');
      return;
    }

    booking.status = 'CANCELLED';
    booking.cancelledAt = new Date().toISOString();

    await storage.saveEventBooking(slug, booking);

    return bookingResponse(booking);
  });

  /**
   * POST /api/events/deleteEventBooking
   * Permanently delete a booking
   */
  srv.on('deleteEventBooking', async (req) => {
    const { slug, bookingId } = req.data;
    
    if (!slug || !bookingId) {
      req.error(400, 'Event slug and booking ID are required');
      return;
    }

    const deleted = await storage.deleteEventBooking(slug, bookingId);
    return deleted;
  });
};

