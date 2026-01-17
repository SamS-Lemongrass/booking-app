const { DateTime } = require('luxon');

/**
 * ICS Calendar Invite Generator
 * Generates .ics files compatible with Outlook, Google Calendar, Apple Calendar
 */
class ICSGenerator {
  
  /**
   * Generate an ICS file for a booking
   * @param {object} booking - Booking record
   * @param {object} hostProfile - Host profile data
   * @returns {string} ICS file content
   */
  generateBookingICS(booking, hostProfile) {
    const {
      bookingId,
      date,
      startTime,
      endTime,
      timezone,
      attendee,
      icsUid,
      status
    } = booking;

    const {
      displayName: hostName,
      email: hostEmail,
      location,
      meetingUrl,
      description: hostDescription
    } = hostProfile;

    // Parse date/time in the host's timezone
    const startDateTime = DateTime.fromISO(`${date}T${startTime}`, { zone: timezone });
    const endDateTime = DateTime.fromISO(`${date}T${endTime}`, { zone: timezone });

    // Format for ICS (YYYYMMDDTHHMMSS)
    const dtStart = this.formatICSDateTime(startDateTime);
    const dtEnd = this.formatICSDateTime(endDateTime);
    const dtStamp = this.formatICSDateTime(DateTime.now().setZone('UTC'));

    // Build description
    let descriptionParts = [];
    if (hostDescription) {
      descriptionParts.push(hostDescription);
    }
    if (attendee.notes) {
      descriptionParts.push(`Notes: ${attendee.notes}`);
    }
    if (meetingUrl) {
      descriptionParts.push(`Join: ${meetingUrl}`);
    }
    if (attendee.company) {
      descriptionParts.push(`Company: ${attendee.company}`);
    }
    const description = this.escapeICSText(descriptionParts.join('\\n\\n'));

    // Build location (prefer physical location, fallback to meeting URL)
    const eventLocation = location || meetingUrl || '';

    // Build summary
    const summary = `Meeting with Lemongrass - ${hostName}`;

    // Build ICS content
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Lemongrass//Booking App//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:REQUEST',
      'BEGIN:VTIMEZONE',
      `TZID:${timezone}`,
      'END:VTIMEZONE',
      'BEGIN:VEVENT',
      `UID:${icsUid || bookingId}@lemongrass-booking`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=${timezone}:${dtStart}`,
      `DTEND;TZID=${timezone}:${dtEnd}`,
      `SUMMARY:${this.escapeICSText(summary)}`,
    ];

    if (description) {
      lines.push(`DESCRIPTION:${description}`);
    }

    if (eventLocation) {
      lines.push(`LOCATION:${this.escapeICSText(eventLocation)}`);
    }

    // Add organizer (host)
    if (hostEmail) {
      lines.push(`ORGANIZER;CN=${this.escapeICSText(hostName)}:mailto:${hostEmail}`);
    }

    // Add attendee
    lines.push(`ATTENDEE;CN=${this.escapeICSText(attendee.name)};RSVP=TRUE:mailto:${attendee.email}`);

    // Status
    lines.push(`STATUS:${status === 'CANCELLED' ? 'CANCELLED' : 'CONFIRMED'}`);

    // Sequence (for updates)
    lines.push('SEQUENCE:0');

    lines.push('END:VEVENT');
    lines.push('END:VCALENDAR');

    return lines.join('\r\n');
  }

  /**
   * Generate an ICS file for an event-based booking
   * @param {object} booking - Booking record
   * @param {object} event - Event configuration
   * @returns {string} ICS file content
   */
  generateEventBookingICS(booking, event) {
    const {
      bookingId,
      date,
      startTime,
      endTime,
      timezone,
      attendee,
      status
    } = booking;

    const eventName = event?.name || 'Meeting';
    const eventLocation = event?.location || '';
    const eventTimezone = timezone || event?.timezone || 'UTC';

    // Parse date/time
    const startDateTime = DateTime.fromISO(`${date}T${startTime}`, { zone: eventTimezone });
    const endDateTime = DateTime.fromISO(`${date}T${endTime}`, { zone: eventTimezone });

    // Format for ICS
    const dtStart = this.formatICSDateTime(startDateTime);
    const dtEnd = this.formatICSDateTime(endDateTime);
    const dtStamp = this.formatICSDateTime(DateTime.now().setZone('UTC'));

    // Build description
    let descriptionParts = [];
    descriptionParts.push(`Event: ${eventName}`);
    if (eventLocation) {
      descriptionParts.push(`Location: ${eventLocation}`);
    }
    if (attendee.company) {
      descriptionParts.push(`Company: ${attendee.company}`);
    }
    if (attendee.areasOfInterest && attendee.areasOfInterest.length > 0) {
      descriptionParts.push(`Interests: ${attendee.areasOfInterest.join(', ')}`);
    }
    const description = this.escapeICSText(descriptionParts.join('\\n'));

    // Build summary
    const summary = `${eventName} - Meeting with ${attendee.name}`;

    // Build ICS content
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Lemongrass//Booking App//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:REQUEST',
      'BEGIN:VTIMEZONE',
      `TZID:${eventTimezone}`,
      'END:VTIMEZONE',
      'BEGIN:VEVENT',
      `UID:${bookingId}@lemongrass-booking`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=${eventTimezone}:${dtStart}`,
      `DTEND;TZID=${eventTimezone}:${dtEnd}`,
      `SUMMARY:${this.escapeICSText(summary)}`,
    ];

