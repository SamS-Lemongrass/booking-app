const fs = require('fs').promises;
const path = require('path');
const os = require('os');

// Base path for data storage - use temp dir to avoid triggering CDS watch
const DATA_ROOT = process.env.BOOKING_DATA_PATH || path.join(os.tmpdir(), 'lemongrass-booking-data');

/**
 * Filesystem Storage Adapter
 * Provides CRUD operations for JSON objects stored in the filesystem
 */
class StorageAdapter {
  constructor(basePath = DATA_ROOT) {
    this.basePath = basePath;
  }

  /**
   * Resolve a storage path to absolute filesystem path
   */
  resolvePath(relativePath) {
    return path.join(this.basePath, relativePath);
  }

  /**
   * Ensure directory exists for a file path
   */
  async ensureDir(filePath) {
    const dir = path.dirname(filePath);
    await fs.mkdir(dir, { recursive: true });
  }

  /**
   * Read and parse JSON from storage
   * @param {string} relativePath - Path relative to data root
   * @returns {object|null} Parsed JSON or null if not found
   */
  async readJSON(relativePath) {
    try {
      const fullPath = this.resolvePath(relativePath);
      const content = await fs.readFile(fullPath, 'utf8');
      return JSON.parse(content);
    } catch (error) {
      if (error.code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  /**
   * Write JSON to storage
   * @param {string} relativePath - Path relative to data root
   * @param {object} data - Data to serialize and store
   */
  async writeJSON(relativePath, data) {
    const fullPath = this.resolvePath(relativePath);
    await this.ensureDir(fullPath);
    const content = JSON.stringify(data, null, 2);
    await fs.writeFile(fullPath, content, 'utf8');
  }

  /**
   * Delete an object from storage
   * @param {string} relativePath - Path relative to data root
   * @returns {boolean} True if deleted, false if not found
   */
  async deleteObject(relativePath) {
    try {
      const fullPath = this.resolvePath(relativePath);
      await fs.unlink(fullPath);
      return true;
    } catch (error) {
      if (error.code === 'ENOENT') {
        return false;
      }
      throw error;
    }
  }

  /**
   * Check if an object exists
   * @param {string} relativePath - Path relative to data root
   * @returns {boolean} True if exists
   */
  async exists(relativePath) {
    try {
      const fullPath = this.resolvePath(relativePath);
      await fs.access(fullPath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * List objects under a prefix (directory)
   * @param {string} prefix - Directory path relative to data root
   * @param {object} options - Options like recursive, pattern
   * @returns {string[]} Array of relative paths
   */
  async listObjects(prefix, options = {}) {
    const { recursive = false, pattern = null } = options;
    const fullPath = this.resolvePath(prefix);
    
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

  /**
   * List directories under a prefix
   * @param {string} prefix - Directory path relative to data root
   * @returns {string[]} Array of directory names
   */
  async listDirs(prefix) {
    const fullPath = this.resolvePath(prefix);
    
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

  // ==================== Host Operations ====================

  /**
   * Get host profile by host ID
   */
  async getHostProfile(hostId) {
    return this.readJSON(`hosts/${hostId}/profile.json`);
  }

  /**
   * Save host profile
   */
  async saveHostProfile(hostId, profile) {
    await this.writeJSON(`hosts/${hostId}/profile.json`, profile);
  }

  /**
   * Get host availability configuration
   */
  async getHostAvailability(hostId) {
    return this.readJSON(`hosts/${hostId}/availability.json`);
  }

  /**
   * Save host availability configuration
   */
  async saveHostAvailability(hostId, availability) {
    await this.writeJSON(`hosts/${hostId}/availability.json`, availability);
  }

  // ==================== Token Operations ====================

  /**
   * Resolve host token to host ID
   */
  async resolveHostToken(hostToken) {
    const tokenData = await this.readJSON(`public/hostTokens/${hostToken}.json`);
    return tokenData ? tokenData.hostId : null;
  }

  /**
   * Create a host token mapping
   */
  async createHostToken(hostToken, hostId) {
    await this.writeJSON(`public/hostTokens/${hostToken}.json`, {
      hostId,
      createdAt: new Date().toISOString()
    });
  }

  /**
   * Get token for a host ID (reverse lookup)
   */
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

  /**
   * Get booking by ID (from global lookup)
   */
  async getBooking(bookingId) {
    return this.readJSON(`bookings/${bookingId}.json`);
  }

  /**
   * Save booking to both host-specific and global locations
   */
  async saveBooking(booking) {
    const { bookingId, hostId, date } = booking;
    const [year, month, day] = date.split('-');
    
    // Save to host-specific location
    await this.writeJSON(
      `hosts/${hostId}/bookings/${year}/${month}/${day}/${bookingId}.json`,
      booking
    );
    
    // Save to global lookup
    await this.writeJSON(`bookings/${bookingId}.json`, booking);
  }

  /**
   * Update an existing booking
   */
  async updateBooking(booking) {
    await this.saveBooking(booking);
  }

  /**
   * Get all bookings for a host on a specific date
   */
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

  /**
   * Get all bookings for a host (optionally filtered)
   */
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
        // Apply filters
        if (status && booking.status !== status) continue;
        if (fromDate && booking.date < fromDate) continue;
        if (toDate && booking.date > toDate) continue;
        
        bookings.push(booking);
      }
    }
    
    // Sort by date and time
    bookings.sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date);
      if (dateCompare !== 0) return dateCompare;
      return a.startTime.localeCompare(b.startTime);
    });
    
    return bookings;
  }

  /**
   * Delete a booking
   */
  async deleteBooking(bookingId) {
    const booking = await this.getBooking(bookingId);
    if (!booking) return false;
    
    const { hostId, date } = booking;
    const [year, month, day] = date.split('-');
    
    // Delete from host-specific location
    await this.deleteObject(
      `hosts/${hostId}/bookings/${year}/${month}/${day}/${bookingId}.json`
    );
    
    // Delete from global lookup
    await this.deleteObject(`bookings/${bookingId}.json`);
    
    return true;
  }

  // ==================== Host Listing ====================

  /**
   * List all host IDs
   */
  async listHosts() {
    return this.listDirs('hosts');
  }

  // ==================== Event Operations ====================

  /**
   * Get event configuration by slug
   */
  async getEvent(slug) {
    return this.readJSON(`events/${slug}/config.json`);
  }

  /**
   * Save event configuration
   */
  async saveEvent(slug, config) {
    await this.writeJSON(`events/${slug}/config.json`, { ...config, slug });
  }

  /**
   * Delete an event
   */
  async deleteEvent(slug) {
    return this.deleteObject(`events/${slug}/config.json`);
  }

  /**
   * List all events
   */
  async listEvents() {
    const slugs = await this.listDirs('events');
    const events = [];
    
    for (const slug of slugs) {
      const config = await this.getEvent(slug);
      if (config) {
        events.push(config);
      }
    }
    
    // Sort by start date
    events.sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
    
    return events;
  }

  /**
   * Get all bookings for an event on a specific date
   */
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

  /**
   * Get all bookings for an event (optionally filtered)
   */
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
        // Apply filters
        if (status && booking.status !== status) continue;
        if (fromDate && booking.date < fromDate) continue;
        if (toDate && booking.date > toDate) continue;
        
        bookings.push(booking);
      }
    }
    
