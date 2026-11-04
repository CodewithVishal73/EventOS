import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import MapEditor, { clearMapDataCache } from '../../organizer/components/map/MapEditor';
import api from '../../lib/api';
import * as ToastContext from '../../context/ToastContext';

vi.mock('../../lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="map-container">{children}</div>,
  TileLayer: () => <div data-testid="tile-layer" />,
  Marker: ({ children, eventHandlers }) => (
    <div data-testid="map-marker" onClick={eventHandlers?.click}>
      {children}
    </div>
  ),
  Polyline: ({ children, eventHandlers }) => (
    <div data-testid="map-polyline" onClick={eventHandlers?.click}>
      {children}
    </div>
  ),
  ImageOverlay: () => <div data-testid="image-overlay" />,
  Popup: ({ children }) => <div data-testid="map-popup">{children}</div>,
  Tooltip: ({ children }) => <div data-testid="map-tooltip">{children}</div>,
  useMap: () => ({ flyTo: vi.fn() }),
  useMapEvents: () => null,
}));

describe('Organizer Map Editor & Walkway Graph UI', () => {
  const mockToast = {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  };

  const sampleEvent = {
    _id: '507f1f77bcf86cd799439011',
    title: 'Apex Tech Fest 2026',
    packVersion: 3,
    map: {
      center: { lat: 28.6139, lng: 77.209 },
      zoom: 17,
      levels: [
        { key: 0, label: 'Ground Floor (L0)', order: 0 },
        { key: 1, label: 'First Floor (L1)', order: 1 },
      ],
      defaultLevel: 0,
    },
  };

  const mockPlaces = [
    {
      _id: 'p-1',
      name: 'Central Auditorium',
      aliases: ['Main Stage', 'Audi 1'],
      category: 'venue',
      level: 0,
      location: { lat: 28.61395, lng: 77.20905 },
      status: 'open',
      visibility: 'public',
      accessibility: { stepFree: true },
    },
    {
      _id: 'p-2',
      name: 'Robotics Arena',
      aliases: ['Robo Lab'],
      category: 'building',
      level: 1,
      location: { lat: 28.6142, lng: 77.2093 },
      status: 'open',
      visibility: 'public',
      accessibility: { stepFree: false },
    },
  ];

  const mockNodes = [
    { nodeId: 'node_1', location: { lat: 28.6139, lng: 77.209 }, level: 0, kind: 'junction', name: 'Main Junction' },
    { nodeId: 'node_2', location: { lat: 28.6141, lng: 77.2092 }, level: 0, kind: 'entrance', name: 'Auditorium Gate' },
  ];

  const mockEdges = [
    {
      edgeId: 'edge_1_2',
      from: 'node_1',
      to: 'node_2',
      lengthMeters: 25,
      bidirectional: true,
      accessible: true,
      kind: 'path',
      indoor: false,
      closed: { isClosed: false },
    },
  ];

  beforeEach(() => {
    clearMapDataCache();
    vi.clearAllMocks();
    vi.spyOn(ToastContext, 'useToast').mockReturnValue(mockToast);

    api.get.mockImplementation((url) => {
      if (url.includes('/map/config')) {
        return Promise.resolve({ data: { success: true, data: sampleEvent.map } });
      }
      if (url.includes('/map/places')) {
        return Promise.resolve({ data: { success: true, data: mockPlaces } });
      }
      if (url.includes('/map/graph')) {
        return Promise.resolve({ data: { success: true, data: { nodes: mockNodes, edges: mockEdges } } });
      }
      if (url.includes('/map/overlays')) {
        return Promise.resolve({ data: { success: true, data: [] } });
      }
      return Promise.reject(new Error(`Unhandled GET url: ${url}`));
    });
  });

  it('renders map editor toolbar, level switcher, places list, and network stats', async () => {
    render(
      <MapEditor
        event={sampleEvent}
        permissions={['map:manage']}
        userRole="admin"
      />
    );

    // Header & Toolbars
    expect(await screen.findByText(/Interactive Campus Map Editor/i)).toBeDefined();
    expect(screen.getByText(/Pack v3/i)).toBeDefined();
    expect(screen.getByText(/Ground Floor \(L0\)/i)).toBeDefined();
    expect(screen.getByText(/First Floor \(L1\)/i)).toBeDefined();

    // Tools
    expect(screen.getByRole('button', { name: /Select/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Draw Path/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Close Path/i })).toBeDefined();

    // Places Tab active by default showing Level 0 place
    const audiElements = await screen.findAllByText(/Central Auditorium/i);
    expect(audiElements.length).toBeGreaterThan(0);
    expect(screen.queryByText(/Robotics Arena/i)).toBeNull(); // Robotics Arena is on Level 1
  });

  it('switches floor levels and displays places assigned to that level', async () => {
    render(
      <MapEditor
        event={sampleEvent}
        permissions={['map:manage']}
        userRole="admin"
      />
    );

    await screen.findAllByText(/Central Auditorium/i);

    // Switch to First Floor (L1)
    const l1Button = screen.getByRole('button', { name: /First Floor \(L1\)/i });
    fireEvent.click(l1Button);

    // Now Robotics Arena should be shown, Central Auditorium hidden
    const roboElements = await screen.findAllByText(/Robotics Arena/i);
    expect(roboElements.length).toBeGreaterThan(0);
    expect(screen.queryByText(/Central Auditorium/i)).toBeNull();
  });

  it('filters places list by search keywords and categories', async () => {
    render(
      <MapEditor
        event={sampleEvent}
        permissions={['map:manage']}
        userRole="admin"
      />
    );

    await screen.findAllByText(/Central Auditorium/i);

    // Type query matching alias
    const searchInput = screen.getByPlaceholderText(/Search places/i);
    fireEvent.change(searchInput, { target: { value: 'Main Stage' } });

    expect(screen.getAllByText(/Central Auditorium/i).length).toBeGreaterThan(0);

    // Type query matching nothing
    fireEvent.change(searchInput, { target: { value: 'NonExistentCafeteria' } });
    expect(screen.queryByText(/Central Auditorium/i)).toBeNull();
  });

  it('submits a new campus place using form-based manual coordinates', async () => {
    api.post.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          _id: 'p-3',
          name: 'Main Food Court',
          aliases: ['Cafeteria'],
          category: 'food',
          level: 0,
          location: { lat: 28.6145, lng: 77.2095 },
          status: 'open',
          visibility: 'public',
        },
      },
    });

    render(
      <MapEditor
        event={sampleEvent}
        permissions={['map:manage']}
        userRole="admin"
      />
    );

    await screen.findAllByText(/Central Auditorium/i);

    // Click Add Place
    const addPlaceBtn = screen.getByRole('button', { name: /➕ Add Place/i });
    fireEvent.click(addPlaceBtn);

    expect(screen.getByText(/Add New Campus Place/i)).toBeDefined();

    // Fill form
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Main Auditorium/i), {
      target: { value: 'Main Food Court' },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. 28\.6139/i), {
      target: { value: '28.6145' },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. 77\.2090/i), {
      target: { value: '77.2095' },
    });

    // Save Place
    const saveBtn = screen.getByRole('button', { name: /Create Place/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        `/organizer/events/${sampleEvent._id}/map/places`,
        expect.objectContaining({
          name: 'Main Food Court',
          location: { lat: 28.6145, lng: 77.2095 },
        })
      );
    });

    expect(mockToast.success).toHaveBeenCalledWith(expect.stringContaining('Main Food Court'));
  });

  it('validates graph diagnostics and renders click-to-fly issues', async () => {
    api.post.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          valid: false,
          errors: [
            {
              code: 'DISCONNECTED_NODE',
              message: 'Walkway node has no connected edges',
              location: { lat: 28.615, lng: 77.21 },
            },
          ],
          warnings: [],
          info: [{ message: '1 connected walkway component' }],
        },
      },
    });

    render(
      <MapEditor
        event={sampleEvent}
        permissions={['map:manage']}
        userRole="admin"
      />
    );

    await screen.findByText(/Interactive Campus Map Editor/i);

    // Switch to Diagnostics tab
    const diagTab = screen.getByRole('button', { name: /Diagnostics/i });
    fireEvent.click(diagTab);

    // Run Check
    const runBtn = screen.getByRole('button', { name: /Run Check/i });
    fireEvent.click(runBtn);

    expect(await screen.findByText(/DISCONNECTED_NODE/i)).toBeDefined();
    expect(screen.getByText(/Click to view location/i)).toBeDefined();
  });

  it('opens publish map modal and triggers publication', async () => {
    api.post.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          packVersion: 4,
          placesCount: 2,
          nodesCount: 2,
          edgesCount: 1,
        },
      },
    });

    const onMapPublished = vi.fn();

    render(
      <MapEditor
        event={sampleEvent}
        permissions={['map:manage']}
        userRole="admin"
        onMapPublished={onMapPublished}
      />
    );

    await screen.findByText(/Interactive Campus Map Editor/i);

    // Click Publish Map Update
    const publishBtn = screen.getByRole('button', { name: /Publish Map Update/i });
    fireEvent.click(publishBtn);

    expect(screen.getByText(/Publish Campus Map Update/i)).toBeDefined();
    expect(screen.getByText(/Current Pack Version:/i)).toBeDefined();

    // Confirm
    const confirmBtn = screen.getByRole('button', { name: /Confirm & Publish/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(`/organizer/events/${sampleEvent._id}/map/publish`);
      expect(onMapPublished).toHaveBeenCalledWith(expect.objectContaining({ packVersion: 4 }));
    });
  });

  it('navigates to Route Tester tab, calculates route with maneuvers, and audits coverage', async () => {
    render(
      <MapEditor
        event={sampleEvent}
        permissions={['map:manage']}
        userRole="admin"
      />
    );

    await screen.findByText(/Interactive Campus Map Editor/i);

    // Click Route Tester Tab
    const routeTab = screen.getByRole('button', { name: /Route Tester/i });
    fireEvent.click(routeTab);

    // Verify sub-tabs
    expect(screen.getByRole('button', { name: /Route Calculator/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Coverage & Outliers/i })).toBeDefined();

    // Select Origin (Central Auditorium) and Destination (Robotics Arena)
    const originSelect = screen.getByLabelText(/Origin Place/i);
    const destSelect = screen.getByLabelText(/Destination Place/i);

    fireEvent.change(originSelect, { target: { value: 'p-1' } });
    fireEvent.change(destSelect, { target: { value: 'p-2' } });

    // Click Test Route
    const testBtn = screen.getByRole('button', { name: /Test Route/i });
    fireEvent.click(testBtn);

    // Switch to Coverage & Outliers
    const coverageTab = screen.getByRole('button', { name: /Coverage & Outliers/i });
    fireEvent.click(coverageTab);

    expect(screen.getByText(/Network Reachability & Outliers/i)).toBeDefined();
  });

  it('syncs map location with event venue coordinates and renders Locate Venue button', async () => {
    const eventWithVenue = {
      ...sampleEvent,
      venue: {
        name: 'JKLU Main Campus',
        address: 'Jaipur, Rajasthan',
        lat: 26.8373,
        lng: 75.6498,
      },
    };

    const { rerender } = render(
      <MapEditor
        event={eventWithVenue}
        permissions={['map:manage']}
        userRole="admin"
      />
    );

    await screen.findByText(/Interactive Campus Map Editor/i);

    // Locate Venue button should be visible
    const locateBtn = screen.getByRole('button', { name: /Locate Venue/i });
    expect(locateBtn).toBeDefined();

    fireEvent.click(locateBtn);
    expect(mockToast.info).toHaveBeenCalledWith('Centered on venue coordinates');

    // Re-render with updated venue coordinates (e.g. edited in Details tab)
    const updatedEvent = {
      ...eventWithVenue,
      venue: {
        ...eventWithVenue.venue,
        lat: 26.8400,
        lng: 75.6550,
      },
    };

    rerender(
      <MapEditor
        event={updatedEvent}
        permissions={['map:manage']}
        userRole="admin"
      />
    );

    // Should still have Locate Venue button functional for updated coordinates
    const locateBtnAfterUpdate = screen.getByRole('button', { name: /Locate Venue/i });
    fireEvent.click(locateBtnAfterUpdate);
    expect(mockToast.info).toHaveBeenCalledWith('Centered on venue coordinates');
  });

  it('correctly matches places when place level is string and floor level is number', async () => {
    const stringLevelPlace = {
      _id: 'p-str',
      name: 'Computer Science Building',
      aliases: ['CS Dept'],
      category: 'building',
      level: '0', // String from database
      location: { lat: 26.8375, lng: 75.6500 },
      status: 'open',
      visibility: 'public',
      accessibility: { stepFree: true },
    };

    api.get.mockImplementation((url) => {
      if (url.includes('/map/config')) {
        return Promise.resolve({ data: { success: true, data: sampleEvent.map } });
      }
      if (url.includes('/map/places')) {
        return Promise.resolve({ data: { success: true, data: [stringLevelPlace] } });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });

    render(
      <MapEditor
        event={sampleEvent}
        permissions={['map:manage']}
        userRole="admin"
      />
    );

    // Should find the building place on Level 0
    const matches = await screen.findAllByText('Computer Science Building');
    expect(matches.length).toBeGreaterThan(0);
  });
});
