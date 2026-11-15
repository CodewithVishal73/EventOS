import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import React from 'react';
import SchedulePage from '../../pages/SchedulePage';
import EventMapPage from '../../pages/EventMapPage';
import api from '../../lib/api';
import * as db from '../../lib/db';
import * as OnlineStatusHook from '../../hooks/useOnlineStatus';
import { features } from '../../config/features';

vi.mock('../../lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn().mockResolvedValue({ data: { success: true } }),
    delete: vi.fn().mockResolvedValue({ data: { success: true } }),
  },
}));

vi.mock('../../lib/db', () => ({
  getEventPack: vi.fn(),
  saveEventPack: vi.fn(),
  saveLocalAgendaItem: vi.fn(),
  removeLocalAgendaItem: vi.fn(),
  getLocalAgendaItems: vi.fn().mockResolvedValue([]),
}));

// Mock leaflet and react-leaflet for happy jsdom rendering
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="map-container">{children}</div>,
  TileLayer: () => <div data-testid="tile-layer" />,
  Marker: ({ children }) => <div data-testid="map-marker">{children}</div>,
  Popup: ({ children }) => <div data-testid="map-popup">{children}</div>,
  Polyline: () => <div data-testid="map-polyline" />,
  ImageOverlay: () => <div data-testid="map-overlay" />,
  useMap: () => ({ flyTo: vi.fn() }),
}));