    // Sort by date and time
    bookings.sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date);
      if (dateCompare !== 0) return dateCompare;
      return a.startTime.localeCompare(b.startTime);
    });
    
    return bookings;
  }

  /**
   * Save booking for an event
   */
  async saveEventBooking(slug, booking) {
    const { bookingId, date } = booking;
    const [year, month, day] = date.split('-');
    
    // Save to event-specific location
    await this.writeJSON(
      `events/${slug}/bookings/${year}/${month}/${day}/${bookingId}.json`,
      { ...booking, eventSlug: slug }
    );
    
    // Also save to global lookup for easy retrieval
    await this.writeJSON(`bookings/${bookingId}.json`, { ...booking, eventSlug: slug });
  }

  /**
   * Delete an event booking
   */
  async deleteEventBooking(slug, bookingId) {
    const booking = await this.getBooking(bookingId);
    if (!booking) return false;
    
    const { date } = booking;
    const [year, month, day] = date.split('-');
    
    // Delete from event-specific location
    await this.deleteObject(
      `events/${slug}/bookings/${year}/${month}/${day}/${bookingId}.json`
    );
    
    // Delete from global lookup
    await this.deleteObject(`bookings/${bookingId}.json`);
    
    return true;
  }

  /**
   * Count bookings for an event
   */
  async countEventBookings(slug) {
    const bookings = await this.getEventBookings(slug);
    return {
      total: bookings.length,
      confirmed: bookings.filter(b => b.status === 'CONFIRMED').length
    };
  }
}

// Export singleton instance and class
const storage = new StorageAdapter();
module.exports = storage;
module.exports.StorageAdapter = StorageAdapter;
module.exports.DATA_ROOT = DATA_ROOT;

