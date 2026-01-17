const storage = require('./lib/storage-adapter');
const { DateTime } = require('luxon');

module.exports = function (srv) {

  /**
   * GET /api/host/getProfile?hostId=xxx
   * Get host profile
   */
  srv.on('getProfile', async (req) => {
    const { hostId } = req.data;
    
    if (!hostId) {
      req.error(400, 'Host ID is required');
      return;
    }

    const profile = await storage.getHostProfile(hostId);
    if (!profile) {
      req.error(404, 'Host not found');
      return;
    }

    // Get the host token for sharing
    const hostToken = await storage.getHostToken(hostId);

    return {
      hostId: profile.hostId,
      displayName: profile.displayName,
      title: profile.title || null,
      email: profile.email || null,
      location: profile.location || null,
      meetingUrl: profile.meetingUrl || null,
      description: profile.description || null,
      hostToken: hostToken || null
    };
  });

  /**
   * POST /api/host/updateProfile
   * Update host profile
   */
  srv.on('updateProfile', async (req) => {
    const { hostId, profile } = req.data;

    if (!hostId) {
      req.error(400, 'Host ID is required');
      return;
    }

    // Load existing profile
    const existingProfile = await storage.getHostProfile(hostId);
    if (!existingProfile) {
      req.error(404, 'Host not found');
      return;
    }

    // Merge updates
    const updatedProfile = {
      ...existingProfile,
      displayName: profile.displayName ?? existingProfile.displayName,
      title: profile.title ?? existingProfile.title,
      email: profile.email ?? existingProfile.email,
      location: profile.location ?? existingProfile.location,
      meetingUrl: profile.meetingUrl ?? existingProfile.meetingUrl,
      description: profile.description ?? existingProfile.description
    };

    await storage.saveHostProfile(hostId, updatedProfile);

    const hostToken = await storage.getHostToken(hostId);

    return {
      hostId: updatedProfile.hostId,
      displayName: updatedProfile.displayName,
      title: updatedProfile.title || null,
      email: updatedProfile.email || null,
      location: updatedProfile.location || null,
      meetingUrl: updatedProfile.meetingUrl || null,
      description: updatedProfile.description || null,
      hostToken: hostToken || null
    };
  });

  /**
   * GET /api/host/getAvailability?hostId=xxx
   * Get host availability configuration
   */
  srv.on('getAvailability', async (req) => {
    const { hostId } = req.data;

    if (!hostId) {
      req.error(400, 'Host ID is required');
      return;
    }

    const availability = await storage.getHostAvailability(hostId);
    if (!availability) {
      // Return default availability if none configured
      return {
        timezone: 'Europe/London',
        slotDurationMins: 30,
        bufferMins: 0,
        eventStartDate: null,
        eventEndDate: null,
        weeklyWindows: [],
        dateOverrides: []
      };
    }

    return {
      timezone: availability.timezone,
      slotDurationMins: availability.slotDurationMins,
      bufferMins: availability.bufferMins || 0,
      eventStartDate: availability.eventStartDate || null,
      eventEndDate: availability.eventEndDate || null,
      weeklyWindows: availability.weeklyWindows || [],
      dateOverrides: availability.dateOverrides || []
    };
  });

  /**
   * POST /api/host/updateAvailability
   * Update host availability configuration
   */
  srv.on('updateAvailability', async (req) => {
    const { hostId, availability } = req.data;

    if (!hostId) {
      req.error(400, 'Host ID is required');
      return;
    }

    // Validate host exists
    const profile = await storage.getHostProfile(hostId);
    if (!profile) {
      req.error(404, 'Host not found');
      return;
    }

    // Validate availability data
    if (!availability.timezone) {
      req.error(400, 'Timezone is required');
      return;
    }
    if (!availability.slotDurationMins || availability.slotDurationMins < 5) {
      req.error(400, 'Slot duration must be at least 5 minutes');
      return;
    }

    const availabilityData = {
      timezone: availability.timezone,
      slotDurationMins: availability.slotDurationMins,
      bufferMins: availability.bufferMins || 0,
      eventStartDate: availability.eventStartDate || null,
      eventEndDate: availability.eventEndDate || null,
      weeklyWindows: availability.weeklyWindows || [],
      dateOverrides: availability.dateOverrides || []
    };

    await storage.saveHostAvailability(hostId, availabilityData);

    return availabilityData;
  });

  /**
   * GET /api/host/getBookings?hostId=xxx&fromDate=&toDate=&status=
   * Get host bookings with optional filters
   */
  srv.on('getBookings', async (req) => {
    const { hostId, fromDate, toDate, status } = req.data;

    if (!hostId) {
      req.error(400, 'Host ID is required');
      return;
    }

    // Validate host exists
    const profile = await storage.getHostProfile(hostId);
    if (!profile) {
      req.error(404, 'Host not found');
      return;
    }

    const bookings = await storage.getHostBookings(hostId, {
      fromDate: fromDate || null,
      toDate: toDate || null,
      status: status || null
    });

    return bookings.map(b => ({
      bookingId: b.bookingId,
      hostId: b.hostId,
      date: b.date,
      startTime: b.startTime,
      endTime: b.endTime,
      timezone: b.timezone,
      attendee: b.attendee,
      status: b.status,
      createdAt: b.createdAt
    }));
  });

  /**
   * GET /api/host/getBookingStats?hostId=xxx
   * Get booking statistics for host
   */
  srv.on('getBookingStats', async (req) => {
    const { hostId } = req.data;

    if (!hostId) {
      req.error(400, 'Host ID is required');
      return;
    }

    const allBookings = await storage.getHostBookings(hostId);
    const today = DateTime.now().toISODate();

    const stats = {
      total: allBookings.length,
      confirmed: allBookings.filter(b => b.status === 'CONFIRMED').length,
      cancelled: allBookings.filter(b => b.status === 'CANCELLED').length,
      upcoming: allBookings.filter(b => b.status === 'CONFIRMED' && b.date >= today).length
    };

    return stats;
  });

  /**
   * POST /api/host/cancelBooking
   * Cancel a booking
   */
  srv.on('cancelBooking', async (req) => {
    const { hostId, bookingId } = req.data;

    if (!hostId || !bookingId) {
      req.error(400, 'Host ID and Booking ID are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking) {
      req.error(404, 'Booking not found');
      return;
    }

    // Verify booking belongs to this host
    if (booking.hostId !== hostId) {
      req.error(403, 'Booking does not belong to this host');
      return;
    }

    // Update booking status
    booking.status = 'CANCELLED';
    booking.cancelledAt = new Date().toISOString();

    await storage.updateBooking(booking);

    // Try to send cancellation email
    try {
      const emailService = require('./lib/email-service');
      const profile = await storage.getHostProfile(hostId);
      await emailService.sendCancellationNotification(booking, profile);
    } catch (emailError) {
      console.warn('Failed to send cancellation email:', emailError.message);
    }

    return {
      bookingId: booking.bookingId,
      hostId: booking.hostId,
      date: booking.date,
      startTime: booking.startTime,
      endTime: booking.endTime,
      timezone: booking.timezone,
      attendee: booking.attendee,
      status: booking.status,
      createdAt: booking.createdAt
    };
  });

  /**
   * POST /api/host/deleteBooking
   * Permanently delete a booking
   */
  srv.on('deleteBooking', async (req) => {
    const { hostId, bookingId } = req.data;

    if (!hostId || !bookingId) {
      req.error(400, 'Host ID and Booking ID are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking) {
      req.error(404, 'Booking not found');
      return;
    }

    // Verify booking belongs to this host
    if (booking.hostId !== hostId) {
      req.error(403, 'Booking does not belong to this host');
      return;
    }

    // Delete the booking
    const deleted = await storage.deleteBooking(bookingId);
    
    return deleted;
  });

  /**
   * Helper to return booking detail response
   */
  function bookingDetailResponse(booking) {
    return {
      bookingId: booking.bookingId,
      hostId: booking.hostId,
      date: booking.date,
      startTime: booking.startTime,
      endTime: booking.endTime,
      timezone: booking.timezone,
      attendee: booking.attendee,
      status: booking.status,
      createdAt: booking.createdAt,
      freeformNotes: booking.freeformNotes || '',
      actions: booking.actions || []
    };
  }

  /**
   * GET /api/host/getBookingDetail
   * Get full booking details including notes and actions
   */
  srv.on('getBookingDetail', async (req) => {
    const { hostId, bookingId } = req.data;

    if (!hostId || !bookingId) {
      req.error(400, 'Host ID and Booking ID are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking) {
      req.error(404, 'Booking not found');
      return;
    }

    if (booking.hostId !== hostId) {
      req.error(403, 'Booking does not belong to this host');
      return;
    }

    return bookingDetailResponse(booking);
  });

  /**
   * POST /api/host/updateBookingNotes
   * Update freeform notes on a booking
   */
  srv.on('updateBookingNotes', async (req) => {
    const { hostId, bookingId, notes } = req.data;

    if (!hostId || !bookingId) {
      req.error(400, 'Host ID and Booking ID are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking) {
      req.error(404, 'Booking not found');
      return;
    }

    if (booking.hostId !== hostId) {
      req.error(403, 'Booking does not belong to this host');
      return;
    }

    // Update freeform notes
    booking.freeformNotes = notes || '';

    // Save updated booking
    await storage.updateBooking(booking);

    return bookingDetailResponse(booking);
  });

  /**
   * POST /api/host/addBookingAction
   * Record an action taken on a booking
   */
  srv.on('addBookingAction', async (req) => {
    const { hostId, bookingId, action, who } = req.data;

    if (!hostId || !bookingId || !action || !who) {
      req.error(400, 'Host ID, Booking ID, action, and who are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking) {
      req.error(404, 'Booking not found');
      return;
    }

    if (booking.hostId !== hostId) {
      req.error(403, 'Booking does not belong to this host');
      return;
    }

    // Initialize actions array if not exists
    if (!booking.actions) {
      booking.actions = [];
    }

    // Add the new action
    const newAction = {
      id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
      action: action,
      who: who,
      done: false
    };
    booking.actions.push(newAction);

    // Save updated booking
    await storage.updateBooking(booking);

    return bookingDetailResponse(booking);
  });

  /**
   * POST /api/host/toggleBookingAction
   * Toggle an action's done status
   */
  srv.on('toggleBookingAction', async (req) => {
    const { hostId, bookingId, actionId, done } = req.data;

    if (!hostId || !bookingId || !actionId) {
      req.error(400, 'Host ID, Booking ID, and Action ID are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking) {
      req.error(404, 'Booking not found');
      return;
    }

    if (booking.hostId !== hostId) {
      req.error(403, 'Booking does not belong to this host');
      return;
    }

    // Find and update the action
    if (booking.actions) {
      const action = booking.actions.find(a => a.id === actionId);
      if (action) {
        action.done = done;
      }
    }

    // Save updated booking
    await storage.updateBooking(booking);

    return bookingDetailResponse(booking);
  });

  /**
   * POST /api/host/deleteBookingAction
   * Delete an action from a booking
   */
  srv.on('deleteBookingAction', async (req) => {
    const { hostId, bookingId, actionId } = req.data;

    if (!hostId || !bookingId || !actionId) {
      req.error(400, 'Host ID, Booking ID, and Action ID are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking) {
      req.error(404, 'Booking not found');
      return;
    }

    if (booking.hostId !== hostId) {
      req.error(403, 'Booking does not belong to this host');
      return;
    }

    // Remove the action
    if (booking.actions) {
      booking.actions = booking.actions.filter(a => a.id !== actionId);
    }

    // Save updated booking
    await storage.updateBooking(booking);

    return bookingDetailResponse(booking);
  });
};

