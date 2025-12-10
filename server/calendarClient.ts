// Google Calendar Client for DentalLeadGenius AI Demo Booking Agent
// Supports both Replit Connector (when available) and standard OAuth credentials (for Render)

import { google } from 'googleapis';

let connectionSettings: any;
let calendarEnabled = true;

function log(level: 'info' | 'warn' | 'error', message: string) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [CALENDAR] [${level.toUpperCase()}] ${message}`);
}

// Check if running on Replit with connector support
function isReplitEnvironment(): boolean {
  return !!(process.env.REPLIT_CONNECTORS_HOSTNAME && (process.env.REPL_IDENTITY || process.env.WEB_REPL_RENEWAL));
}

async function getAccessToken() {
  // PRIORITY 1: Standard OAuth credentials from env vars (for Render)
  if (process.env.GOOGLE_CALENDAR_ACCESS_TOKEN) {
    log('info', 'Using GOOGLE_CALENDAR_ACCESS_TOKEN from environment');
    return process.env.GOOGLE_CALENDAR_ACCESS_TOKEN;
  }

  // PRIORITY 2: Service account credentials (JSON file path or inline JSON)
  if (process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
    log('info', 'Using Google service account credentials');
    // Service account flow - handled differently in getUncachableGoogleCalendarClient
    return null;
  }

  // PRIORITY 3: Replit Connector
  if (isReplitEnvironment()) {
    if (connectionSettings && connectionSettings.settings.expires_at && new Date(connectionSettings.settings.expires_at).getTime() > Date.now()) {
      return connectionSettings.settings.access_token;
    }
    
    const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
    const xReplitToken = process.env.REPL_IDENTITY 
      ? 'repl ' + process.env.REPL_IDENTITY 
      : process.env.WEB_REPL_RENEWAL 
      ? 'depl ' + process.env.WEB_REPL_RENEWAL 
      : null;

    if (!xReplitToken) {
      calendarEnabled = false;
      throw new Error('Google Calendar not configured: Set GOOGLE_CALENDAR_ACCESS_TOKEN or configure in Replit');
    }

    connectionSettings = await fetch(
      'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=google-calendar',
      {
        headers: {
          'Accept': 'application/json',
          'X_REPLIT_TOKEN': xReplitToken
        }
      }
    ).then(res => res.json()).then(data => data.items?.[0]);

    const accessToken = connectionSettings?.settings?.access_token || connectionSettings.settings?.oauth?.credentials?.access_token;

    if (!connectionSettings || !accessToken) {
      calendarEnabled = false;
      throw new Error('Google Calendar not connected via Replit');
    }
    return accessToken;
  }

  calendarEnabled = false;
  throw new Error('Google Calendar not configured: Set GOOGLE_CALENDAR_ACCESS_TOKEN environment variable');
}

export function isCalendarEnabled(): boolean {
  return calendarEnabled;
}

// Get fresh Google Calendar client (never cached)
export async function getUncachableGoogleCalendarClient() {
  // Handle service account flow separately
  if (process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
    try {
      const keyData = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY);
      const auth = new google.auth.JWT({
        email: keyData.client_email,
        key: keyData.private_key,
        scopes: ['https://www.googleapis.com/auth/calendar'],
      });
      log('info', 'Calendar client created using service account');
      return google.calendar({ version: 'v3', auth });
    } catch (e) {
      log('error', `Failed to parse GOOGLE_SERVICE_ACCOUNT_KEY: ${e}`);
      throw new Error('Invalid GOOGLE_SERVICE_ACCOUNT_KEY format - must be valid JSON');
    }
  }

  // OAuth access token flow
  const accessToken = await getAccessToken();

  const oauth2Client = new google.auth.OAuth2();
  oauth2Client.setCredentials({
    access_token: accessToken
  });

  return google.calendar({ version: 'v3', auth: oauth2Client });
}

// Demo slot configuration
export const DEMO_CONFIG = {
  SLOT_DURATION_MINUTES: 30,
  BUFFER_MINUTES: 15,
  WORKING_HOURS: {
    start: 9, // 9 AM
    end: 17, // 5 PM
  },
  WORKING_DAYS: [1, 2, 3, 4, 5], // Monday to Friday
  TIMEZONE: 'America/New_York',
  CALENDAR_ID: 'primary', // Use primary calendar
};

// Get available demo slots for the next N days
export async function getAvailableSlots(daysAhead: number = 7): Promise<{ date: string; time: string; dateTime: string }[]> {
  const calendar = await getUncachableGoogleCalendarClient();
  
  const now = new Date();
  const endDate = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);
  
  // Get existing events to check for conflicts
  const events = await calendar.events.list({
    calendarId: DEMO_CONFIG.CALENDAR_ID,
    timeMin: now.toISOString(),
    timeMax: endDate.toISOString(),
    singleEvents: true,
    orderBy: 'startTime',
  });
  
  const busySlots = (events.data.items || []).map(event => ({
    start: new Date(event.start?.dateTime || event.start?.date || ''),
    end: new Date(event.end?.dateTime || event.end?.date || ''),
  }));
  
  const availableSlots: { date: string; time: string; dateTime: string }[] = [];
  
  // Generate available slots
  for (let day = 0; day < daysAhead; day++) {
    const date = new Date(now.getTime() + day * 24 * 60 * 60 * 1000);
    
    // Skip non-working days
    if (!DEMO_CONFIG.WORKING_DAYS.includes(date.getDay())) continue;
    
    // Generate slots for each hour
    for (let hour = DEMO_CONFIG.WORKING_HOURS.start; hour < DEMO_CONFIG.WORKING_HOURS.end; hour++) {
      const slotStart = new Date(date);
      slotStart.setHours(hour, 0, 0, 0);
      
      const slotEnd = new Date(slotStart.getTime() + DEMO_CONFIG.SLOT_DURATION_MINUTES * 60 * 1000);
      
      // Skip past slots
      if (slotStart < now) continue;
      
      // Check if slot conflicts with existing events
      const hasConflict = busySlots.some(busy => 
        (slotStart >= busy.start && slotStart < busy.end) ||
        (slotEnd > busy.start && slotEnd <= busy.end)
      );
      
      if (!hasConflict) {
        availableSlots.push({
          date: slotStart.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
          time: slotStart.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
          dateTime: slotStart.toISOString(),
        });
      }
    }
  }
  
  return availableSlots.slice(0, 10); // Return max 10 slots
}

// Book a demo slot
export async function bookDemoSlot(
  dateTime: string,
  clinicName: string,
  contactEmail: string,
  contactPhone?: string
): Promise<{ eventId: string; eventLink: string }> {
  const calendar = await getUncachableGoogleCalendarClient();
  
  const startTime = new Date(dateTime);
  const endTime = new Date(startTime.getTime() + DEMO_CONFIG.SLOT_DURATION_MINUTES * 60 * 1000);
  
  const event = await calendar.events.insert({
    calendarId: DEMO_CONFIG.CALENDAR_ID,
    conferenceDataVersion: 1,
    requestBody: {
      summary: `DentalLeadGenius Demo - ${clinicName}`,
      description: `Demo call with ${clinicName}\n\nContact: ${contactEmail}${contactPhone ? `\nPhone: ${contactPhone}` : ''}\n\nBooked via AI Demo Booking Agent`,
      start: {
        dateTime: startTime.toISOString(),
        timeZone: DEMO_CONFIG.TIMEZONE,
      },
      end: {
        dateTime: endTime.toISOString(),
        timeZone: DEMO_CONFIG.TIMEZONE,
      },
      attendees: [
        { email: contactEmail },
      ],
      conferenceData: {
        createRequest: {
          requestId: `demo-${Date.now()}`,
          conferenceSolutionKey: { type: 'hangoutsMeet' },
        },
      },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'email', minutes: 24 * 60 }, // 24 hours before
          { method: 'email', minutes: 60 }, // 1 hour before
          { method: 'popup', minutes: 10 }, // 10 minutes before
        ],
      },
    },
  });
  
  return {
    eventId: event.data.id || '',
    eventLink: event.data.hangoutLink || event.data.htmlLink || '',
  };
}

// Cancel a booked demo
export async function cancelDemoSlot(eventId: string): Promise<void> {
  const calendar = await getUncachableGoogleCalendarClient();
  await calendar.events.delete({
    calendarId: DEMO_CONFIG.CALENDAR_ID,
    eventId,
  });
}
