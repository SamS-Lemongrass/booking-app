/**
 * Public Booking Service
 * External API for attendees to view event slots and create bookings
 */
service PublicBookingService @(path: '/api/public') {
  
  // Event info for booking page
  type EventInfo {
    slug: String;
    name: String;
    location: String;
    startDate: Date;
    endDate: Date;
    timezone: String;
    slotDurationMins: Integer;
  }

  // Time slot
  type Slot {
    date: Date;
    startTime: String;
    endTime: String;
    available: Boolean;
  }

  // All slots for an event (for week grid view)
  type EventSlotsResponse {
    event: EventInfo;
    slots: array of Slot;
  }

  // Slots for a single date
  type DateSlotsResponse {
    date: Date;
    timezone: String;
    slots: array of Slot;
  }

  // Attendee info
  type Attendee {
    name: String not null;
    email: String not null;
    company: String;
    jobTitle: String;
    phone: String;
    areasOfInterest: array of String;
    notes: String;
  }

  // Consent info for GDPR compliance
  type ConsentInfo {
    privacyPolicyAccepted: Boolean not null;
    privacyPolicyVersion: String;
    marketingConsent: Boolean;
    consentTimestamp: Timestamp;
  }

  // Booking request with consent
  type BookingRequest {
    date: Date not null;
    startTime: String not null;
    attendee: Attendee not null;
    consent: ConsentInfo;
  }

  // Booking confirmation
  type BookingConfirmation {
    bookingId: String;
    status: String;
    date: Date;
    startTime: String;
    endTime: String;
    timezone: String;
    eventName: String;
    location: String;
    confirmationUrl: String;
    icsUrl: String;
  }

  // Full booking detail
  type BookingDetail {
    bookingId: String;
    eventSlug: String;
    eventName: String;
    date: Date;
    startTime: String;
    endTime: String;
    timezone: String;
    attendee: Attendee;
    status: String;
    location: String;
    createdAt: Timestamp;
  }

  // Functions (GET operations)
  function getEvent(eventSlug: String) returns EventInfo;
  function getEventSlots(eventSlug: String) returns EventSlotsResponse;
  function getDateSlots(eventSlug: String, date: Date) returns DateSlotsResponse;
  function getBooking(bookingId: String) returns BookingDetail;

  // Actions (POST operations)
  action createBooking(eventSlug: String, booking: BookingRequest) returns BookingConfirmation;
}
