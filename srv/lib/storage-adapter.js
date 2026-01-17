const fs = require('fs').promises;
const path = require('path');
const os = require('os');

// Check if running on BTP with Object Store
const vcap = JSON.parse(process.env.VCAP_SERVICES || '{}');
const objectStoreBinding = vcap.objectstore && vcap.objectstore[0];
const USE_S3 = !!objectStoreBinding;

// S3 client (lazy loaded)
let s3Client = null;
let s3Bucket = null;

/**
 * Initialize S3 client from VCAP_SERVICES credentials
 */
function initS3() {
  if (s3Client) return;
  
  if (!objectStoreBinding) {
    throw new Error('No Object Store service binding found in VCAP_SERVICES');
  }

  const { S3Client } = require('@aws-sdk/client-s3');
  const creds = objectStoreBinding.credentials;

  console.log('[StorageAdapter] Initializing S3 client for bucket:', creds.bucket);

  s3Client = new S3Client({
    credentials: {
      accessKeyId: creds.access_key_id,
      secretAccessKey: creds.secret_access_key
    },
    region: creds.region || 'us-east-1',
    forcePathStyle: true
  });

  s3Bucket = creds.bucket;
}

// Local filesystem fallback for development
const DATA_ROOT = process.env.BOOKING_DATA_PATH || path.join(os.tmpdir(), 'lemongrass-booking-data');

/**
 * Storage Adapter - Uses S3 on BTP, filesystem for local development
 */
class StorageAdapter {
  constructor() {
    this.useS3 = USE_S3;
    if (this.useS3) {
      initS3();
      console.log('[StorageAdapter] Using S3 Object Store');
    } else {
      console.log('[StorageAdapter] Using local filesystem at:', DATA_ROOT);
    }
  }

  // ==================== Core Operations ====================

