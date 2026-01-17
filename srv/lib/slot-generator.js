const { DateTime } = require('luxon');
const storage = require('./storage-adapter');

/**
 * Slot Generator
 * Generates available time slots based on host availability configuration
 */
class SlotGenerator {
  /**
   * Generate available slots for a host on a specific date
   * @param {string} hostId - Host ID
   * @param {string} date - Date in YYYY-MM-DD format
   * @returns {object} Available slots with metadata
   */
  async getAvailableSlots(hostId, date) {
    // Load availability configuration
    const availability = await storage.getHostAvailability(hostId);
    if (!availability) {
      throw new Error(`No availability configuration found for host: ${hostId}`);
    }

    const {
      timezone,
      slotDurationMins,
      bufferMins = 0,
      eventStartDate,
      eventEndDate,
      weeklyWindows,
      dateOverrides = []
    } = availability;

    // Parse the requested date in host timezone
    const requestedDate = DateTime.fromISO(date, { zone: timezone });
    
    // Check if date is within event range
    if (eventStartDate && date < eventStartDate) {
      return { date, timezone, slots: [], message: 'Date is before event start' };
    }
    if (eventEndDate && date > eventEndDate) {
      return { date, timezone, slots: [], message: 'Date is after event end' };
    }

    // Check if date is in the past
    const now = DateTime.now().setZone(timezone);
    if (requestedDate.startOf('day') < now.startOf('day')) {
      return { date, timezone, slots: [], message: 'Date is in the past' };
    }

    // Get windows for this date
    const windows = this.getWindowsForDate(requestedDate, weeklyWindows, dateOverrides);
    if (windows.length === 0) {
      return { date, timezone, slots: [], message: 'No availability configured for this day' };
    }

    // Generate candidate slots from windows
    const candidateSlots = this.generateCandidateSlots(
      requestedDate,
      windows,
      slotDurationMins,
      bufferMins,
      timezone
    );

    // Filter out slots in the past (for today)
    const isToday = requestedDate.hasSame(now, 'day');
    let availableSlots = candidateSlots;
    if (isToday) {
      const currentTime = now.toFormat('HH:mm');
      availableSlots = candidateSlots.filter(slot => slot.startTime > currentTime);
    }

    // Load existing bookings and remove booked slots
    const existingBookings = await storage.getHostBookingsForDate(hostId, date);
    const confirmedBookings = existingBookings.filter(b => b.status === 'CONFIRMED');
    
    availableSlots = this.removeBookedSlots(availableSlots, confirmedBookings, bufferMins);

    return {
      date,
      timezone,
      slots: availableSlots
    };
  }

  /**
   * Get applicable windows for a specific date
   */
  getWindowsForDate(dateTime, weeklyWindows, dateOverrides) {
    const dateStr = dateTime.toISODate();
    
    // Check for date override first
    const override = dateOverrides.find(o => o.date === dateStr);
    if (override) {
      return override.windows || [];
    }

    // Fall back to weekly windows
    const weekday = dateTime.weekday; // 1 = Monday, 7 = Sunday
    const weekdayNames = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weekdayName = weekdayNames[weekday];

    return weeklyWindows.filter(w => {
      // Support both numeric (1-7) and string (Mon-Sun) weekday formats
      if (typeof w.weekday === 'number') {
        return w.weekday === weekday;
      }
      return w.weekday === weekdayName || w.weekday === weekdayNames[weekday];
    });
  }

  /**
   * Generate candidate slots from time windows
   */
  generateCandidateSlots(dateTime, windows, slotDurationMins, bufferMins, timezone) {
    const slots = [];
    const dateStr = dateTime.toISODate();

    for (const window of windows) {
      const { startTime, endTime } = window;
      
      // Parse window times
      let currentStart = DateTime.fromISO(`${dateStr}T${startTime}`, { zone: timezone });
      const windowEnd = DateTime.fromISO(`${dateStr}T${endTime}`, { zone: timezone });

      // Generate slots within the window
      while (currentStart.plus({ minutes: slotDurationMins }) <= windowEnd) {
        const slotEnd = currentStart.plus({ minutes: slotDurationMins });
        
        slots.push({
          startTime: currentStart.toFormat('HH:mm'),
          endTime: slotEnd.toFormat('HH:mm')
        });

        // Move to next slot (including buffer)
        currentStart = currentStart.plus({ minutes: slotDurationMins + bufferMins });
      }
    }

    // Sort slots by start time
    slots.sort((a, b) => a.startTime.localeCompare(b.startTime));

    return slots;
  }

  /**
   * Remove booked slots from available slots
   */
  removeBookedSlots(availableSlots, bookings, bufferMins) {
    if (bookings.length === 0) {
      return availableSlots;
    }

    return availableSlots.filter(slot => {
      // Check if this slot conflicts with any booking
      return !bookings.some(booking => {
        return this.slotsOverlap(
          slot.startTime, 
          slot.endTime, 
          booking.startTime, 
          booking.endTime,
          bufferMins
        );
      });
    });
  }

  /**
   * Check if two time slots overlap (considering buffer)
   */
  slotsOverlap(start1, end1, start2, end2, bufferMins = 0) {
    // Add buffer to the booking slot
    const booking2Start = this.subtractMinutes(start2, bufferMins);
    const booking2End = this.addMinutes(end2, bufferMins);

    // Slots overlap if one starts before the other ends
    return start1 < booking2End && end1 > booking2Start;
  }

  /**
   * Add minutes to a time string (HH:mm)
   */
  addMinutes(timeStr, mins) {
    const [hours, minutes] = timeStr.split(':').map(Number);
    const totalMins = hours * 60 + minutes + mins;
    const newHours = Math.floor(totalMins / 60) % 24;
    const newMins = totalMins % 60;
    return `${String(newHours).padStart(2, '0')}:${String(newMins).padStart(2, '0')}`;
  }

  /**
   * Subtract minutes from a time string (HH:mm)
   */
  subtractMinutes(timeStr, mins) {
    const [hours, minutes] = timeStr.split(':').map(Number);
    let totalMins = hours * 60 + minutes - mins;
    if (totalMins < 0) totalMins = 0;
    const newHours = Math.floor(totalMins / 60);
    const newMins = totalMins % 60;
    return `${String(newHours).padStart(2, '0')}:${String(newMins).padStart(2, '0')}`;
  }

  /**
   * Check if a specific slot is available
   */
  async isSlotAvailable(hostId, date, startTime, endTime) {
    const availability = await storage.getHostAvailability(hostId);
    if (!availability) return false;

    const existingBookings = await storage.getHostBookingsForDate(hostId, date);
    const confirmedBookings = existingBookings.filter(b => b.status === 'CONFIRMED');
    const bufferMins = availability.bufferMins || 0;

    // Check if slot conflicts with any existing booking
    const hasConflict = confirmedBookings.some(booking => {
      return this.slotsOverlap(
        startTime,
        endTime,
        booking.startTime,
        booking.endTime,
        bufferMins
      );
    });

    return !hasConflict;
  }
}

module.exports = new SlotGenerator();

