const cds = require('@sap/cds');
const express = require('express');
const path = require('path');

// Custom server configuration
cds.on('bootstrap', (app) => {
  
  // Add custom routes for ICS download
  const storage = require('./lib/storage-adapter');
  const icsGenerator = require('./lib/ics-generator');

  // Serve static UI5 apps
  const bookAppPath = path.join(__dirname, '..', 'app', 'book', 'webapp');
  const manageAppPath = path.join(__dirname, '..', 'app', 'manage', 'webapp');

  // Serve book app - static files
  app.use('/book', express.static(bookAppPath, { index: false }));
  
  // GDPR pages - must be before :eventSlug catch-all
  app.get('/book/privacy', (req, res) => {
    res.sendFile(path.join(bookAppPath, 'index.html'));
  });
  app.get('/book/data-rights', (req, res) => {
    res.sendFile(path.join(bookAppPath, 'index.html'));
  });

  // Book app SPA routes: /book/{eventSlug} and /book/{eventSlug}/confirm/{bookingId}
  app.get('/book/:eventSlug', (req, res) => {
    res.sendFile(path.join(bookAppPath, 'index.html'));
  });
  app.get('/book/:eventSlug/confirm/:bookingId', (req, res) => {
    res.sendFile(path.join(bookAppPath, 'index.html'));
  });
  // Event-specific GDPR pages
  app.get('/book/:eventSlug/privacy', (req, res) => {
    res.sendFile(path.join(bookAppPath, 'index.html'));
  });
  app.get('/book/:eventSlug/data-rights', (req, res) => {
    res.sendFile(path.join(bookAppPath, 'index.html'));
  });

  // Serve manage app static files
  app.use('/manage', express.static(manageAppPath, { index: 'index.html' }));
  
  // Manage app SPA routes
  app.get('/manage', (req, res) => {
    res.sendFile(path.join(manageAppPath, 'index.html'));
  });
  app.get('/manage/event/new', (req, res) => {
    res.sendFile(path.join(manageAppPath, 'index.html'));
  });
  app.get('/manage/event/:slug', (req, res) => {
    res.sendFile(path.join(manageAppPath, 'index.html'));
  });
  app.get('/manage/event/:slug/edit', (req, res) => {
    res.sendFile(path.join(manageAppPath, 'index.html'));
  });
  app.get('/manage/event/:slug/bookings', (req, res) => {
    res.sendFile(path.join(manageAppPath, 'index.html'));
  });
  app.get('/manage/event/:slug/booking/:bookingId', (req, res) => {
    res.sendFile(path.join(manageAppPath, 'index.html'));
  });

  // ICS Download endpoint
  app.get('/api/public/getBookingIcs', async (req, res) => {
    try {
      const { bookingId } = req.query;
      
      if (!bookingId) {
        return res.status(400).json({ error: 'Booking ID is required' });
      }

      // Load booking
      const booking = await storage.getBooking(bookingId);
      if (!booking) {
        return res.status(404).json({ error: 'Booking not found' });
      }

      // Load event info
      const event = booking.eventSlug ? await storage.getEvent(booking.eventSlug) : null;

      // Generate ICS
      const icsContent = icsGenerator.generateEventBookingICS(booking, event);

      // Set headers for file download
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="booking-${bookingId}.ics"`);
      
      res.send(icsContent);
    } catch (error) {
      console.error('Error generating ICS:', error);
      res.status(500).json({ error: 'Failed to generate calendar invite' });
    }
  });

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });
});

module.exports = cds.server;
