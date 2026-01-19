const { v4: uuidv4 } = require('uuid');
const storage = require('./lib/storage-adapter');

// Current privacy policy version - increment when policy changes
const PRIVACY_POLICY_VERSION = '1.0.0';
const PRIVACY_POLICY_EFFECTIVE_DATE = '2026-01-19';
const DATA_RETENTION_DAYS = 365; // Keep data for 1 year after event
const GDPR_CONTACT_EMAIL = 'privacy@lemongrass.com';

module.exports = function (srv) {

  /**
   * GET /api/gdpr/getPrivacyPolicy
   * Returns current privacy policy version info
   */
  srv.on('getPrivacyPolicy', async () => {
    return {
      version: PRIVACY_POLICY_VERSION,
      effectiveDate: PRIVACY_POLICY_EFFECTIVE_DATE,
      lastUpdated: PRIVACY_POLICY_EFFECTIVE_DATE,
      contactEmail: GDPR_CONTACT_EMAIL,
      dataRetentionDays: DATA_RETENTION_DAYS
    };
  });

  /**
   * POST /api/gdpr/recordConsent
   * Records user consent with timestamp and metadata
   */
  srv.on('recordConsent', async (req) => {
    const { consent } = req.data;

    if (!consent?.email) {
      req.error(400, 'Email is required');
      return;
    }

    const timestamp = new Date().toISOString();
    const consentRecord = {
      id: uuidv4(),
      email: consent.email.toLowerCase().trim(),
      consentType: 'booking',
      consentGiven: consent.bookingConsent === true,
      consentVersion: PRIVACY_POLICY_VERSION,
      timestamp: timestamp,
      ipAddress: consent.ipAddress || null,
      userAgent: consent.userAgent || null
    };

    // Save consent record
    await saveConsentRecord(consentRecord);

    // If marketing consent given, save that too
    if (consent.marketingConsent === true) {
      const marketingConsent = {
        ...consentRecord,
        id: uuidv4(),
        consentType: 'marketing'
      };
      await saveConsentRecord(marketingConsent);
    }

    return consentRecord;
  });

  /**
   * GET /api/gdpr/getConsentStatus
   * Returns all consent records for an email
   */
  srv.on('getConsentStatus', async (req) => {
    const { email } = req.data;

    if (!email) {
      req.error(400, 'Email is required');
      return;
    }

    const consents = await getConsentsForEmail(email.toLowerCase().trim());
    return consents;
  });

  /**
   * POST /api/gdpr/withdrawConsent
   * Withdraws a specific type of consent
   */
  srv.on('withdrawConsent', async (req) => {
    const { email, consentType } = req.data;

    if (!email || !consentType) {
      req.error(400, 'Email and consent type are required');
      return;
    }

    // Record withdrawal as a new consent record with consentGiven: false
    const withdrawalRecord = {
      id: uuidv4(),
      email: email.toLowerCase().trim(),
      consentType: consentType,
      consentGiven: false,
      consentVersion: PRIVACY_POLICY_VERSION,
      timestamp: new Date().toISOString(),
      ipAddress: null,
      userAgent: null
    };

    await saveConsentRecord(withdrawalRecord);

    console.log(`Consent withdrawn: ${email} - ${consentType}`);
    return true;
  });

  /**
   * POST /api/gdpr/requestDataExport
   * Exports all personal data associated with an email address
   */
  srv.on('requestDataExport', async (req) => {
    const { email } = req.data;

    if (!email) {
      req.error(400, 'Email is required');
      return;
    }

    const normalizedEmail = email.toLowerCase().trim();
    console.log(`Data export requested for: ${normalizedEmail}`);

    // Find all bookings for this email
    const bookings = await findBookingsByEmail(normalizedEmail);
    
    // Get consent records
    const consents = await getConsentsForEmail(normalizedEmail);

    // Extract personal data from most recent booking
    let personalData = {
      name: null,
      email: normalizedEmail,
      company: null,
      jobTitle: null,
      phone: null
    };

    if (bookings.length > 0) {
      const mostRecent = bookings.sort((a, b) => 
        new Date(b.createdAt) - new Date(a.createdAt)
      )[0];
      
      if (mostRecent.attendee) {
        personalData = {
          name: mostRecent.attendee.name,
          email: mostRecent.attendee.email,
          company: mostRecent.attendee.company,
          jobTitle: mostRecent.attendee.jobTitle,
          phone: mostRecent.attendee.phone
        };
      }
    }

    // Format bookings for export
    const bookingExports = bookings.map(b => ({
      bookingId: b.bookingId,
      eventName: b.eventSlug || 'Host Booking',
      date: b.date,
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      createdAt: b.createdAt
    }));

    return {
      success: true,
      email: normalizedEmail,
      exportedAt: new Date().toISOString(),
      personalData: personalData,
      bookings: bookingExports,
      consents: consents
    };
  });

  /**
   * POST /api/gdpr/requestDataDeletion
   * Requests deletion of all personal data (Right to Erasure)
   */
  srv.on('requestDataDeletion', async (req) => {
    const { request } = req.data;

    if (!request?.email) {
      req.error(400, 'Email is required');
      return;
    }

    const normalizedEmail = request.email.toLowerCase().trim();
    console.log(`Data deletion requested for: ${normalizedEmail}`);

    // Find all bookings for this email
    const bookings = await findBookingsByEmail(normalizedEmail);
    let deletedCount = 0;

    // Anonymize each booking (we can't fully delete if needed for business records)
    for (const booking of bookings) {
      // For future bookings, we can delete entirely
      const bookingDate = new Date(booking.date);
      const now = new Date();
      
      if (bookingDate > now) {
        // Future booking - delete it
        if (booking.eventSlug) {
          await storage.deleteEventBooking(booking.eventSlug, booking.bookingId);
        } else if (booking.hostId) {
          await storage.deleteBooking(booking.bookingId);
        }
        deletedCount++;
      } else {
        // Past booking - anonymize instead of delete (may be needed for records)
        const anonymizedBooking = {
          ...booking,
          attendee: {
            name: '[DELETED]',
            email: '[DELETED]',
            company: null,
            jobTitle: null,
            phone: null,
            areasOfInterest: [],
            notes: null
          },
          deletedAt: new Date().toISOString(),
          deletionReason: request.reason || 'GDPR erasure request'
        };

        if (booking.eventSlug) {
          await storage.saveEventBooking(booking.eventSlug, anonymizedBooking);
        } else if (booking.hostId) {
          await storage.saveBooking(anonymizedBooking);
        }
        deletedCount++;
      }
    }

    // Delete consent records
    await deleteConsentsForEmail(normalizedEmail);

    // Create deletion request record for audit trail
    const requestId = uuidv4();
    await storage.writeJSON(`gdpr/deletion-requests/${requestId}.json`, {
      requestId,
      email: normalizedEmail,
      reason: request.reason,
      requestedAt: new Date().toISOString(),
      bookingsAffected: bookings.length,
      status: 'COMPLETED'
    });

    console.log(`Data deletion completed for ${normalizedEmail}: ${deletedCount} bookings affected`);

    return {
      success: true,
      message: `Your data has been deleted. ${deletedCount} booking(s) were affected.`,
      bookingsDeleted: deletedCount,
      requestId: requestId
    };
  });

  /**
   * POST /api/gdpr/updateAttendeeInfo
   * Allows users to correct their personal information (Right to Rectification)
   */
  srv.on('updateAttendeeInfo', async (req) => {
    const { bookingId, email, name, company, jobTitle, phone } = req.data;

    if (!bookingId || !email) {
      req.error(400, 'Booking ID and email are required');
      return;
    }

    const booking = await storage.getBooking(bookingId);
    if (!booking) {
      req.error(404, 'Booking not found');
      return;
    }

    // Verify email matches (security check)
    if (booking.attendee?.email?.toLowerCase() !== email.toLowerCase()) {
      req.error(403, 'Email does not match booking');
      return;
    }

    // Update attendee info
    const updatedBooking = {
      ...booking,
      attendee: {
        ...booking.attendee,
        name: name || booking.attendee.name,
        company: company !== undefined ? company : booking.attendee.company,
        jobTitle: jobTitle !== undefined ? jobTitle : booking.attendee.jobTitle,
        phone: phone !== undefined ? phone : booking.attendee.phone
      },
      updatedAt: new Date().toISOString()
    };

    // Save to appropriate location
    if (booking.eventSlug) {
      await storage.saveEventBooking(booking.eventSlug, updatedBooking);
    } else if (booking.hostId) {
      await storage.saveBooking(updatedBooking);
    }

    console.log(`Attendee info updated for booking ${bookingId}`);
    return true;
  });

  // ==================== Helper Functions ====================

  /**
   * Save a consent record to storage
   */
  async function saveConsentRecord(record) {
    const email = record.email.replace(/[^a-z0-9]/gi, '_');
    const key = `gdpr/consents/${email}/${record.id}.json`;
    await storage.writeJSON(key, record);
  }

  /**
   * Get all consent records for an email
   */
  async function getConsentsForEmail(email) {
    const emailKey = email.replace(/[^a-z0-9]/gi, '_');
    const prefix = `gdpr/consents/${emailKey}`;
    
    try {
      const files = await storage.listObjects(prefix, { pattern: /\.json$/ });
      const consents = [];
      
      for (const file of files) {
        const record = await storage.readJSON(file);
        if (record) {
          consents.push(record);
        }
      }
      
      // Sort by timestamp descending
      consents.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      return consents;
    } catch (error) {
      return [];
    }
  }

  /**
   * Delete all consent records for an email
   */
  async function deleteConsentsForEmail(email) {
    const emailKey = email.replace(/[^a-z0-9]/gi, '_');
    const prefix = `gdpr/consents/${emailKey}`;
    
    try {
      const files = await storage.listObjects(prefix, { pattern: /\.json$/ });
      for (const file of files) {
        await storage.deleteObject(file);
      }
    } catch (error) {
      console.warn('Error deleting consents:', error.message);
    }
  }

  /**
   * Find all bookings associated with an email address
   */
  async function findBookingsByEmail(email) {
    const allBookings = [];

    // Search event bookings
    try {
      const events = await storage.listEvents();
      for (const event of events) {
        const bookings = await storage.getEventBookings(event.slug);
        for (const booking of bookings) {
          if (booking.attendee?.email?.toLowerCase() === email) {
            allBookings.push(booking);
          }
        }
      }
    } catch (error) {
      console.warn('Error searching event bookings:', error.message);
    }

    // Search host bookings
    try {
      const hosts = await storage.listHosts();
      for (const hostId of hosts) {
        const bookings = await storage.getHostBookings(hostId);
        for (const booking of bookings) {
          if (booking.attendee?.email?.toLowerCase() === email) {
            allBookings.push(booking);
          }
        }
      }
    } catch (error) {
      console.warn('Error searching host bookings:', error.message);
    }

    return allBookings;
  }
};

// Export constants for use elsewhere
module.exports.PRIVACY_POLICY_VERSION = PRIVACY_POLICY_VERSION;
module.exports.DATA_RETENTION_DAYS = DATA_RETENTION_DAYS;
