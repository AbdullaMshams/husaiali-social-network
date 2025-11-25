// API Service for Event Management
const API_BASE = 'http://localhost:8082/api';

export interface Event {
  id: number;
  group_id: number;
  creator_id: number;
  title: string;
  description: string;
  event_time: string;
  created_at: string;
  going_count: number;
  not_going_count: number;
  maybe_count: number;
  user_response: string; // 'going', 'not_going', 'maybe', or empty
}

export interface EventsResponse {
  success: boolean;
  events: Event[];
}

export interface CreateEventResponse {
  success: boolean;
  event_id: number;
  message: string;
}

export interface RespondResponse {
  success: boolean;
  message: string;
}

export interface EventResponder {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
}

export interface RespondersResponse {
  success: boolean;
  responders: {
    going: EventResponder[];
    not_going: EventResponder[];
    maybe: EventResponder[];
  };
}

// Helper for requests with session cookies
async function fetchWithAuth(url: string, options: RequestInit = {}) {
  const response = await fetch(url, {
    ...options,
    credentials: "include", // Important for cookies
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `Request failed: ${response.status}`);
  }

  return response.json();
}

// Get all events for a specific group
export async function getGroupEvents(groupId: number): Promise<Event[]> {
  const data: EventsResponse = await fetchWithAuth(
    `${API_BASE}/groups/${groupId}/events`
  );
  return data.events || [];
}

// Create a new event
export async function createEvent(
  groupId: number,
  title: string,
  description: string,
  eventTime: string
): Promise<CreateEventResponse> {
  return await fetchWithAuth(`${API_BASE}/groups/${groupId}/events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title, description, event_time: eventTime }),
  });
}

// Respond to an event (going, not_going, maybe)
export async function respondToEvent(
  eventId: number,
  response: 'going' | 'not_going' | 'maybe'
): Promise<RespondResponse> {
  return await fetchWithAuth(`${API_BASE}/events/${eventId}/respond`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ response }),
  });
}

// Delete an event (creator only)
export async function deleteEvent(eventId: number): Promise<RespondResponse> {
  return await fetchWithAuth(`${API_BASE}/events/${eventId}`, {
    method: 'DELETE',
  });
}

// Get list of responders for an event
export async function getEventResponders(eventId: number): Promise<RespondersResponse> {
  return await fetchWithAuth(`${API_BASE}/events/${eventId}/responders`);
}