    if (description) {
      lines.push(`DESCRIPTION:${description}`);
    }

    if (eventLocation) {
      lines.push(`LOCATION:${this.escapeICSText(eventLocation)}`);
    }

    // Add attendee
    lines.push(`ATTENDEE;CN=${this.escapeICSText(attendee.name)};RSVP=TRUE:mailto:${attendee.email}`);

    // Status
    lines.push(`STATUS:${status === 'CANCELLED' ? 'CANCELLED' : 'CONFIRMED'}`);
    lines.push('SEQUENCE:0');

    lines.push('END:VEVENT');
    lines.push('END:VCALENDAR');

    return lines.join('\r\n');
  }

  /**
   * Generate a cancellation ICS (updates existing event)
   * @param {object} booking - Booking record
   * @param {object} hostProfile - Host profile data
   * @returns {string} ICS file content for cancellation
   */
  generateCancellationICS(booking, hostProfile) {
    const cancelledBooking = {
      ...booking,
      status: 'CANCELLED'
    };
    
    // Generate ICS with METHOD:CANCEL
    const ics = this.generateBookingICS(cancelledBooking, hostProfile);
    return ics.replace('METHOD:REQUEST', 'METHOD:CANCEL');
  }

  /**
   * Format DateTime to ICS format (YYYYMMDDTHHMMSS)
   */
  formatICSDateTime(dateTime) {
    return dateTime.toFormat("yyyyMMdd'T'HHmmss");
  }

  /**
   * Format DateTime to ICS format in UTC (YYYYMMDDTHHMMSSZ)
   */
  formatICSDateTimeUTC(dateTime) {
    return dateTime.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
  }

  /**
   * Escape text for ICS format
   * ICS uses backslash escaping for special characters
   */
  escapeICSText(text) {
    if (!text) return '';
    return text
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n');
  }

  /**
   * Fold long lines according to ICS spec (max 75 chars)
   */
  foldLines(icsContent) {
    const lines = icsContent.split('\r\n');
    const foldedLines = [];

    for (const line of lines) {
      if (line.length <= 75) {
        foldedLines.push(line);
      } else {
        // Fold long lines
        let remaining = line;
        foldedLines.push(remaining.substring(0, 75));
        remaining = remaining.substring(75);
        
        while (remaining.length > 0) {
          foldedLines.push(' ' + remaining.substring(0, 74));
          remaining = remaining.substring(74);
        }
      }
    }

    return foldedLines.join('\r\n');
  }
}

module.exports = new ICSGenerator();

