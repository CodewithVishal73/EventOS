import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import React from 'react';
import EventDetailPage from '../../pages/EventDetailPage';
import api from '../../lib/api';
import * as db from '../../lib/db';
import * as AuthContext from '../../context/AuthContext';
import * as ToastContext from '../../context/ToastContext';
import * as OnlineStatusHook from '../../hooks/useOnlineStatus';
import { features } from '../../config/features';

vi.mock('../../lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('../../lib/db', () => ({
  getEventPack: vi.fn(),
  saveEventPack: vi.fn(),
}));

describe('Attendee EventDetailPage', () => {
  const mockToast = {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  };

  const baseEvent = {
    _id: 'ev-test-123',
    name: 'Hackathon 2026',
    tagline: 'Annual Tech Hackathon',
    eventType: 'hackathon',
    status: 'published',
    visibility: 'public',
    startDate: '2026-11-20T09:00:00.000Z',
    endDate: '2026-11-21T18:00:00.000Z',
    venue: { name: 'Main Campus Auditorium', address: 'Tech Block 1', lat: 12.9716, lng: 77.5946 },
    registration: { mode: 'internal', maxAttendees: 100 },
    registrationCount: 10,
    isRegistered: false,
    enabledSections: { schedule: true, map: true, rules: true, incidents: true },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(ToastContext, 'useToast').mockReturnValue(mockToast);
    vi.spyOn(OnlineStatusHook, 'useOnlineStatus').mockReturnValue(true);
    db.getEventPack.mockResolvedValue(null);
  });

  const renderPage = () => {
    return render(
      <MemoryRouter initialEntries={['/events/ev-test-123']}>
        <Routes>
          <Route path="/events/:id" element={<EventDetailPage />} />
        </Routes>
      </MemoryRouter>
    );
  };

  it('shows "Email Verification Required" banner when attendee is not verified', async () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: { _id: 'u1', name: 'John Doe', email: 'john@mit.edu', emailVerifiedAt: null },
    });

    api.get.mockImplementation((url) => {
      if (url.includes('/announcements')) return Promise.resolve({ data: { success: true, data: [] } });
      return Promise.resolve({ data: { success: true, data: baseEvent } });
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/Email Verification Required/i)).toBeDefined();
    });
    expect(screen.getByText(/Go to Profile to Verify/i)).toBeDefined();
  });

  it('shows open register button when verified user views an open internal event', async () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: { _id: 'u1', name: 'John Doe', email: 'john@mit.edu', emailVerifiedAt: '2026-01-01' },
    });

    api.get.mockImplementation((url) => {
      if (url.includes('/announcements')) return Promise.resolve({ data: { success: true, data: [] } });
      return Promise.resolve({ data: { success: true, data: baseEvent } });
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Register for Event/i })).toBeDefined();
    });
  });

  it('shows "Capacity Reached" disabled button when maxAttendees limit is reached', async () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: { _id: 'u1', name: 'John Doe', email: 'john@mit.edu', emailVerifiedAt: '2026-01-01' },
    });

    const fullEvent = {
      ...baseEvent,
      registrationCount: 100,
      registration: { mode: 'internal', maxAttendees: 100 },
    };

    api.get.mockImplementation((url) => {
      if (url.includes('/announcements')) return Promise.resolve({ data: { success: true, data: [] } });
      return Promise.resolve({ data: { success: true, data: fullEvent } });
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/Registration Full \/ Capacity Reached/i)).toBeDefined();
    });
  });

  it('shows external registration link when registration mode is external', async () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: { _id: 'u1', name: 'John Doe', email: 'john@mit.edu', emailVerifiedAt: '2026-01-01' },
    });

    const externalEvent = {
      ...baseEvent,
      registration: { mode: 'external', externalUrl: 'https://hackathon.external.org' },
    };

    api.get.mockImplementation((url) => {
      if (url.includes('/announcements')) return Promise.resolve({ data: { success: true, data: [] } });
      return Promise.resolve({ data: { success: true, data: externalEvent } });
    });

    renderPage();

    await waitFor(() => {
      const link = screen.getByText(/Register on External Site/i);
      expect(link).toBeDefined();
      expect(link.getAttribute('href')).toBe('https://hackathon.external.org');
    });
  });

  it('shows "Registration Closed" when closesAt date is in the past', async () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: { _id: 'u1', name: 'John Doe', email: 'john@mit.edu', emailVerifiedAt: '2026-01-01' },
    });

    const pastEvent = {
      ...baseEvent,
      registration: { mode: 'internal', closesAt: '2020-01-01T00:00:00.000Z' },
    };

    api.get.mockImplementation((url) => {
      if (url.includes('/announcements')) return Promise.resolve({ data: { success: true, data: [] } });
      return Promise.resolve({ data: { success: true, data: pastEvent } });
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/Registration Closed/i)).toBeDefined();
    });
  });

  it('shows "You Are Registered" state with link to ticket when isRegistered is true', async () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: { _id: 'u1', name: 'John Doe', email: 'john@mit.edu', emailVerifiedAt: '2026-01-01' },
    });

    const registeredEvent = {
      ...baseEvent,
      isRegistered: true,
    };

    api.get.mockImplementation((url) => {
      if (url.includes('/announcements')) return Promise.resolve({ data: { success: true, data: [] } });
      return Promise.resolve({ data: { success: true, data: registeredEvent } });
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/You Are Registered!/i)).toBeDefined();
      expect(screen.getByText(/View My Pass/i)).toBeDefined();
    });
  });

  afterEach(() => {
    features.offline = false;
  });

  it('downloads event pack for offline viewing on button click', async () => {
    features.offline = true;
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: null,
    });

    api.get.mockImplementation((url) => {
      if (url.includes('/announcements')) return Promise.resolve({ data: { success: true, data: [] } });
      if (url.includes('/pack')) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              packVersion: 2,
              event: baseEvent,
              subEvents: [],
              faqs: [],
            },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: baseEvent } });
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/Download Event Pack/i)).toBeDefined();
    });

    const downloadBtn = screen.getByRole('button', { name: /Download Event Pack/i });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(db.saveEventPack).toHaveBeenCalledWith(
        expect.objectContaining({ packVersion: 2, event: expect.objectContaining({ name: 'Hackathon 2026' }) })
      );
      expect(mockToast.success).toHaveBeenCalledWith('Event Pack Saved! 📦', expect.any(String));
    });
  });
});
