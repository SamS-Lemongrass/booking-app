# Lemongrass Event Booking Application

A public booking system for one-off marketing events built with SAP CAP and UI5.

## Features

- **External Booking Page** (`/book/{hostToken}`)
  - View host profile
  - Select date from calendar
  - View available time slots
  - Book a meeting
  - Download calendar invite (.ics)

- **Staff Management Dashboard** (`/manage/{hostId}`)
  - Edit profile information
  - Configure availability (timezone, working hours, event dates)
  - View and manage bookings
  - Cancel bookings

## Prerequisites

- Node.js 18 or higher
- npm

## Quick Start

### 1. Install Dependencies

```bash
# Root dependencies
npm install

# Service dependencies
cd srv
npm install
cd ..

# Approuter dependencies
cd approuter
npm install
cd ..
```

### 2. Create a Test Host

```bash
npm run bootstrap -- --hostId="demo-host" --displayName="Demo Host" --email="demo@lemongrass.com"
```

This will output:
- Host ID for management: `demo-host`
- Host Token for booking link: (a random token)

### 3. Start the Development Server

```bash
# Start CAP backend
cd srv
npm run watch
```

The server will start at http://localhost:4004

### 4. Access the Application

- **Booking Page**: http://localhost:4004/book/{hostToken}
- **Management**: http://localhost:4004/manage/{hostId}

## Project Structure

```
booking-app/
├── srv/                      # CAP Backend
│   ├── public-service.cds    # Public booking API
│   ├── public-service.js     # Public API implementation
│   ├── host-service.cds      # Staff management API
│   ├── host-service.js       # Management API implementation
│   ├── server.js             # Custom server config
│   └── lib/
│       ├── storage-adapter.js # Filesystem storage
│       ├── slot-generator.js  # Availability calculations
│       ├── ics-generator.js   # Calendar invite generation
│       └── email-service.js   # Email notifications
├── app/
│   ├── book/                 # External booking UI
│   └── manage/               # Staff management UI
├── approuter/                # Application router
├── scripts/
│   └── bootstrap-host.js     # Host setup script
└── mta.yaml                  # Deployment descriptor
```

## API Endpoints

### Public API (`/api/public/`)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/getHost?hostToken=` | GET | Get host profile |
| `/getSlots?hostToken=&date=` | GET | Get available slots |
| `/createBooking` | POST | Create a booking |
| `/getBooking?bookingId=` | GET | Get booking details |
| `/getBookingIcs?bookingId=` | GET | Download ICS file |

### Host Management API (`/api/host/`)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/getProfile?hostId=` | GET | Get host profile |
| `/updateProfile` | POST | Update profile |
| `/getAvailability?hostId=` | GET | Get availability config |
| `/updateAvailability` | POST | Update availability |
| `/getBookings?hostId=` | GET | List bookings |
| `/getBookingStats?hostId=` | GET | Get booking statistics |
| `/cancelBooking` | POST | Cancel a booking |

## Email Configuration

To enable email notifications, set these environment variables:

```bash
export SMTP_HOST=smtp.example.com
export SMTP_PORT=587
export SMTP_USER=your-username
export SMTP_PASS=your-password
export SMTP_FROM=bookings@lemongrass.com
```

## GDPR Compliance

This application includes built-in GDPR compliance features:

### Features

- **Privacy Policy Page** (`/book/privacy`)
  - Full privacy policy with data collection, processing, and retention details
  - Version tracking for policy updates

- **Consent Management**
  - Mandatory privacy policy acceptance before booking
  - Optional marketing consent checkbox
  - Consent records stored with timestamps and policy versions

- **Data Subject Rights** (`/book/data-rights`)
  - **Right of Access**: Export all personal data as JSON
  - **Right to Rectification**: Update personal information
  - **Right to Erasure**: Request deletion of all data
  - **Right to Withdraw Consent**: Withdraw marketing consent

- **Data Retention**
  - Configurable retention period (default: 365 days)
  - Automated cleanup script for old data
  - Past bookings are anonymized, future bookings are deleted

### GDPR API Endpoints (`/api/gdpr/`)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/getPrivacyPolicy` | GET | Get current policy version info |
| `/requestDataExport` | POST | Export all data for an email |
| `/requestDataDeletion` | POST | Delete/anonymize all data |
| `/updateAttendeeInfo` | POST | Update personal information |
| `/recordConsent` | POST | Record consent (auto on booking) |
| `/getConsentStatus` | GET | Get consent records for email |
| `/withdrawConsent` | POST | Withdraw specific consent type |

### Running Data Retention Cleanup

The cleanup script should be run periodically (e.g., daily via cron):

```bash
# Dry run - show what would be deleted
node scripts/gdpr-data-retention.js --dry-run

# Live run with default 365-day retention
node scripts/gdpr-data-retention.js

# Custom retention period
node scripts/gdpr-data-retention.js --days=180
```

### Configuration

Update these values in `srv/gdpr-service.js`:

```javascript
const PRIVACY_POLICY_VERSION = '1.0.0';
const PRIVACY_POLICY_EFFECTIVE_DATE = '2026-01-19';
const DATA_RETENTION_DAYS = 365;
const GDPR_CONTACT_EMAIL = 'privacy@lemongrass.com';
```

### Consent Data Stored

Each booking stores:
```json
{
  "consent": {
    "privacyPolicyAccepted": true,
    "privacyPolicyVersion": "1.0.0",
    "marketingConsent": false,
    "consentTimestamp": "2026-01-19T10:30:00.000Z"
  }
}
```

### Audit Trail

All GDPR actions are logged:
- `gdpr/consents/{email}/` - Consent records
- `gdpr/deletion-requests/` - Deletion request audit logs
- `gdpr/audit-logs/` - Data retention cleanup logs

## Local Development

### Running with Approuter

For full integration testing with proper routing:

```bash
# Terminal 1: Start CAP backend
cd srv
npm run watch

# Terminal 2: Start approuter
cd approuter
npm start
```

Access via http://localhost:5000

## Deployment to BTP Cloud Foundry

### Build MTA Archive

```bash
mbt build
```

### Deploy

```bash
cf deploy mta_archives/booking-app_1.0.0.mtar
```

## Creating New Hosts

Use the bootstrap script:

```bash
node scripts/bootstrap-host.js \
  --hostId="jane-doe" \
  --displayName="Jane Doe" \
  --email="jane@lemongrass.com" \
  --title="Senior Consultant" \
  --timezone="Europe/London" \
  --slotDuration=30 \
  --startDate="2026-02-01" \
  --endDate="2026-02-28"
```

Or manually create files in `srv/data/`:
- `hosts/{hostId}/profile.json`
- `hosts/{hostId}/availability.json`
- `public/hostTokens/{token}.json`

## Runbook

### Update Host Availability

1. Navigate to `/manage/{hostId}/availability`
2. Modify timezone, slot duration, working hours
3. Set event date range
4. Click Save

### View Bookings

1. Navigate to `/manage/{hostId}/bookings`
2. Filter by date range or status
3. Cancel bookings if needed

### Teardown After Event

1. Stop the application
2. Archive or delete data in `srv/data/`
3. Remove from Cloud Foundry if deployed

## Troubleshooting

### Slots not showing

- Check availability configuration has working hours set
- Verify event date range includes the selected date
- Ensure timezone is correctly configured

### Booking conflicts

- The system prevents double-booking
- If a 409 error occurs, refresh slots and try another time

### Email not sending

- Verify SMTP environment variables are set
- Check server logs for email errors
- Email failures don't block booking creation

