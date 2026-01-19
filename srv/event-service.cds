/**
 * Event Management Service
 * API for creating and managing booking events
 */
service EventManagementService @(path: '/api/events') {

  // Event configuration type
  type TimeWindow {
    startTime: String;
    endTime: String;
  }

  // Per-date availability windows
  type DateWindows {
    date: Date;
    windows: array of TimeWindow;
  }

  type EventConfig {
    slug: String;
    name: String;
    location: String;
    startDate: Date;
    endDate: Date;
    timezone: String;
    slotDurationMins: Integer;
    dailyWindows: array of TimeWindow;      // Default windows for all dates
    dateWindows: array of DateWindows;       // Per-date specific windows (overrides dailyWindows)
  }

  type EventSummary {
    slug: String;
    name: String;
    location: String;
    startDate: Date;
    endDate: Date;
    bookingCount: Integer;
  }

  // Booking types for event bookings
  type Attendee {
    name: String;
    email: String;
    company: String;
    jobTitle: String;
    phone: String;
    areasOfInterest: array of String;
  }

  type BookingAction {
    id: String;
    action: String;
    who: String;
    done: Boolean;
  }

  type EventBooking {
    bookingId: String;
    eventSlug: String;
    date: Date;
    startTime: String;
    endTime: String;
    attendee: Attendee;
    status: String;
    createdAt: Timestamp;
    freeformNotes: String;
    actions: array of BookingAction;
  }

  type BookingStats {
    total: Integer;
    confirmed: Integer;
  }

  // Event CRUD operations
  function getEvents() returns array of EventSummary;
  function getEvent(slug: String) returns EventConfig;
  action createEvent(event: EventConfig) returns EventConfig;
  action updateEvent(slug: String, event: EventConfig) returns EventConfig;
  action deleteEvent(slug: String) returns Boolean;

  // Event booking operations
  function getEventBookings(slug: String, fromDate: Date, toDate: Date, status: String) returns array of EventBooking;
  function getEventBooking(slug: String, bookingId: String) returns EventBooking;
  function getEventBookingStats(slug: String) returns BookingStats;
  action updateEventBookingNotes(slug: String, bookingId: String, notes: String) returns EventBooking;
  action addEventBookingAction(slug: String, bookingId: String, action: String, who: String) returns EventBooking;
  action toggleEventBookingAction(slug: String, bookingId: String, actionId: String, done: Boolean) returns EventBooking;
  action deleteEventBookingAction(slug: String, bookingId: String, actionId: String) returns EventBooking;
  action cancelEventBooking(slug: String, bookingId: String) returns EventBooking;
  action deleteEventBooking(slug: String, bookingId: String) returns Boolean;
}

