#!/usr/bin/env node

/**
 * Bootstrap Host Script
 * Creates initial host profile and availability configuration
 * 
 * Usage:
 *   node scripts/bootstrap-host.js --hostId="jane-doe" --displayName="Jane Doe" [options]
 * 
 * Options:
 *   --hostId        (required) Unique host identifier (slug format)
 *   --displayName   (required) Display name shown to attendees
 *   --email         Host email address
 *   --title         Job title
 *   --location      Physical location or "Online"
 *   --meetingUrl    Teams/Zoom meeting URL
 *   --timezone      IANA timezone (default: Europe/London)
 *   --slotDuration  Slot duration in minutes (default: 15 for booth meetings)
 *   --startDate     Event start date (YYYY-MM-DD)
 *   --endDate       Event end date (YYYY-MM-DD)
 */

const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const os = require('os');

// Parse command line arguments
function parseArgs() {
  const args = {};
  process.argv.slice(2).forEach(arg => {
    const match = arg.match(/^--(\w+)=(.*)$/);
    if (match) {
      args[match[1]] = match[2];
    }
  });
  return args;
}

// Generate a secure random token
function generateToken() {
  return crypto.randomBytes(16).toString('hex');
}

// Main function
async function main() {
  const args = parseArgs();

  // Validate required arguments
  if (!args.hostId) {
    console.error('Error: --hostId is required');
    console.log('Usage: node scripts/bootstrap-host.js --hostId="jane-doe" --displayName="Jane Doe"');
    process.exit(1);
  }
  if (!args.displayName) {
    console.error('Error: --displayName is required');
    process.exit(1);
  }

  const hostId = args.hostId;
  const hostToken = generateToken();

  // Data root directory
  const dataRoot = process.env.BOOKING_DATA_PATH || path.join(os.tmpdir(), 'lemongrass-booking-data');

  // Create directories
  const hostDir = path.join(dataRoot, 'hosts', hostId);
  const tokenDir = path.join(dataRoot, 'public', 'hostTokens');
  const bookingsDir = path.join(hostDir, 'bookings');

  await fs.mkdir(hostDir, { recursive: true });
  await fs.mkdir(tokenDir, { recursive: true });
  await fs.mkdir(bookingsDir, { recursive: true });

  // Create host profile
  const profile = {
    hostId: hostId,
    displayName: args.displayName,
    title: args.title || null,
    email: args.email || null,
    location: args.location || null,
    meetingUrl: args.meetingUrl || null,
    description: args.description || null,
    createdAt: new Date().toISOString()
  };

  await fs.writeFile(
    path.join(hostDir, 'profile.json'),
    JSON.stringify(profile, null, 2)
  );
  console.log('✓ Created profile.json');

  // Create default availability (15 min slots for booth meetings)
  const availability = {
    timezone: args.timezone || 'Europe/London',
    slotDurationMins: parseInt(args.slotDuration) || 15,
    bufferMins: parseInt(args.bufferMins) || 0,
    eventStartDate: args.startDate || null,
    eventEndDate: args.endDate || null,
    weeklyWindows: [
      { weekday: 'Mon', startTime: '09:00', endTime: '17:00' },
      { weekday: 'Tue', startTime: '09:00', endTime: '17:00' },
      { weekday: 'Wed', startTime: '09:00', endTime: '17:00' },
      { weekday: 'Thu', startTime: '09:00', endTime: '17:00' },
      { weekday: 'Fri', startTime: '09:00', endTime: '17:00' }
    ],
    dateOverrides: []
  };

  await fs.writeFile(
    path.join(hostDir, 'availability.json'),
    JSON.stringify(availability, null, 2)
  );
  console.log('✓ Created availability.json');

  // Create token mapping
  const tokenMapping = {
    hostId: hostId,
    createdAt: new Date().toISOString()
  };

  await fs.writeFile(
    path.join(tokenDir, `${hostToken}.json`),
    JSON.stringify(tokenMapping, null, 2)
  );
  console.log('✓ Created host token mapping');

  // Output summary
  console.log('\n========================================');
  console.log('Host created successfully!');
  console.log('========================================');
  console.log(`Host ID:       ${hostId}`);
  console.log(`Display Name:  ${args.displayName}`);
  console.log(`Host Token:    ${hostToken}`);
  console.log('');
  console.log('Links:');
  console.log(`  Booking:     /book/${hostToken}`);
  console.log(`  Management:  /manage/${hostId}`);
  console.log('');
  console.log('Next steps:');
  console.log('  1. Start the CAP server: npm run watch');
  console.log(`  2. Configure availability at /manage/${hostId}/availability`);
  console.log(`  3. Share the booking link with attendees`);
  console.log('========================================');
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});

