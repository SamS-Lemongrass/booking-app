#!/usr/bin/env node

/**
 * GDPR Data Retention Cleanup Script
 * 
 * This script should be run periodically (e.g., daily via cron job) to:
 * 1. Delete or anonymize booking data older than the retention period
 * 2. Clean up orphaned consent records
 * 3. Generate audit logs of deletions
 * 
 * Usage:
 *   node scripts/gdpr-data-retention.js [--dry-run] [--days=365]
 * 
 * Options:
 *   --dry-run   Show what would be deleted without actually deleting
 *   --days=N    Override default retention period (default: 365 days)
 */

const path = require('path');

// Set up environment for storage adapter
process.env.BOOKING_DATA_PATH = process.env.BOOKING_DATA_PATH || 
    path.join(require('os').tmpdir(), 'lemongrass-booking-data');

const storage = require('../srv/lib/storage-adapter');

// Parse command line arguments
const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const daysArg = args.find(a => a.startsWith('--days='));
const RETENTION_DAYS = daysArg ? parseInt(daysArg.split('=')[1]) : 365;

// Calculate cutoff date
const now = new Date();
const cutoffDate = new Date(now.getTime() - (RETENTION_DAYS * 24 * 60 * 60 * 1000));
const cutoffDateStr = cutoffDate.toISOString().split('T')[0];

console.log('='.repeat(60));
console.log('GDPR Data Retention Cleanup');
console.log('='.repeat(60));
console.log(`Mode: ${DRY_RUN ? 'DRY RUN (no changes will be made)' : 'LIVE'}`);
console.log(`Retention Period: ${RETENTION_DAYS} days`);
console.log(`Cutoff Date: ${cutoffDateStr}`);
console.log(`Current Time: ${now.toISOString()}`);
console.log('='.repeat(60));
console.log('');

async function main() {
    const stats = {
        eventsProcessed: 0,
        hostsProcessed: 0,
        bookingsAnonymized: 0,
        bookingsDeleted: 0,
        consentsDeleted: 0,
        errors: []
    };

    try {
        // Process event bookings
        console.log('[1/3] Processing event bookings...');
        await processEventBookings(stats);
        
        // Process host bookings
        console.log('\n[2/3] Processing host bookings...');
        await processHostBookings(stats);
        
        // Clean up orphaned consents
        console.log('\n[3/3] Cleaning up consent records...');
        await cleanupConsents(stats);
        
    } catch (error) {
        stats.errors.push(`Fatal error: ${error.message}`);
        console.error('Fatal error:', error);
    }

    // Print summary
    printSummary(stats);
    
    // Write audit log
    if (!DRY_RUN) {
        await writeAuditLog(stats);
    }

    return stats.errors.length === 0 ? 0 : 1;
}

async function processEventBookings(stats) {
    try {
        const events = await storage.listEvents();
        console.log(`  Found ${events.length} events`);

        for (const event of events) {
            stats.eventsProcessed++;
            const eventEndDate = event.endDate;
            
            // Check if event is older than retention period
            if (eventEndDate && eventEndDate < cutoffDateStr) {
                console.log(`  Processing event: ${event.slug} (ended: ${eventEndDate})`);
                
                const bookings = await storage.getEventBookings(event.slug);
                console.log(`    Found ${bookings.length} bookings`);
                
                for (const booking of bookings) {
                    await processBooking(booking, 'event', event.slug, stats);
                }
            } else {
                console.log(`  Skipping event: ${event.slug} (still within retention period)`);
            }
        }
    } catch (error) {
        stats.errors.push(`Event processing error: ${error.message}`);
        console.error('  Error processing events:', error.message);
    }
}

async function processHostBookings(stats) {
    try {
        const hosts = await storage.listHosts();
        console.log(`  Found ${hosts.length} hosts`);

        for (const hostId of hosts) {
            stats.hostsProcessed++;
            console.log(`  Processing host: ${hostId}`);
            
            const bookings = await storage.getHostBookings(hostId, {
                toDate: cutoffDateStr
            });
            
            console.log(`    Found ${bookings.length} bookings older than cutoff`);
            
            for (const booking of bookings) {
                await processBooking(booking, 'host', hostId, stats);
            }
        }
    } catch (error) {
        stats.errors.push(`Host processing error: ${error.message}`);
        console.error('  Error processing hosts:', error.message);
    }
}

