const { v4: uuidv4 } = require('uuid');
const storage = require('./lib/storage-adapter');
const { DateTime } = require('luxon');

module.exports = function (srv) {

  /**
   * GET /api/public/getEvent?eventSlug=xxx
   * Get event info for booking page
   */
  srv.on('getEvent', async (req) => {
    const { eventSlug } = req.data;
    
    if (!eventSlug) {
      req.error(400, 'Event slug is required');
      return;
    }

    const event = await storage.getEvent(eventSlug);
    if (!event) {
      req.error(404, 'Event not found');
      return;
    }

    return {
      slug: event.slug,
      name: event.name,
      location: event.location || '',
      startDate: event.startDate,
      endDate: event.endDate,
      timezone: event.timezone || 'Europe/London',
      slotDurationMins: event.slotDurationMins || 15
    };
  });

  /**
   * GET /api/public/getEventSlots?eventSlug=xxx
   * Get all slots for an event (for week grid view)
   */
  srv.on('getEventSlots', async (req) => {
    const { eventSlug } = req.data;
    
    if (!eventSlug) {
      req.error(400, 'Event slug is required');
      return;
    }

    const event = await storage.getEvent(eventSlug);
    if (!event) {
      req.error(404, 'Event not found');
      return;
    }

    const slots = await generateAllEventSlots(event);

    return {
      event: {
        slug: event.slug,
        name: event.name,
        location: event.location || '',
        startDate: event.startDate,
        endDate: event.endDate,
        timezone: event.timezone || 'Europe/London',
        slotDurationMins: event.slotDurationMins || 15
      },
      slots: slots
    };
  });

  /**
   * GET /api/public/getDateSlots?eventSlug=xxx&date=YYYY-MM-DD
   * Get slots for a specific date
   */
  srv.on('getDateSlots', async (req) => {
    const { eventSlug, date } = req.data;
    
    if (!eventSlug || !date) {
      req.error(400, 'Event slug and date are required');
      return;
    }

    const event = await storage.getEvent(eventSlug);
    if (!event) {
      req.error(404, 'Event not found');
      return;
    }

    const slots = await generateDaySlots(event, date);

    return {
      date: date,
      timezone: event.timezone || 'Europe/London',
      slots: slots
    };
  });

  /**
   * POST /api/public/createBooking
   * Create a new booking for an event
   */
  srv.on('createBooking', async (req) => {
    const { eventSlug, booking } = req.data;

    if (!eventSlug) {
      req.error(400, 'Event slug is required');
      return;
    }
    if (!booking) {
      req.error(400, 'Booking data is required');
      return;
    }

    const { date, startTime, attendee, consent } = booking;

    if (!date || !startTime || !attendee?.name || !attendee?.email) {
      req.error(400, 'Missing required fields: date, startTime, attendee.name, attendee.email');
      return;
    }

    // GDPR: Require privacy policy acceptance
    if (!consent?.privacyPolicyAccepted) {
      req.error(400, 'You must accept the privacy policy to make a booking');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(attendee.email)) {
      req.error(400, 'Invalid email format');
      return;
    }

    const event = await storage.getEvent(eventSlug);
    if (!event) {
      req.error(404, 'Event not found');
      return;
    }

    // Calculate end time
    const endTime = calculateEndTime(startTime, event.slotDurationMins || 15);

    // Check if slot is still available
    const isAvailable = await isSlotAvailable(eventSlug, date, startTime);
    if (!isAvailable) {
      req.error(409, 'Slot is no longer available');
      return;
    }

    const bookingId = uuidv4();
    const now = new Date().toISOString();

    // Get privacy policy version
    const PRIVACY_POLICY_VERSION = '1.0.0';

    const bookingRecord = {
      bookingId,
      eventSlug,
      date,
      startTime,
      endTime,
      timezone: event.timezone || 'Europe/London',
      attendee: {
        name: attendee.name,
        email: attendee.email,
        company: attendee.company || null,
        jobTitle: attendee.jobTitle || null,
        phone: attendee.phone || null,
        areasOfInterest: attendee.areasOfInterest || [],
        notes: attendee.notes || null
      },
      // GDPR consent tracking
      consent: {
        privacyPolicyAccepted: true,
        privacyPolicyVersion: consent.privacyPolicyVersion || PRIVACY_POLICY_VERSION,
        marketingConsent: consent.marketingConsent || false,
        consentTimestamp: now
      },
      status: 'CONFIRMED',
      createdAt: now
    };

    await storage.saveEventBooking(eventSlug, bookingRecord);

    // Record consent in GDPR audit log
    try {
      const emailKey = attendee.email.toLowerCase().replace(/[^a-z0-9]/gi, '_');
      await storage.writeJSON(`gdpr/consents/${emailKey}/${bookingId}-booking.json`, {
        id: bookingId + '-booking',
        email: attendee.email.toLowerCase(),
        consentType: 'booking',
        consentGiven: true,
        consentVersion: PRIVACY_POLICY_VERSION,
        timestamp: now,
        bookingId: bookingId
      });

      if (consent.marketingConsent) {
        await storage.writeJSON(`gdpr/consents/${emailKey}/${bookingId}-marketing.json`, {
          id: bookingId + '-marketing',
          email: attendee.email.toLowerCase(),
          consentType: 'marketing',
          consentGiven: true,
          consentVersion: PRIVACY_POLICY_VERSION,
          timestamp: now,
          bookingId: bookingId
        });
      }
    } catch (consentError) {
      console.warn('Failed to record consent audit log:', consentError.message);
    }

    // Try to send confirmation email
    try {
      const emailService = require('./lib/email-service');
      await emailService.sendEventBookingConfirmation(bookingRecord, event);
    } catch (emailError) {
      console.warn('Failed to send confirmation email:', emailError.message);
    }

    return {
      bookingId,
      status: 'CONFIRMED',
      date,
      startTime,
      endTime,
      timezone: event.timezone || 'Europe/London',
      eventName: event.name,
      location: event.location || '',
      confirmationUrl: `/book/${eventSlug}/confirm/${bookingId}`,
      icsUrl: `/api/public/getBookingIcs?bookingId=${bookingId}`
    };
  });

  /**
   * GET /api/public/getBooking?bookingId=xxx
   * Get booking details
   */
  srv.on('getBooking', async (req) => {
    const { bookingId } = req.data;

    if (!bookingId) {
      req.error(400, 'Booking ID is required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking) {
      req.error(404, 'Booking not found');
      return;
    }

    // Get event info
    const event = booking.eventSlug ? await storage.getEvent(booking.eventSlug) : null;

    return {
      bookingId: booking.bookingId,
      eventSlug: booking.eventSlug || null,
      eventName: event?.name || 'Booking',
      date: booking.date,
      startTime: booking.startTime,
      endTime: booking.endTime,
      timezone: booking.timezone,
      attendee: booking.attendee,
      status: booking.status,
      location: event?.location || null,
      createdAt: booking.createdAt
    };
  });

  // ==================== Helper Functions ====================

  /**
   * Generate all slots for an event across all days
   */
  async function generateAllEventSlots(event) {
    const slots = [];
    const startDate = DateTime.fromISO(event.startDate);
    const endDate = DateTime.fromISO(event.endDate);
    
    let currentDate = startDate;
    while (currentDate <= endDate) {
      const dateStr = currentDate.toISODate();
      const daySlots = await generateDaySlots(event, dateStr);
      slots.push(...daySlots);
      currentDate = currentDate.plus({ days: 1 });
    }
    
    return slots;
  }

  /**
   * Generate slots for a single day
   */
  async function generateDaySlots(event, dateStr) {
    const slots = [];
    const slotDuration = event.slotDurationMins || 15;
    
    // Check for date-specific windows first, fall back to dailyWindows
    let windows = null;
    
    if (event.dateWindows && Array.isArray(event.dateWindows)) {
      const dateConfig = event.dateWindows.find(dw => dw.date === dateStr);
      if (dateConfig && dateConfig.windows && dateConfig.windows.length > 0) {
        windows = dateConfig.windows;
      }
    }
    
    // Fall back to daily windows if no date-specific windows
    if (!windows) {
      windows = event.dailyWindows || [{ startTime: '09:00', endTime: '17:00' }];
    }
    
    // Get existing bookings for this date
    const existingBookings = await storage.getEventBookingsForDate(event.slug, dateStr);
    const bookedTimes = new Set(
      existingBookings
        .filter(b => b.status === 'CONFIRMED')
        .map(b => b.startTime)
    );
    
    // Generate slots for each window
    for (const window of windows) {
      let currentTime = parseTime(window.startTime);
      const endTime = parseTime(window.endTime);
      
      while (currentTime + slotDuration <= endTime) {
        const startTimeStr = formatTime(currentTime);
        const endTimeStr = formatTime(currentTime + slotDuration);
        
        slots.push({
          date: dateStr,
          startTime: startTimeStr,
          endTime: endTimeStr,
          available: !bookedTimes.has(startTimeStr)
        });
        
        currentTime += slotDuration;
      }
    }
    
    return slots;
  }

  /**
   * Check if a slot is available
   */
  async function isSlotAvailable(eventSlug, date, startTime) {
    const bookings = await storage.getEventBookingsForDate(eventSlug, date);
    const booked = bookings.some(b => 
      b.status === 'CONFIRMED' && b.startTime === startTime
    );
    return !booked;
  }

  /**
   * Parse time string to minutes since midnight
   */
  function parseTime(timeStr) {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  }

  /**
   * Format minutes since midnight to time string
   */
  function formatTime(minutes) {
    const hours = Math.floor(minutes / 60) % 24;
    const mins = minutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }
};

/**
 * Calculate end time given start time and duration
 */
function calculateEndTime(startTime, durationMins) {
  const [hours, minutes] = startTime.split(':').map(Number);
  const totalMins = hours * 60 + minutes + durationMins;
  const endHours = Math.floor(totalMins / 60) % 24;
  const endMins = totalMins % 60;
  return `${String(endHours).padStart(2, '0')}:${String(endMins).padStart(2, '0')}`;
}
