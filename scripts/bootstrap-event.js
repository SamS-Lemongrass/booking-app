#!/usr/bin/env node
/**
 * Bootstrap script to create a sample event
 * Usage: node scripts/bootstrap-event.js [options]
 * 
 * Options:
 *   --slug=<slug>           Event URL slug (default: sapphire-2026)
 *   --name=<name>           Event name (default: SAP Sapphire 2026)
 *   --location=<location>   Event location (default: Orlando Convention Center)
 *   --startDate=<date>      Start date YYYY-MM-DD (default: tomorrow)
 *   --endDate=<date>        End date YYYY-MM-DD (default: 3 days from start)
 *   --startTime=<time>      Daily start time HH:MM (default: 09:00)
 *   --endTime=<time>        Daily end time HH:MM (default: 17:00)
 *   --slotDuration=<mins>   Slot duration in minutes (default: 15)
 */

const path = require('path');
const os = require('os');

// Use same data path as the storage adapter
const DATA_ROOT = process.env.BOOKING_DATA_PATH || path.join(os.tmpdir(), 'lemongrass-booking-data');

// Parse command line arguments
const args = {};
process.argv.slice(2).forEach(arg => {
  const match = arg.match(/^--(\w+)=(.+)$/);
  if (match) {
    args[match[1]] = match[2];
  }
});

// Calculate default dates
const today = new Date();
const tomorrow = new Date(today);
tomorrow.setDate(tomorrow.getDate() + 1);
const endDefault = new Date(tomorrow);
endDefault.setDate(endDefault.getDate() + 2);

function formatDate(date) {
  return date.toISOString().split('T')[0];
}

// Build event configuration
const event = {
  slug: args.slug || 'sapphire-2026',
  name: args.name || 'SAP Sapphire 2026',
  location: args.location || 'Orlando Convention Center',
  startDate: args.startDate || formatDate(tomorrow),
  endDate: args.endDate || formatDate(endDefault),
  timezone: args.timezone || 'Europe/London',
  slotDurationMins: parseInt(args.slotDuration) || 15,
  dailyWindows: [
    {
      startTime: args.startTime || '09:00',
      endTime: args.endTime || '17:00'
    }
  ]
};

// Save event to filesystem
const fs = require('fs').promises;

async function main() {
  const eventDir = path.join(DATA_ROOT, 'events', event.slug);
  const configPath = path.join(eventDir, 'config.json');
  
  // Ensure directory exists
  await fs.mkdir(eventDir, { recursive: true });
  
  // Write config
  await fs.writeFile(configPath, JSON.stringify(event, null, 2));
  
  console.log('✅ Event created successfully!');
  console.log('');
  console.log('Event Details:');
  console.log(`  Name: ${event.name}`);
  console.log(`  Slug: ${event.slug}`);
  console.log(`  Location: ${event.location}`);
  console.log(`  Dates: ${event.startDate} to ${event.endDate}`);
  console.log(`  Hours: ${event.dailyWindows[0].startTime} - ${event.dailyWindows[0].endTime}`);
  console.log(`  Slot Duration: ${event.slotDurationMins} minutes`);
  console.log('');
  console.log('Booking URL:');
  console.log(`  http://localhost:4004/book/${event.slug}`);
  console.log('');
  console.log('Management URL:');
  console.log(`  http://localhost:4004/manage/event/${event.slug}`);
  console.log('');
  console.log(`Data stored in: ${DATA_ROOT}`);
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});

