import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import React from 'react';
import { ToastProvider } from '../../context/ToastContext';
import EventMapPage from '../../pages/EventMapPage';
import MyDayPage from '../../pages/attendee/MyDayPage';
import PrintQrSheetPage from '../../pages/organizer/PrintQrSheetPage';
import api from '../../lib/api';
import * as db from '../../lib/db';
import * as OnlineStatusHook from '../../hooks/useOnlineStatus';

// Mock API
vi.mock('../../lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn().mockResolvedValue({ data: { success: true } }),
    delete: vi.fn().mockResolvedValue({ data: { success: true } }),
  },
}));

// Mock IndexedDB
vi.mock('../../lib/db', () => ({
  getEventPack: vi.fn(),
  saveEventPack: vi.fn(),
  getLocalAgendaItems: vi.fn(),
  saveLocalAgendaItem: vi.fn(),
  removeLocalAgendaItem: vi.fn(),
}));

// Mock react-leaflet
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="map-container">{children}</div>,
  TileLayer: () => <div data-testid="tile-layer" />,
  Marker: ({ children, eventHandlers }) => (
    <div data-testid="map-marker" onClick={eventHandlers?.click}>
      {children}
    </div>
  ),
  Popup: ({ children }) => <div data-testid="map-popup">{children}</div>,
  Polyline: () => <div data-testid="map-polyline" />,
  ImageOverlay: () => <div data-testid="image-overlay" />,
  useMap: () => ({ flyTo: vi.fn(), fitBounds: vi.fn() }),
}));

// Mock QRCode
vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,mockqr'),
  },
}));

const renderWithProviders = (ui) => {
  return render(<ToastProvider>{ui}</ToastProvider>);
};