describe('Attendee Schedule & Map Experience', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(OnlineStatusHook, 'useOnlineStatus').mockReturnValue(true);
    db.getEventPack.mockResolvedValue(null);
    localStorage.clear();
  });

  afterEach(() => {
    features.offline = false;
  });

  describe('SchedulePage', () => {
    const now = new Date();
    const pastOneHour = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
    const futureOneHour = new Date(now.getTime() + 30 * 60 * 1000).toISOString();
    const futureTwoHours = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
    const futureThreeHours = new Date(now.getTime() + 120 * 60 * 1000).toISOString();

    const mockSubEvents = [
      {
        _id: 'sub-active',
        title: 'Keynote & AI Opening',
        type: 'ceremony',
        status: 'scheduled',
        startTime: pastOneHour,
        endTime: futureOneHour,
        venueName: 'Auditorium A',
      },
      {
        _id: 'sub-next',
        title: 'Web3 & Security Workshop',
        type: 'workshop',
        status: 'scheduled',
        startTime: futureTwoHours,
        endTime: futureThreeHours,
        venueName: 'Lab 2',
      },
      {
        _id: 'sub-cancelled',
        title: 'Robo Wars Preliminary',
        type: 'competition',
        status: 'cancelled',
        startTime: futureTwoHours,
        endTime: futureThreeHours,
        venueName: 'Grounds',
      },
    ];

    it('groups sub-events by day and shows "HAPPENING NOW" and "NEXT UP" markers', async () => {
      api.get.mockImplementation((url) => {
        if (url.includes('/sub-events')) return Promise.resolve({ data: { success: true, data: mockSubEvents } });
        return Promise.resolve({ data: { success: true, data: { _id: 'ev-1', name: 'Tech Fest' } } });
      });

      render(
        <MemoryRouter initialEntries={['/events/ev-1/schedule']}>
          <Routes>
            <Route path="/events/:id/schedule" element={<SchedulePage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Keynote & AI Opening')).toBeDefined();
      });

      // Assert Happening Now badge
      expect(screen.getByText('🔴 HAPPENING NOW')).toBeDefined();

      // Assert Next Up badge
      expect(screen.getByText('⏳ NEXT UP')).toBeDefined();

      // Assert Cancelled badge
      expect(screen.getByText(/CANCELLED/i)).toBeDefined();
    });

    it('allows bookmarking sessions to personal agenda and filtering by agenda', async () => {
      api.get.mockImplementation((url) => {
        if (url.includes('/sub-events')) return Promise.resolve({ data: { success: true, data: mockSubEvents } });
        return Promise.resolve({ data: { success: true, data: { _id: 'ev-1', name: 'Tech Fest' } } });
      });

      render(
        <MemoryRouter initialEntries={['/events/ev-1/schedule']}>
          <Routes>
            <Route path="/events/:id/schedule" element={<SchedulePage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Keynote & AI Opening')).toBeDefined();
      });

      // Bookmark first item
      const bookmarkBtns = screen.getAllByRole('button', { name: /Add to personal agenda/i });
      fireEvent.click(bookmarkBtns[0]);

      // Toggle "Show My Agenda Only"
      const agendaToggle = screen.getByRole('button', { name: /My Agenda/i });
      fireEvent.click(agendaToggle);

      // Only bookmarked item should remain visible
      expect(screen.getByText('Keynote & AI Opening')).toBeDefined();
      expect(screen.queryByText('Web3 & Security Workshop')).toBeNull();
    });

    it('falls back to offline indexedDB pack when offline', async () => {
      features.offline = true;
      vi.spyOn(OnlineStatusHook, 'useOnlineStatus').mockReturnValue(false);

      db.getEventPack.mockResolvedValueOnce({
        packVersion: 1,
        subEvents: [
          {
            _id: 'sub-cached-1',
            title: 'Cached Offline Workshop',
            type: 'workshop',
            status: 'scheduled',
            startTime: '2026-11-20T10:00:00.000Z',
            endTime: '2026-11-20T12:00:00.000Z',
            venueName: 'Offline Hall',
          },
        ],
      });

      render(
        <MemoryRouter initialEntries={['/events/ev-1/schedule']}>
          <Routes>
            <Route path="/events/:id/schedule" element={<SchedulePage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Cached Offline Workshop')).toBeDefined();
      });

      expect(screen.getByText(/Offline Pack Schedule/i)).toBeDefined();
    });
  });

  describe('EventMapPage', () => {
    it('shows clean address fallback without a broken map when coordinates are missing', async () => {
      const eventNoCoords = {
        _id: 'ev-no-coords',
        name: 'Conference No GPS',
        venue: {
          name: 'College Seminar Hall',
          address: '4th Floor, Mechanical Block',
          lat: null,
          lng: null,
        },
      };

      api.get.mockImplementation((url) => {
        if (url.includes('/zones')) return Promise.resolve({ data: { success: true, data: [] } });
        if (url.includes('/sub-events')) return Promise.resolve({ data: { success: true, data: [] } });
        return Promise.resolve({ data: { success: true, data: eventNoCoords } });
      });

      render(
        <MemoryRouter initialEntries={['/events/ev-no-coords/map']}>
          <Routes>
            <Route path="/events/:id/map" element={<EventMapPage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/Venue Location:/i)).toBeDefined();
      });

      expect(screen.getByText(/College Seminar Hall/i)).toBeDefined();
      expect(screen.getByText(/4th Floor, Mechanical Block/i)).toBeDefined();
      expect(screen.queryByTestId('map-container')).toBeNull();
    });

    it('renders map container and markers when coordinates are present', async () => {
      const eventWithCoords = {
        _id: 'ev-with-coords',
        name: 'Tech Fest Live',
        venue: {
          name: 'Main Campus Quad',
          address: 'Central Campus',
          lat: 12.9716,
          lng: 77.5946,
        },
      };

      api.get.mockImplementation((url) => {
        if (url.includes('/zones')) return Promise.resolve({ data: { success: true, data: [] } });
        if (url.includes('/sub-events')) return Promise.resolve({ data: { success: true, data: [] } });
        return Promise.resolve({ data: { success: true, data: eventWithCoords } });
      });

      render(
        <MemoryRouter initialEntries={['/events/ev-with-coords/map']}>
          <Routes>
            <Route path="/events/:id/map" element={<EventMapPage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByTestId('map-container')).toBeDefined();
      });

      expect(screen.getAllByText(/Main Campus Quad/i).length).toBeGreaterThan(0);
    });
  });
});
