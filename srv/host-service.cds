/**
 * Host Management Service
 * Staff API for managing profile, availability, and bookings
 */
service HostManagementService @(path: '/api/host') {

  // Types for profile management
  type HostProfile {
    hostId: String;
    displayName: String;
    title: String;
    email: String;
    location: String;
    meetingUrl: String;
    description: String;
    hostToken: String;
  }

  type ProfileUpdate {
    displayName: String;
    title: String;
    email: String;
    location: String;
    meetingUrl: String;
    description: String;
  }

  // Types for availability management
  type TimeWindow {
    weekday: String;
    startTime: String;
    endTime: String;
    enabled: Boolean default true;
  }

  type DateOverride {
    date: Date;
    windows: array of TimeWindow;
  }

  type Availability {
    timezone: String;
    slotDurationMins: Integer;
    bufferMins: Integer;
    eventStartDate: Date;
    eventEndDate: Date;
    weeklyWindows: array of TimeWindow;
    dateOverrides: array of DateOverride;
  }

  // Types for booking management
  type Attendee {
    name: String;
    email: String;
    company: String;
    jobTitle: String;
    phone: String;
    areasOfInterest: array of String;
    notes: String;
    count: Integer;
  }

  type Booking {
    bookingId: String;
    hostId: String;
    date: Date;
    startTime: String;
    endTime: String;
    timezone: String;
    attendee: Attendee;
    status: String;
    createdAt: Timestamp;
  }

  type BookingStats {
    total: Integer;
    confirmed: Integer;
    cancelled: Integer;
    upcoming: Integer;
  }

  // Profile operations
  function getProfile(hostId: String) returns HostProfile;
  action updateProfile(hostId: String, profile: ProfileUpdate) returns HostProfile;

  // Availability operations
  function getAvailability(hostId: String) returns Availability;
  action updateAvailability(hostId: String, availability: Availability) returns Availability;

  // Booking operations
  function getBookings(hostId: String, fromDate: Date, toDate: Date, status: String) returns array of Booking;
  function getBookingStats(hostId: String) returns BookingStats;
  function getBookingDetail(hostId: String, bookingId: String) returns BookingDetail;
  action cancelBooking(hostId: String, bookingId: String) returns Booking;
  action deleteBooking(hostId: String, bookingId: String) returns Boolean;
  action updateBookingNotes(hostId: String, bookingId: String, notes: String) returns BookingDetail;
  action addBookingAction(hostId: String, bookingId: String, action: String, who: String) returns BookingDetail;
  action toggleBookingAction(hostId: String, bookingId: String, actionId: String, done: Boolean) returns BookingDetail;
  action deleteBookingAction(hostId: String, bookingId: String, actionId: String) returns BookingDetail;

  // Extended booking type with notes and actions
  type BookingAction {
    id: String;
    action: String;
    who: String;
    done: Boolean;
  }

  type BookingDetail {
    bookingId: String;
    hostId: String;
    date: Date;
    startTime: String;
    endTime: String;
    timezone: String;
    attendee: Attendee;
    status: String;
    createdAt: Timestamp;
    freeformNotes: String;
    actions: array of BookingAction;
  }
}