  /**
   * Read and parse JSON from storage
   */
  async readJSON(key) {
    try {
      if (this.useS3) {
        const { GetObjectCommand } = require('@aws-sdk/client-s3');
        const command = new GetObjectCommand({
          Bucket: s3Bucket,
          Key: key
        });
        const response = await s3Client.send(command);
        const bodyString = await response.Body.transformToString();
        return JSON.parse(bodyString);
      } else {
        const fullPath = path.join(DATA_ROOT, key);
        const content = await fs.readFile(fullPath, 'utf8');
        return JSON.parse(content);
      }
    } catch (error) {
      // Handle not found errors
      if (error.name === 'NoSuchKey' || error.Code === 'NoSuchKey' || error.code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  /**
   * Write JSON to storage
   */
  async writeJSON(key, data) {
    const content = JSON.stringify(data, null, 2);
    
    if (this.useS3) {
      const { PutObjectCommand } = require('@aws-sdk/client-s3');
      const command = new PutObjectCommand({
        Bucket: s3Bucket,
        Key: key,
        Body: content,
        ContentType: 'application/json'
      });
      await s3Client.send(command);
    } else {
      const fullPath = path.join(DATA_ROOT, key);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, content, 'utf8');
    }
  }

  /**
   * Delete an object from storage
   */
  async deleteObject(key) {
    try {
      if (this.useS3) {
        const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
        const command = new DeleteObjectCommand({
          Bucket: s3Bucket,
          Key: key
        });
        await s3Client.send(command);
        return true;
      } else {
        const fullPath = path.join(DATA_ROOT, key);
        await fs.unlink(fullPath);
        return true;
      }
    } catch (error) {
      if (error.name === 'NoSuchKey' || error.Code === 'NoSuchKey' || error.code === 'ENOENT') {
        return false;
      }
      throw error;
    }
  }

  /**
   * Check if an object exists
   */
  async exists(key) {
    try {
      if (this.useS3) {
        const { HeadObjectCommand } = require('@aws-sdk/client-s3');
        const command = new HeadObjectCommand({
          Bucket: s3Bucket,
          Key: key
        });
        await s3Client.send(command);
        return true;
      } else {
        const fullPath = path.join(DATA_ROOT, key);
        await fs.access(fullPath);
        return true;
      }
    } catch {
      return false;
    }
  }

  /**
   * List objects under a prefix
   */
  async listObjects(prefix, options = {}) {
    const { recursive = false, pattern = null } = options;

    if (this.useS3) {
      const { ListObjectsV2Command } = require('@aws-sdk/client-s3');
      const results = [];
      let continuationToken = null;

      do {
        const command = new ListObjectsV2Command({
          Bucket: s3Bucket,
          Prefix: prefix.endsWith('/') ? prefix : prefix + '/',
          Delimiter: recursive ? undefined : '/',
          ContinuationToken: continuationToken
        });

        const response = await s3Client.send(command);
        
        if (response.Contents) {
          for (const obj of response.Contents) {
            const key = obj.Key;
            if (!pattern || key.match(pattern)) {
              results.push(key);
            }
          }
        }

        continuationToken = response.NextContinuationToken;
      } while (continuationToken);

      return results;
    } else {
      // Filesystem implementation
      const fullPath = path.join(DATA_ROOT, prefix);
      
      try {
        const entries = await fs.readdir(fullPath, { withFileTypes: true });
        let results = [];

        for (const entry of entries) {
          const relativePath = path.join(prefix, entry.name);
          
          if (entry.isDirectory() && recursive) {
            const subResults = await this.listObjects(relativePath, options);
            results = results.concat(subResults);
          } else if (entry.isFile()) {
            if (!pattern || entry.name.match(pattern)) {
              results.push(relativePath);
            }
          }
        }

        return results;
      } catch (error) {
        if (error.code === 'ENOENT') {
          return [];
        }
        throw error;
      }
    }
  }

  /**
   * List "directories" under a prefix (for S3, these are common prefixes)
   */
  async listDirs(prefix) {
    if (this.useS3) {
      const { ListObjectsV2Command } = require('@aws-sdk/client-s3');
      const command = new ListObjectsV2Command({
        Bucket: s3Bucket,
        Prefix: prefix.endsWith('/') ? prefix : prefix + '/',
        Delimiter: '/'
      });

      const response = await s3Client.send(command);
      const dirs = [];

      if (response.CommonPrefixes) {
        for (const cp of response.CommonPrefixes) {
          // Extract directory name from prefix
          const dirPath = cp.Prefix.slice(0, -1); // Remove trailing /
          const dirName = dirPath.split('/').pop();
          dirs.push(dirName);
        }
      }

      return dirs;
    } else {
      const fullPath = path.join(DATA_ROOT, prefix);
      
      try {
        const entries = await fs.readdir(fullPath, { withFileTypes: true });
        return entries
          .filter(entry => entry.isDirectory())
          .map(entry => entry.name);
      } catch (error) {
        if (error.code === 'ENOENT') {
          return [];
        }
        throw error;
      }
    }
  }

  // ==================== Host Operations ====================

  async getHostProfile(hostId) {
    return this.readJSON(`hosts/${hostId}/profile.json`);
  }

  async saveHostProfile(hostId, profile) {
    await this.writeJSON(`hosts/${hostId}/profile.json`, profile);
  }

  async getHostAvailability(hostId) {
    return this.readJSON(`hosts/${hostId}/availability.json`);
  }

  async saveHostAvailability(hostId, availability) {
    await this.writeJSON(`hosts/${hostId}/availability.json`, availability);
  }

  // ==================== Token Operations ====================

  async resolveHostToken(hostToken) {
    const tokenData = await this.readJSON(`public/hostTokens/${hostToken}.json`);
    return tokenData ? tokenData.hostId : null;
  }

  async createHostToken(hostToken, hostId) {
    await this.writeJSON(`public/hostTokens/${hostToken}.json`, {
      hostId,
      createdAt: new Date().toISOString()
    });
  }

  async getHostToken(hostId) {
    const tokens = await this.listObjects('public/hostTokens', { pattern: /\.json$/ });
    for (const tokenPath of tokens) {
      const tokenData = await this.readJSON(tokenPath);
      if (tokenData && tokenData.hostId === hostId) {
        return path.basename(tokenPath, '.json');
      }
    }
    return null;
  }

  // ==================== Booking Operations ====================

  async getBooking(bookingId) {
    return this.readJSON(`bookings/${bookingId}.json`);
  }

  async saveBooking(booking) {
    const { bookingId, hostId, date } = booking;
    const [year, month, day] = date.split('-');
    
    await this.writeJSON(
      `hosts/${hostId}/bookings/${year}/${month}/${day}/${bookingId}.json`,
      booking
    );
    
    await this.writeJSON(`bookings/${bookingId}.json`, booking);
  }

  async updateBooking(booking) {
    await this.saveBooking(booking);
  }

  async getHostBookingsForDate(hostId, date) {
    const [year, month, day] = date.split('-');
    const prefix = `hosts/${hostId}/bookings/${year}/${month}/${day}`;
    
    const bookingFiles = await this.listObjects(prefix, { pattern: /\.json$/ });
    const bookings = [];
    
    for (const file of bookingFiles) {
      const booking = await this.readJSON(file);
      if (booking) {
        bookings.push(booking);
      }
    }
    
    return bookings;
  }

  async getHostBookings(hostId, options = {}) {
    const { status = null, fromDate = null, toDate = null } = options;
    const prefix = `hosts/${hostId}/bookings`;
    
    const bookingFiles = await this.listObjects(prefix, { 
      recursive: true, 
      pattern: /\.json$/ 
    });
    
    const bookings = [];
    
    for (const file of bookingFiles) {
      const booking = await this.readJSON(file);
      if (booking) {
        if (status && booking.status !== status) continue;
        if (fromDate && booking.date < fromDate) continue;
        if (toDate && booking.date > toDate) continue;
        
        bookings.push(booking);
      }
    }
    
    bookings.sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date);
      if (dateCompare !== 0) return dateCompare;
      return a.startTime.localeCompare(b.startTime);
    });
    
