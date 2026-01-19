/**
 * GDPR Compliance Service
 * Provides data subject rights endpoints and consent management
 */
service GDPRService @(path: '/api/gdpr') {

  // ==================== Consent Types ====================
  
  type ConsentRecord {
    email: String;
    consentType: String;      // 'booking', 'marketing'
    consentGiven: Boolean;
    consentVersion: String;   // Version of privacy policy consented to
    timestamp: Timestamp;
    ipAddress: String;
    userAgent: String;
  }

  type ConsentRequest {
    email: String not null;
    bookingConsent: Boolean not null;
    marketingConsent: Boolean;
    ipAddress: String;
    userAgent: String;
  }

  // ==================== Data Export Types ====================
  
  type AttendeeData {
    name: String;
    email: String;
    company: String;
    jobTitle: String;
    phone: String;
  }

  type BookingExport {
    bookingId: String;
    eventName: String;
    date: Date;
    startTime: String;
    endTime: String;
    status: String;
    createdAt: Timestamp;
  }

  type DataExportResult {
    success: Boolean;
    email: String;
    exportedAt: Timestamp;
    personalData: AttendeeData;
    bookings: array of BookingExport;
    consents: array of ConsentRecord;
  }

  // ==================== Deletion Types ====================

  type DeletionRequest {
    email: String not null;
    reason: String;
    verificationCode: String;
  }

  type DeletionResult {
    success: Boolean;
    message: String;
    bookingsDeleted: Integer;
    requestId: String;
  }

  // ==================== Privacy Policy ====================

  type PrivacyPolicyInfo {
    version: String;
    effectiveDate: Date;
    lastUpdated: Date;
    contactEmail: String;
    dataRetentionDays: Integer;
  }

  // ==================== Functions & Actions ====================

  // Get current privacy policy version info
  function getPrivacyPolicy() returns PrivacyPolicyInfo;

  // Request export of all personal data for an email
  action requestDataExport(email: String) returns DataExportResult;

  // Request deletion of all personal data (soft delete - marks for deletion)
  action requestDataDeletion(request: DeletionRequest) returns DeletionResult;

  // Update attendee information on a booking
  action updateAttendeeInfo(
    bookingId: String, 
    email: String,
    name: String,
    company: String,
    jobTitle: String,
    phone: String
  ) returns Boolean;

  // Record consent (called when booking is created)
  action recordConsent(consent: ConsentRequest) returns ConsentRecord;

  // Get consent status for an email
  function getConsentStatus(email: String) returns array of ConsentRecord;

  // Withdraw consent
  action withdrawConsent(email: String, consentType: String) returns Boolean;
}
