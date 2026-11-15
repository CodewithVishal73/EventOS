import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import React from 'react';
import EventsPage from '../../pages/EventsPage';
import api from '../../lib/api';
import * as db from '../../lib/db';
import * as AuthContext from '../../context/AuthContext';
import * as ToastContext from '../../context/ToastContext';
import * as OnlineStatusHook from '../../hooks/useOnlineStatus';
import { features } from '../../config/features';

vi.mock('../../lib/api', () => ({
  default: {
    get: vi.fn(),
  },
}));

vi.mock('../../lib/db', () => ({
  getAllEventPacks: vi.fn(),
  getEventPack: vi.fn(),
  saveEventPack: vi.fn(),
}));

describe('Attendee EventsPage', () => {
  const mockToast = {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  };

  const sampleEvents = [
    {
      _id: 'ev1',
      name: 'Hackathon 2026',
      tagline: 'Annual Tech Hackathon',
      eventType: 'hackathon',
      status: 'published',
      visibility: 'public',
      startDate: '2026-11-20T09:00:00.000Z',
      endDate: '2026-11-21T18:00:00.000Z',
      venue: { name: 'Main Campus Auditorium' },
    },
    {
      _id: 'ev2',
      name: 'Robotics Workshop',
      tagline: 'Autonomous drones',
      eventType: 'workshop',
      status: 'live',
      visibility: 'college',
      college: { _id: 'col123', name: 'MIT College of Engineering' },
      startDate: '2026-11-25T10:00:00.000Z',
      endDate: '2026-11-25T17:00:00.000Z',
      venue: { name: 'Robotics Lab 3' },
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(ToastContext, 'useToast').mockReturnValue(mockToast);
    vi.spyOn(OnlineStatusHook, 'useOnlineStatus').mockReturnValue(true);
  });

  it('hides the "My College Only" toggle for unaffiliated users', async () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: { _id: 'u1', name: 'Student 1', role: 'attendee', college: null },
    });
    api.get.mockResolvedValueOnce({
      data: { success: true, data: sampleEvents, pagination: { total: 2, pages: 1 } },
    });

    render(
      <BrowserRouter>
        <EventsPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Hackathon 2026')).toBeDefined();
    });

    expect(screen.queryByLabelText(/My College Events Only/i)).toBeNull();
  });

  it('shows the "My College Only" toggle for affiliated users', async () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: {
        _id: 'u2',
        name: 'Student 2',
        role: 'attendee',
        college: { _id: 'col123', name: 'MIT College of Engineering' },
      },
    });
    api.get.mockResolvedValueOnce({
      data: { success: true, data: sampleEvents, pagination: { total: 2, pages: 1 } },
    });

    render(
      <BrowserRouter>
        <EventsPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Hackathon 2026')).toBeDefined();
    });

    expect(screen.getByLabelText(/My College Events Only/i)).toBeDefined();
  });

  it('builds query parameters correctly on search and filter change', async () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: null,
    });
    api.get.mockResolvedValue({
      data: { success: true, data: sampleEvents, pagination: { total: 2, pages: 1 } },
    });

    render(
      <BrowserRouter>
        <EventsPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Hackathon 2026')).toBeDefined();
    });

    // Type in search box
    const searchInput = screen.getByPlaceholderText(/Search events/i);
    fireEvent.change(searchInput, { target: { value: 'Hackathon' } });

    // Submit form
    const searchBtn = screen.getByRole('button', { name: /^Search$/i });
    fireEvent.click(searchBtn);

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining('q=Hackathon'));
    });
  });

  it('renders an empty state with helpful message when no events match', async () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: null,
    });
    api.get.mockResolvedValueOnce({
      data: { success: true, data: [], pagination: { total: 0, pages: 1 } },
    });

    render(
      <BrowserRouter>
        <EventsPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No events match your criteria/i)).toBeDefined();
    });
  });

  afterEach(() => {
    features.offline = false;
  });

  it('renders cached packs from IndexedDB when offline with "Offline" badge', async () => {
    features.offline = true;
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: null,
    });
    vi.spyOn(OnlineStatusHook, 'useOnlineStatus').mockReturnValue(false);

    vi.spyOn(db, 'getAllEventPacks').mockResolvedValueOnce([
      {
        packVersion: 3,
        event: {
          _id: 'ev-offline',
          name: 'Offline Fest 2026',
          tagline: 'Cached offline fest',
          eventType: 'fest',
          status: 'live',
          visibility: 'public',
          startDate: '2026-11-20T09:00:00.000Z',
          endDate: '2026-11-21T18:00:00.000Z',
          venue: { name: 'Sports Complex' },
        },
      },
    ]);

    render(
      <BrowserRouter>
        <EventsPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Offline Fest 2026')).toBeDefined();
    });

    expect(screen.getByText(/Offline Mode/i)).toBeDefined();
    expect(screen.getAllByText(/Offline/i).length).toBeGreaterThan(0);
  });
});