    return bookings;
  }

  async deleteBooking(bookingId) {
    const booking = await this.getBooking(bookingId);
    if (!booking) return false;
    
    const { hostId, date } = booking;
    const [year, month, day] = date.split('-');
    
    await this.deleteObject(
      `hosts/${hostId}/bookings/${year}/${month}/${day}/${bookingId}.json`
    );
    
    await this.deleteObject(`bookings/${bookingId}.json`);
    
    return true;
  }

  // ==================== Host Listing ====================

  async listHosts() {
    return this.listDirs('hosts');
  }

  // ==================== Event Operations ====================

  async getEvent(slug) {
    return this.readJSON(`events/${slug}/config.json`);
  }

  async saveEvent(slug, config) {
    await this.writeJSON(`events/${slug}/config.json`, { ...config, slug });
  }

  async deleteEvent(slug) {
    return this.deleteObject(`events/${slug}/config.json`);
  }

  async listEvents() {
    const slugs = await this.listDirs('events');
    const events = [];
    
    for (const slug of slugs) {
      const config = await this.getEvent(slug);
      if (config) {
        events.push(config);
      }
    }
    
    events.sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
    
    return events;
  }

  async getEventBookingsForDate(slug, date) {
    const [year, month, day] = date.split('-');
    const prefix = `events/${slug}/bookings/${year}/${month}/${day}`;
    
    const bookingFiles = await this.listObjects(prefix, { pattern: /\.json$/ });
    const bookings = [];
    
    for (const file of bookingFiles) {
      const booking = await this.readJSON(file);
      if (booking) {
        bookings.push(booking);
      }
    }
    
    return bookings;
  }

  async getEventBookings(slug, options = {}) {
    const { status = null, fromDate = null, toDate = null } = options;
    const prefix = `events/${slug}/bookings`;
    
    const bookingFiles = await this.listObjects(prefix, { 
      recursive: true, 
      pattern: /\.json$/ 
    });
    
    const bookings = [];
    
    for (const file of bookingFiles) {
      const booking = await this.readJSON(file);
      if (booking) {
        if (status && booking.status !== status) continue;
        if (fromDate && booking.date < fromDate) continue;
        if (toDate && booking.date > toDate) continue;
        
        bookings.push(booking);
      }
    }
    
    bookings.sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date);
      if (dateCompare !== 0) return dateCompare;
      return a.startTime.localeCompare(b.startTime);
    });
    
    return bookings;
  }

  async saveEventBooking(slug, booking) {
    const { bookingId, date } = booking;
    const [year, month, day] = date.split('-');
    
    await this.writeJSON(
      `events/${slug}/bookings/${year}/${month}/${day}/${bookingId}.json`,
      { ...booking, eventSlug: slug }
    );
    
    await this.writeJSON(`bookings/${bookingId}.json`, { ...booking, eventSlug: slug });
  }

  async deleteEventBooking(slug, bookingId) {
    const booking = await this.getBooking(bookingId);
    if (!booking) return false;
    
    const { date } = booking;
    const [year, month, day] = date.split('-');
    
    await this.deleteObject(
      `events/${slug}/bookings/${year}/${month}/${day}/${bookingId}.json`
    );
    
    await this.deleteObject(`bookings/${bookingId}.json`);
    
    return true;
  }

  async countEventBookings(slug) {
    const bookings = await this.getEventBookings(slug);
    return {
      total: bookings.length,
      confirmed: bookings.filter(b => b.status === 'CONFIRMED').length
    };
  }
}

// Export singleton instance
const storage = new StorageAdapter();
module.exports = storage;
module.exports.StorageAdapter = StorageAdapter;
module.exports.USE_S3 = USE_S3;
