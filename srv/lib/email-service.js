const nodemailer = require('nodemailer');
const icsGenerator = require('./ics-generator');

/**
 * Email Service
 * Handles sending confirmation and notification emails
 */
class EmailService {
  constructor() {
    this.transporter = null;
    this.initialized = false;
  }

  /**
   * Initialize the email transporter
   * Uses environment variables for configuration
   */
  initialize() {
    if (this.initialized) return;

    const config = {
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    };

    // Only create transporter if SMTP is configured
    if (config.host && config.auth.user) {
      this.transporter = nodemailer.createTransport(config);
      this.initialized = true;
      console.log('Email service initialized');
    } else {
      console.log('Email service not configured - emails will be skipped');
    }
  }

  /**
   * Get the "from" address for emails
   */
  getFromAddress() {
    return process.env.SMTP_FROM || 'bookings@lemongrass.com';
  }

  /**
   * Send booking confirmation email to attendee
   */
  async sendBookingConfirmation(booking, hostProfile) {
    this.initialize();
    
    if (!this.transporter) {
      console.log('Email skipped - no SMTP configured');
      return;
    }

    const { attendee, date, startTime, endTime, timezone, bookingId } = booking;
    const { displayName: hostName, meetingUrl, location } = hostProfile;

    // Generate ICS attachment
    const icsContent = icsGenerator.generateBookingICS(booking, hostProfile);

    // Format date for display
    const displayDate = new Date(date).toLocaleDateString('en-GB', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const locationInfo = location || meetingUrl || 'To be confirmed';

    const htmlBody = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: #0a6ed1; color: white; padding: 20px; text-align: center; }
    .content { padding: 20px; background: #f9f9f9; }
    .details { background: white; padding: 15px; border-radius: 5px; margin: 15px 0; }
    .details table { width: 100%; }
    .details td { padding: 8px 0; }
    .details td:first-child { font-weight: bold; width: 120px; }
    .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
    .button { display: inline-block; background: #0a6ed1; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Booking Confirmed!</h1>
    </div>
    <div class="content">
      <p>Hi ${attendee.name},</p>
      <p>Your meeting with <strong>${hostName}</strong> has been confirmed.</p>
      
      <div class="details">
        <table>
          <tr><td>Date:</td><td>${displayDate}</td></tr>
          <tr><td>Time:</td><td>${startTime} - ${endTime} (${timezone})</td></tr>
          <tr><td>Location:</td><td>${locationInfo}</td></tr>
          ${meetingUrl ? `<tr><td>Join URL:</td><td><a href="${meetingUrl}">${meetingUrl}</a></td></tr>` : ''}
          ${attendee.areasOfInterest && attendee.areasOfInterest.length > 0 ? `<tr><td>Topics:</td><td>${attendee.areasOfInterest.join(', ')}</td></tr>` : ''}
          ${attendee.notes ? `<tr><td>Notes:</td><td>${attendee.notes}</td></tr>` : ''}
        </table>
      </div>
      
      <p>A calendar invite is attached to this email. You can also add it to your calendar by downloading the .ics file.</p>
      
      <p>If you need to make any changes to your booking, please contact us.</p>
    </div>
    <div class="footer">
      <p>Booking ID: ${bookingId}</p>
      <p>This is an automated message from Lemongrass Booking System</p>
    </div>
  </div>
</body>
</html>`;

    const textBody = `
Booking Confirmed!

Hi ${attendee.name},

Your meeting with ${hostName} has been confirmed.

Date: ${displayDate}
Time: ${startTime} - ${endTime} (${timezone})
Location: ${locationInfo}
${meetingUrl ? `Join URL: ${meetingUrl}` : ''}
${attendee.areasOfInterest && attendee.areasOfInterest.length > 0 ? `Topics: ${attendee.areasOfInterest.join(', ')}` : ''}
${attendee.notes ? `Notes: ${attendee.notes}` : ''}

A calendar invite is attached to this email.

Booking ID: ${bookingId}
`;

    await this.transporter.sendMail({
      from: this.getFromAddress(),
      to: attendee.email,
      subject: `Booking Confirmed: Meeting with ${hostName} on ${displayDate}`,
      text: textBody,
      html: htmlBody,
      icalEvent: {
        method: 'REQUEST',
        content: icsContent
      },
      attachments: [{
        filename: 'invite.ics',
        content: icsContent,
        contentType: 'text/calendar'
      }]
    });

    console.log(`Confirmation email sent to ${attendee.email}`);
  }

  /**
   * Send booking notification to host
   */
  async sendHostNotification(booking, hostProfile) {
    this.initialize();
    
    if (!this.transporter || !hostProfile.email) {
      return;
    }

    const { attendee, date, startTime, endTime, timezone, bookingId } = booking;
    const { displayName: hostName } = hostProfile;

    // Generate ICS attachment
    const icsContent = icsGenerator.generateBookingICS(booking, hostProfile);

    const displayDate = new Date(date).toLocaleDateString('en-GB', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const htmlBody = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: #0a6ed1; color: white; padding: 20px; text-align: center; }
    .content { padding: 20px; background: #f9f9f9; }
    .details { background: white; padding: 15px; border-radius: 5px; margin: 15px 0; }
    .details table { width: 100%; }
    .details td { padding: 8px 0; }
    .details td:first-child { font-weight: bold; width: 120px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>New Booking</h1>
    </div>
    <div class="content">
      <p>Hi ${hostName},</p>
      <p>You have a new booking!</p>
      
      <div class="details">
        <table>
          <tr><td>Date:</td><td>${displayDate}</td></tr>
          <tr><td>Time:</td><td>${startTime} - ${endTime} (${timezone})</td></tr>
          <tr><td>Attendee:</td><td>${attendee.name}</td></tr>
          <tr><td>Email:</td><td>${attendee.email}</td></tr>
          ${attendee.company ? `<tr><td>Company:</td><td>${attendee.company}</td></tr>` : ''}
          ${attendee.jobTitle ? `<tr><td>Job Title:</td><td>${attendee.jobTitle}</td></tr>` : ''}
          ${attendee.phone ? `<tr><td>Phone:</td><td>${attendee.phone}</td></tr>` : ''}
          ${attendee.areasOfInterest && attendee.areasOfInterest.length > 0 ? `<tr><td>Interests:</td><td>${attendee.areasOfInterest.join(', ')}</td></tr>` : ''}
          ${attendee.notes ? `<tr><td>Notes:</td><td>${attendee.notes}</td></tr>` : ''}
        </table>
      </div>
    </div>
  </div>
</body>
</html>`;

    await this.transporter.sendMail({
      from: this.getFromAddress(),
      to: hostProfile.email,
      subject: `New Booking: ${attendee.name}${attendee.company ? ' (' + attendee.company + ')' : ''} on ${displayDate}`,
      html: htmlBody,
      icalEvent: {
        method: 'REQUEST',
        content: icsContent
      },
      attachments: [{
        filename: 'invite.ics',
        content: icsContent,
        contentType: 'text/calendar'
      }]
    });

    console.log(`Host notification email sent to ${hostProfile.email}`);
  }

  /**
   * Send cancellation notification to attendee
   */
  async sendCancellationNotification(booking, hostProfile) {
    this.initialize();
    
    if (!this.transporter) {
      return;
    }

    const { attendee, date, startTime, endTime, timezone, bookingId } = booking;
    const { displayName: hostName } = hostProfile;

    // Generate cancellation ICS
    const icsContent = icsGenerator.generateCancellationICS(booking, hostProfile);

    const displayDate = new Date(date).toLocaleDateString('en-GB', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const htmlBody = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: #d32f2f; color: white; padding: 20px; text-align: center; }
    .content { padding: 20px; background: #f9f9f9; }
    .details { background: white; padding: 15px; border-radius: 5px; margin: 15px 0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Booking Cancelled</h1>
    </div>
    <div class="content">
      <p>Hi ${attendee.name},</p>
      <p>Your meeting with <strong>${hostName}</strong> on <strong>${displayDate}</strong> at <strong>${startTime}</strong> has been cancelled.</p>
      
      <p>If you'd like to reschedule, please visit the booking page again.</p>
      
      <p>We apologize for any inconvenience.</p>
    </div>
  </div>
</body>
</html>`;

    await this.transporter.sendMail({
      from: this.getFromAddress(),
      to: attendee.email,
      subject: `Booking Cancelled: Meeting with ${hostName} on ${displayDate}`,
      html: htmlBody,
      icalEvent: {
        method: 'CANCEL',
        content: icsContent
      }
    });

    console.log(`Cancellation email sent to ${attendee.email}`);
  }
}

module.exports = new EmailService();

