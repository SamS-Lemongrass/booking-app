# CAP CDS Development Learnings

This document captures key learnings from building the Lemongrass Booking App with SAP CAP (Cloud Application Programming Model).

---

## Table of Contents

1. [Project Setup](#project-setup)
2. [CDS Service Definitions](#cds-service-definitions)
3. [OData vs REST API Calls](#odata-vs-rest-api-calls)
4. [Custom Server Configuration](#custom-server-configuration)
5. [Filesystem Storage (No Database)](#filesystem-storage-no-database)
6. [UI5 Integration](#ui5-integration)
7. [Common Pitfalls & Solutions](#common-pitfalls--solutions)

---

## Project Setup

### Initial Setup

```bash
# Create project directory
mkdir booking-app && cd booking-app

# Initialize with CAP (if cds CLI available)
npx cds init

# Or manually create package.json
npm init -y
npm install @sap/cds express uuid
npm install -D @sap/cds-dk
```

### Project Structure

```
booking-app/
├── app/                    # UI5 frontend applications
│   ├── book/webapp/        # External booking app
│   └── manage/webapp/      # Staff management app
├── srv/                    # CAP services
│   ├── lib/                # Custom libraries
│   │   ├── storage-adapter.js
│   │   ├── slot-generator.js
│   │   └── email-service.js
│   ├── public-service.cds  # Service definition
│   ├── public-service.js   # Service implementation
│   ├── host-service.cds
│   ├── host-service.js
│   └── server.js           # Custom server config
├── data/                   # JSON file storage
│   └── hosts/
├── scripts/                # Utility scripts
└── package.json
```

### Key package.json Configuration

```json
{
  "cds": {
    "requires": {
      "db": {
        "kind": "fs"
      }
    }
  }
}
```

---

## CDS Service Definitions

### Basic Service Structure

```cds
/**
 * Service definition with custom path
 */
service PublicBookingService @(path: '/api/public') {
  
  // Custom types for request/response
  type HostProfile {
    hostId: String;
    displayName: String;
    timezone: String;
    slotDurationMins: Integer;
  }

  type Attendee {
    name: String not null;
    email: String not null;
    company: String;
    areasOfInterest: array of String;  // Arrays supported!
  }

  // Functions = GET operations (read-only)
  function getHost(hostToken: String) returns HostProfile;
  function getSlots(hostId: String, date: Date) returns SlotsResponse;

  // Actions = POST operations (can modify data)
  action createBooking(hostId: String, booking: BookingRequest) returns BookingConfirmation;
}
```

### Key CDS Concepts

| Concept | Usage | HTTP Method |
|---------|-------|-------------|
| `function` | Read-only operations | GET |
| `action` | Operations that modify data | POST |
| `type` | Custom structured types | N/A |
| `entity` | Database entities (with CRUD) | All |
| `array of X` | Array/list types | N/A |

### Service Implementation (JavaScript)

```javascript
// srv/public-service.js
module.exports = function (srv) {
  
  // Handler for function (GET)
  srv.on('getHost', async (req) => {
    const { hostToken } = req.data;  // Parameters from req.data
    
    if (!hostToken) {
      req.error(400, 'Host token is required');
      return;
    }
    
    // Return data directly - CAP wraps in OData response
    return {
      hostId: 'xxx',
      displayName: 'Host Name'
    };
  });

  // Handler for action (POST)
  srv.on('createBooking', async (req) => {
    const { hostId, booking } = req.data;
    
    // Validate
    if (!booking?.attendee?.email) {
      req.error(400, 'Email is required');
      return;
    }
    
    // Process and return
    return { bookingId: 'new-id', status: 'CONFIRMED' };
  });
};
```

---

## OData vs REST API Calls

### ⚠️ CRITICAL: CAP Uses OData V4 Syntax

CAP exposes services using **OData V4** protocol, NOT traditional REST query parameters.

### Function Calls (GET)

```javascript
// ❌ WRONG - REST style (will return 400 error)
fetch('/api/public/getHost?hostToken=abc123')

// ✅ CORRECT - OData V4 function syntax
fetch("/api/public/getHost(hostToken='abc123')")

// Multiple parameters
fetch("/api/public/getSlots(hostId='booth-1',date=2026-01-16)")

// Note: String params need quotes, dates don't
```

### ⚠️ ALL Parameters Required!

OData V4 requires ALL function parameters to be provided, even optional ones. Use `null` for unset values:

```javascript
// CDS: function getSlots(hostToken: String, hostId: String, date: Date)

// ❌ WRONG - Missing hostToken parameter
fetch("/api/public/getSlots(hostId='booth',date=2026-01-27)")
// Error: "No function for 'getSlots' found for parameter names 'hostId,date'"

// ✅ CORRECT - Include all params, use null for unused
fetch("/api/public/getSlots(hostToken=null,hostId='booth',date=2026-01-27)")
```

### Action Calls (POST)

```javascript
// Actions use POST to the action URL with JSON body
fetch('/api/public/createBooking', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    hostId: 'booth-1',
    booking: {
      date: '2026-01-16',
      startTime: '09:00',
      attendee: { name: 'John', email: 'john@example.com' }
    }
  })
})
```

### OData Response Format

```json
{
  "@odata.context": "$metadata#PublicBookingService.HostProfile",
  "hostId": "lg-booth",
  "displayName": "Lemongrass Booth",
  "timezone": "Europe/London"
}
```

---

## Custom Server Configuration

### srv/server.js

```javascript
const cds = require('@sap/cds');
const express = require('express');
const path = require('path');

cds.on('bootstrap', (app) => {
  
  // Serve static UI5 apps
  const bookAppPath = path.join(__dirname, '..', 'app', 'book', 'webapp');
  app.use('/book', express.static(bookAppPath, { index: 'index.html' }));
  
  // SPA fallback for clean URLs
  app.get('/book', (req, res) => {
    res.sendFile(path.join(bookAppPath, 'index.html'));
  });

  // Custom REST endpoints (bypass OData)
  app.get('/api/public/getBookingIcs', async (req, res) => {
    const { bookingId } = req.query;  // Traditional query params work here!
    // ... generate ICS file
    res.setHeader('Content-Type', 'text/calendar');
    res.send(icsContent);
  });

  // Health check
  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });
});

module.exports = cds.server;
```

### Key Points

1. Use `cds.on('bootstrap', (app) => {})` to customize Express app
2. Static files must be served BEFORE SPA fallback routes
3. Custom endpoints bypass OData and can use query params
4. Always export `cds.server` at the end

---

## Filesystem Storage (No Database)

When not using a database, implement a custom storage adapter:

### srv/lib/storage-adapter.js

```javascript
const fs = require('fs').promises;
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');

module.exports = {
  async getHostProfile(hostId) {
    const filePath = path.join(DATA_DIR, 'hosts', hostId, 'profile.json');
    try {
      const data = await fs.readFile(filePath, 'utf8');
      return JSON.parse(data);
    } catch (err) {
      return null;
    }
  },

  async saveBooking(booking) {
    const dir = path.join(DATA_DIR, 'bookings', booking.hostId);
    await fs.mkdir(dir, { recursive: true });
    const filePath = path.join(dir, `${booking.bookingId}.json`);
    await fs.writeFile(filePath, JSON.stringify(booking, null, 2));
  },

  async resolveHostToken(token) {
    const mappingPath = path.join(DATA_DIR, 'host-tokens.json');
    try {
      const data = await fs.readFile(mappingPath, 'utf8');
      const mapping = JSON.parse(data);
      return mapping[token] || null;
    } catch (err) {
      return null;
    }
  }
};
```

### Directory Structure

```
data/
├── hosts/
│   └── lg-booth/
│       ├── profile.json
│       └── availability.json
├── bookings/
│   └── lg-booth/
│       └── {bookingId}.json
└── host-tokens.json
```

---

## UI5 Integration

### index.html Setup

```html
<!DOCTYPE html>
<html>
<head>
    <script
        id="sap-ui-bootstrap"
        src="https://sapui5.hana.ondemand.com/resources/sap-ui-core.js"
        data-sap-ui-theme="sap_horizon"
        data-sap-ui-libs="sap.m, sap.ui.core"
        data-sap-ui-async="true"
        data-sap-ui-resourceroots='{"lemongrass.booking.book": "./"}'
        data-sap-ui-oninit="module:sap/ui/core/ComponentSupport">
    </script>
</head>
<body class="sapUiBody">
    <div data-sap-ui-component
         data-name="lemongrass.booking.book"
         data-id="container"
         style="height: 100%">
    </div>
</body>
</html>
```

### manifest.json Routing (Clean URLs)

```json
{
  "sap.ui5": {
    "routing": {
      "config": {
        "routerClass": "sap.m.routing.Router",
        "async": true
      },
      "routes": [
        {
          "pattern": "",
          "name": "host",
          "target": "host"
        },
        {
          "pattern": "confirm/{bookingId}",
          "name": "confirmation",
          "target": "confirmation"
        }
      ]
    }
  }
}
```

### Controller API Calls

```javascript
// In UI5 controller - use OData function syntax!
_loadHost: function () {
    var that = this;
    
    fetch("/api/public/getHostById(hostId='" + this._hostId + "')")
        .then(function (response) {
            return response.json();
        })
        .then(function (data) {
            // data contains the OData response
            that.getView().getModel().setProperty("/host", data);
        });
}
```

---

## Common Pitfalls & Solutions

### 1. "Could not find function for function import"

**Cause:** Using REST query params instead of OData syntax

```javascript
// ❌ Wrong
fetch('/api/public/getHost?hostToken=abc')

// ✅ Correct
fetch("/api/public/getHost(hostToken='abc')")
```

### 2. Server Not Picking Up CDS Changes

**Solution:** Restart the server completely

```bash
# Stop any running processes on port 4004
# Windows PowerShell:
Get-NetTCPConnection -LocalPort 4004 | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }

# Then restart
npx cds watch
```

### 3. "Package '@sap/cds' loaded from different installations"

**Cause:** Multiple node_modules directories

**Solution:**
```bash
# Remove all node_modules
rm -rf node_modules
rm -rf srv/node_modules

# Reinstall from project root only
npm install
```

### 4. UI5 BusyIndicator Size Error

```xml
<!-- ❌ Wrong - "Medium" is not a valid CSSSize -->
<BusyIndicator size="Medium" />

<!-- ✅ Correct - use CSS size value -->
<BusyIndicator size="1rem" />
```

### 5. UI5 Calendar Invalid Properties

```xml
<!-- ❌ These properties may not exist on unified:Calendar -->
<unified:Calendar startDate="{/date}" minDate="{/min}" />

<!-- ✅ Set constraints programmatically in controller instead -->
<unified:Calendar id="calendar" select="onDateSelect" />
```

### 6. Static Files Return HTML Instead of JS

**Cause:** SPA fallback catching static file requests

```javascript
// ❌ Wrong order - fallback catches everything
app.get('/book/*', (req, res) => res.sendFile('index.html'));
app.use('/book', express.static(bookPath));

// ✅ Correct order - static first, then specific fallback
app.use('/book', express.static(bookPath, { index: 'index.html' }));
app.get('/book', (req, res) => res.sendFile('index.html'));
```

---

## Running the Application

```bash
# Development with hot reload
npx cds watch

# Server starts at http://localhost:4004
# - /book         → Booking UI
# - /manage       → Management UI  
# - /api/public   → Public API (OData)
# - /api/host     → Host Management API (OData)
```

---

## Useful CDS Commands

```bash
# Compile CDS to see generated model
npx cds compile srv/public-service.cds

# Watch with verbose logging
DEBUG=cds npx cds watch

# Build for production
npx cds build
```

---

## Summary

| Topic | Key Learning |
|-------|--------------|
| API Syntax | Use OData V4 function syntax: `func(param='value')` |
| Functions | Read-only, GET, params in parentheses |
| Actions | Modify data, POST, JSON body |
| Custom Routes | Add in `cds.on('bootstrap')`, bypass OData |
| Static Files | Serve before SPA fallbacks |
| Restart | Required after CDS file changes |

---

*Document created from learnings during Lemongrass Booking App development, January 2026*