async function processBooking(booking, type, identifier, stats) {
    const bookingDate = booking.date;
    
    // Only process if booking is older than cutoff
    if (bookingDate >= cutoffDateStr) {
        return;
    }

    const status = booking.status || 'CONFIRMED';
    
    // For cancelled bookings, we can delete entirely
    if (status === 'CANCELLED') {
        console.log(`      Deleting cancelled booking: ${booking.bookingId}`);
        if (!DRY_RUN) {
            try {
                if (type === 'event') {
                    await storage.deleteEventBooking(identifier, booking.bookingId);
                } else {
                    await storage.deleteBooking(booking.bookingId);
                }
                stats.bookingsDeleted++;
            } catch (error) {
                stats.errors.push(`Delete error ${booking.bookingId}: ${error.message}`);
            }
        } else {
            stats.bookingsDeleted++;
        }
    } else {
        // For confirmed/completed bookings, anonymize instead of delete
        console.log(`      Anonymizing booking: ${booking.bookingId}`);
        if (!DRY_RUN) {
            try {
                const anonymizedBooking = {
                    ...booking,
                    attendee: {
                        name: '[RETENTION_EXPIRED]',
                        email: '[RETENTION_EXPIRED]',
                        company: null,
                        jobTitle: null,
                        phone: null,
                        areasOfInterest: [],
                        notes: null
                    },
                    anonymizedAt: now.toISOString(),
                    anonymizationReason: 'GDPR data retention policy'
                };

                if (type === 'event') {
                    await storage.saveEventBooking(identifier, anonymizedBooking);
                } else {
                    await storage.saveBooking(anonymizedBooking);
                }
                stats.bookingsAnonymized++;
            } catch (error) {
                stats.errors.push(`Anonymize error ${booking.bookingId}: ${error.message}`);
            }
        } else {
            stats.bookingsAnonymized++;
        }
    }
}

async function cleanupConsents(stats) {
    try {
        // List all consent directories
        const consentDirs = await storage.listDirs('gdpr/consents');
        console.log(`  Found ${consentDirs.length} consent record directories`);

        for (const emailDir of consentDirs) {
            const consentFiles = await storage.listObjects(`gdpr/consents/${emailDir}`, { 
                pattern: /\.json$/ 
            });
            
            for (const file of consentFiles) {
                const consent = await storage.readJSON(file);
                if (!consent) continue;

                // Check if consent record is older than retention period
                const consentDate = consent.timestamp ? 
                    consent.timestamp.split('T')[0] : null;
                
                if (consentDate && consentDate < cutoffDateStr) {
                    console.log(`    Deleting old consent: ${file}`);
                    if (!DRY_RUN) {
                        await storage.deleteObject(file);
                    }
                    stats.consentsDeleted++;
                }
            }
        }
    } catch (error) {
        // Consent cleanup is not critical
        console.log('  Note: Consent cleanup skipped (may not exist)');
    }
}

function printSummary(stats) {
    console.log('\n' + '='.repeat(60));
    console.log('SUMMARY');
    console.log('='.repeat(60));
    console.log(`Events processed:       ${stats.eventsProcessed}`);
    console.log(`Hosts processed:        ${stats.hostsProcessed}`);
    console.log(`Bookings anonymized:    ${stats.bookingsAnonymized}`);
    console.log(`Bookings deleted:       ${stats.bookingsDeleted}`);
    console.log(`Consent records deleted: ${stats.consentsDeleted}`);
    console.log(`Errors:                 ${stats.errors.length}`);
    
    if (stats.errors.length > 0) {
        console.log('\nErrors:');
        stats.errors.forEach((e, i) => console.log(`  ${i + 1}. ${e}`));
    }
    
    if (DRY_RUN) {
        console.log('\n*** DRY RUN - No changes were made ***');
    }
    
    console.log('='.repeat(60));
}

async function writeAuditLog(stats) {
    const auditLog = {
        runAt: now.toISOString(),
        cutoffDate: cutoffDateStr,
        retentionDays: RETENTION_DAYS,
        stats: stats,
        success: stats.errors.length === 0
    };

    const logId = now.toISOString().replace(/[:.]/g, '-');
    await storage.writeJSON(`gdpr/audit-logs/retention-${logId}.json`, auditLog);
    console.log(`\nAudit log written: gdpr/audit-logs/retention-${logId}.json`);
}

// Run the script
main()
    .then(exitCode => process.exit(exitCode))
    .catch(error => {
        console.error('Unexpected error:', error);
        process.exit(1);
    });