describe('Prompt 15: Attendee Navigation & Personal Agenda Suite', () => {
  const mockEvent = {
    _id: 'event-101',
    name: 'National Tech Fest 2026',
    venue: { name: 'Engineering Campus Hall', lat: 28.545, lng: 77.192 },
    map: {
      center: { lat: 28.545, lng: 77.192 },
      zoom: 17,
      levels: [
        { key: '0', label: 'Ground Floor', order: 0 },
        { key: '1', label: 'First Floor', order: 1 },
      ],
      defaultLevel: '0',
    },
    packVersion: 2,
  };

  const mockPlaces = [
    {
      _id: 'place-gate',
      name: 'Main North Gate',
      category: 'gate',
      location: { lat: 28.5448, lng: 77.1918 },
      level: '0',
      status: 'open',
      nodeId: 'node-1',
      accessibility: { stepFree: true, ramp: true },
    },
    {
      _id: 'place-audi',
      name: 'Main Auditorium',
      category: 'venue',
      location: { lat: 28.5455, lng: 77.1925 },
      level: '0',
      status: 'open',
      nodeId: 'node-3',
      accessibility: { stepFree: true, accessibleWashroom: true, lift: true },
      openingHours: { from: '08:00', to: '20:00' },
    },
    {
      _id: 'place-washroom',
      name: 'Central Washroom A',
      category: 'washroom',
      location: { lat: 28.5451, lng: 77.1921 },
      level: '0',
      status: 'open',
      nodeId: 'node-2',
      accessibility: { stepFree: true, accessibleWashroom: true },
    },
    {
      _id: 'place-lab',
      name: 'Robotics Lab 204',
      category: 'venue',
      location: { lat: 28.5456, lng: 77.1928 },
      level: '1',
      status: 'open',
      nodeId: 'node-5',
      accessibility: { stepFree: true, lift: true },
    },
  ];

  const mockNodes = [
    { _id: 'node-1', nodeId: 'node-1', location: { lat: 28.5448, lng: 77.1918 }, level: '0', kind: 'junction' },
    { _id: 'node-2', nodeId: 'node-2', location: { lat: 28.5451, lng: 77.1921 }, level: '0', kind: 'junction' },
    { _id: 'node-3', nodeId: 'node-3', location: { lat: 28.5455, lng: 77.1925 }, level: '0', kind: 'junction' },
    { _id: 'node-4', nodeId: 'node-4', location: { lat: 28.5455, lng: 77.1925 }, level: '1', kind: 'lift', connectorGroup: 'lift-main' },
    { _id: 'node-5', nodeId: 'node-5', location: { lat: 28.5456, lng: 77.1928 }, level: '1', kind: 'junction' },
  ];

  const mockEdges = [
    { _id: 'e1', from: 'node-1', to: 'node-2', lengthMeters: 45, bidirectional: true, accessible: true },
    { _id: 'e2', from: 'node-2', to: 'node-3', lengthMeters: 55, bidirectional: true, accessible: true },
    { _id: 'e3', from: 'node-3', to: 'node-4', lengthMeters: 15, bidirectional: true, accessible: true, kind: 'lift' },
    { _id: 'e4', from: 'node-4', to: 'node-5', lengthMeters: 30, bidirectional: true, accessible: true },
  ];

  const mockSubEvents = [
    {
      _id: 'sub-1',
      title: 'Opening Ceremony & Keynote',
      startTime: new Date(Date.now() + 1800000).toISOString(),
      endTime: new Date(Date.now() + 5400000).toISOString(),
      venueName: 'Main Auditorium',
      place: 'place-audi',
    },
    {
      _id: 'sub-2',
      title: 'AI Robotics Workshop',
      startTime: new Date(Date.now() + 5400000).toISOString(),
      endTime: new Date(Date.now() + 9000000).toISOString(),
      venueName: 'Robotics Lab 204',
      place: 'place-lab',
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(OnlineStatusHook, 'useOnlineStatus').mockReturnValue(true);
    db.getEventPack.mockResolvedValue(null);
    db.getLocalAgendaItems.mockResolvedValue([]);

    api.get.mockImplementation((url) => {
      if (url.includes('/map/places')) {
        return Promise.resolve({ data: { success: true, data: mockPlaces } });
      }
      if (url.includes('/map')) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              places: mockPlaces,
              nodes: mockNodes,
              edges: mockEdges,
              overlays: [],
            },
          },
        });
      }
      if (url.includes('/sub-events')) {
        return Promise.resolve({ data: { success: true, data: mockSubEvents } });
      }
      if (url.includes('/me/events/') && url.includes('/agenda')) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              { _id: 'ag-1', subEvent: mockSubEvents[0] },
              { _id: 'ag-2', subEvent: mockSubEvents[1] },
            ],
          },
        });
      }
      if (url.includes('/events/')) {
        return Promise.resolve({ data: { success: true, data: mockEvent } });
      }
      return Promise.resolve({ data: { success: true, data: [] } });
    });
  });

  describe('1. EventMapPage Participant Navigation', () => {
    it('renders search input, category chips, floor switcher, and switches to SVG schematic mode', async () => {
      renderWithProviders(
        <MemoryRouter initialEntries={['/events/event-101/map']}>
          <Routes>
            <Route path="/events/:id/map" element={<EventMapPage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/National Tech Fest 2026 Wayfinding/i)).toBeDefined();
      });

      // Check category chips
      expect(screen.getByText(/Washrooms/i)).toBeDefined();
      expect(screen.getByText(/Food/i)).toBeDefined();
      expect(screen.getByText(/First aid/i)).toBeDefined();
      expect(screen.getByText(/Gates/i)).toBeDefined();

      // Check floor switcher
      expect(screen.getByText(/Ground Floor/i)).toBeDefined();
      expect(screen.getByText(/First Floor/i)).toBeDefined();

      // Toggle to Schematic mode
      const schematicBtn = screen.getByRole('button', { name: /Schematic \(SVG\)/i });
      fireEvent.click(schematicBtn);

      expect(screen.getByRole('img', { name: /Campus schematic map/i })).toBeDefined();
    });

    it('filters places by keyword and opens place sheet with upcoming sessions', async () => {
      renderWithProviders(
        <MemoryRouter initialEntries={['/events/event-101/map']}>
          <Routes>
            <Route path="/events/:id/map" element={<EventMapPage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/National Tech Fest 2026 Wayfinding/i)).toBeDefined();
      });

      // Filter via search
      const searchInput = screen.getByPlaceholderText(/Search places/i);
      fireEvent.change(searchInput, { target: { value: 'Auditorium' } });

      // Click schematic mode to click the place
      fireEvent.click(screen.getByRole('button', { name: /Schematic \(SVG\)/i }));

      const placeEl = await screen.findByRole('button', { name: /Main Auditorium/i });
      fireEvent.click(placeEl);

      // Verify place sheet
      expect(await screen.findByRole('dialog')).toBeDefined();
      expect(screen.getByText(/Opening Ceremony & Keynote/i)).toBeDefined();
      expect(screen.getByText(/Step-free Access/i)).toBeDefined();
      expect(screen.getByRole('button', { name: /Navigate Here/i })).toBeDefined();
    });

    it('computes route and displays turn-by-turn guidance steps when start and dest are set', async () => {
      renderWithProviders(
        <MemoryRouter initialEntries={['/events/event-101/map?from=place-gate&dest=place-audi']}>
          <Routes>
            <Route path="/events/:id/map" element={<EventMapPage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/National Tech Fest 2026 Wayfinding/i)).toBeDefined();
      });

      // Route guidance panel should appear with steps
      await waitFor(() => {
        expect(screen.getByText(/via campus walkways/i)).toBeDefined();
      });

      expect(screen.getByRole('button', { name: /Standard/i })).toBeDefined();
      expect(screen.getByRole('button', { name: /Step-free/i })).toBeDefined();
      expect(screen.getByRole('button', { name: /End Route/i })).toBeDefined();
    });
  });

  describe('2. MyDayPage Personal Itinerary', () => {
    it('renders saved sessions, Next Up card, walking time, and leave-by prompt', async () => {
      renderWithProviders(
        <MemoryRouter initialEntries={['/events/event-101/my-day']}>
          <Routes>
            <Route path="/events/:id/my-day" element={<MyDayPage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/My Day at National Tech Fest 2026/i)).toBeDefined();
      });

      // Verify Next Up card
      expect(screen.getByText(/Next Up on Your Itinerary/i)).toBeDefined();
      expect(screen.getAllByText(/Opening Ceremony & Keynote/i)[0]).toBeDefined();
      expect(screen.getByText(/Leave by/i)).toBeDefined();
      expect(screen.getByText(/Day Walk Overview/i)).toBeDefined();

      // Verify session timeline
      expect(screen.getByText(/AI Robotics Workshop/i)).toBeDefined();
      expect(screen.getAllByText(/Navigate/i).length).toBeGreaterThan(0);
    });

    it('allows removing session from agenda', async () => {
      renderWithProviders(
        <MemoryRouter initialEntries={['/events/event-101/my-day']}>
          <Routes>
            <Route path="/events/:id/my-day" element={<MyDayPage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/My Day at National Tech Fest 2026/i)).toBeDefined();
      });

      const removeBtns = screen.getAllByText(/✕ Remove/i);
      fireEvent.click(removeBtns[0]);

      expect(db.removeLocalAgendaItem).toHaveBeenCalledWith('event-101', 'sub-1');
    });
  });

  describe('3. PrintQrSheetPage Organizer Signs', () => {
    it('renders physical "You Are Here" signage cards with deep links', async () => {
      renderWithProviders(
        <MemoryRouter initialEntries={['/organizer/events/event-101/map/qr-sheet']}>
          <Routes>
            <Route path="/organizer/events/:id/map/qr-sheet" element={<PrintQrSheetPage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/Print "You Are Here" Campus QR Signs/i)).toBeDefined();
      });

      // Verify sign cards rendered
      expect(screen.getAllByText(/YOU ARE HERE/i).length).toBeGreaterThanOrEqual(4);
      expect(screen.getByRole('button', { name: /Print Selected/i })).toBeDefined();
    });
  });
});
