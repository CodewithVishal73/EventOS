import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import TabOperations from '../../organizer/pages/workspace/TabOperations';
import VolunteerPortalPage from '../../pages/VolunteerPortalPage';
import MyReportsPage from '../../pages/MyReportsPage';
import api from '../../lib/api';
import * as AuthContext from '../../context/AuthContext';
import * as ToastContext from '../../context/ToastContext';
import * as SocketContext from '../../context/SocketContext';

vi.mock('../../lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../../lib/db', () => ({
  addToSyncQueue: vi.fn(),
}));

describe('Prompt 8 Client Operations Suite', () => {
  const mockToast = {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  };

  const mockSocket = {
    connected: true,
    socket: {
      on: vi.fn(),
      off: vi.fn(),
      emit: vi.fn(),
    },
    joinOps: vi.fn(),
    leaveOps: vi.fn(),
  };

  const sampleEvent = {
    _id: 'evt_123',
    name: 'Hackathon Ops',
  };

  const sampleIncidents = [
    {
      _id: 'inc_1',
      title: 'Power Failure in Lab B',
      description: 'Main breakers tripped',
      location: 'Lab B North Wall',
      priority: 'critical',
      status: 'reported',
      type: 'infrastructure',
      createdAt: new Date().toISOString(),
      timeline: [{ status: 'reported', note: 'Reported', at: new Date().toISOString() }],
    },
    {
      _id: 'inc_2',
      title: 'Lost Backpack',
      description: 'Blue Nike bag found near Gate 1',
      location: 'Gate 1 Entry',
      priority: 'low',
      status: 'assigned',
      type: 'lost-found',
      createdAt: new Date().toISOString(),
      assignedTo: { _id: 'vol_1', name: 'Alice Walker', phone: '555-0199' },
      timeline: [{ status: 'reported', at: new Date().toISOString() }, { status: 'assigned', at: new Date().toISOString() }],
    },
  ];

  const sampleVolunteers = [
    {
      _id: 'v_rec_1',
      user: { _id: 'vol_1', name: 'Alice Walker', email: 'alice@campus.edu' },
      availability: 'busy',
      zone: { name: 'Gate 1' },
    },
    {
      _id: 'v_rec_2',
      user: { _id: 'vol_2', name: 'Bob Dylan', email: 'bob@campus.edu' },
      availability: 'available',
      zone: null,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(ToastContext, 'useToast').mockReturnValue(mockToast);
    vi.spyOn(SocketContext, 'useSocket').mockReturnValue(mockSocket);
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: { _id: 'vol_1', name: 'Alice Walker', role: 'attendee' },
      organizerUser: { _id: 'org_1', name: 'Lead Org', role: 'organizer' },
      isAdmin: false,
    });
  });

  describe('1. TabOperations Command Center', () => {
    it('renders incident list and volunteer roster in command center', async () => {
      api.get.mockImplementation((url) => {
        if (url.includes('/incidents')) return Promise.resolve({ data: { data: sampleIncidents } });
        if (url.includes('/volunteers')) return Promise.resolve({ data: { data: sampleVolunteers } });
        if (url.includes('/zones')) return Promise.resolve({ data: { data: [] } });
        return Promise.resolve({ data: {} });
      });

      render(
        <MemoryRouter>
          <TabOperations event={sampleEvent} permissions={['incident:assign', 'incident:view']} userRole="manager" />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/Power Failure in Lab B/i)).toBeDefined();
        expect(screen.getByText(/Lost Backpack/i)).toBeDefined();
        expect(screen.getAllByText(/Alice Walker/i).length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText(/Bob Dylan/i)).toBeDefined();
      });
    });

    it('filters incidents by priority', async () => {
      api.get.mockImplementation((url) => {
        if (url.includes('/incidents')) return Promise.resolve({ data: { data: sampleIncidents } });
        if (url.includes('/volunteers')) return Promise.resolve({ data: { data: sampleVolunteers } });
        if (url.includes('/zones')) return Promise.resolve({ data: { data: [] } });
        return Promise.resolve({ data: {} });
      });

      render(
        <MemoryRouter>
          <TabOperations event={sampleEvent} permissions={['incident:assign']} userRole="manager" />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/Power Failure in Lab B/i)).toBeDefined();
      });

      // Filter to 'critical' only
      const prioritySelect = screen.getAllByRole('combobox')[1];
      fireEvent.change(prioritySelect, { target: { value: 'critical' } });

      expect(screen.getByText(/Power Failure in Lab B/i)).toBeDefined();
      expect(screen.queryByText(/Lost Backpack/i)).toBeNull();
    });
  });

  describe('2. VolunteerPortalPage Experience', () => {
    it('renders assigned tasks and provides one-touch status advancement', async () => {
      api.get.mockImplementation((url) => {
        if (url.includes('/me/assignments')) {
          return Promise.resolve({
            data: {
              data: [
                {
                  _id: 'inc_active',
                  title: 'Medical Assistance at Stage',
                  status: 'accepted',
                  priority: 'high',
                  type: 'medical',
                  location: 'Stage Left',
                },
              ],
            },
          });
        }
        return Promise.resolve({ data: { data: [] } });
      });

      api.patch.mockResolvedValue({
        data: {
          data: {
            _id: 'inc_active',
            title: 'Medical Assistance at Stage',
            status: 'on-the-way',
            priority: 'high',
            type: 'medical',
            location: 'Stage Left',
          },
        },
      });

      render(
        <MemoryRouter>
          <VolunteerPortalPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/Medical Assistance at Stage/i)).toBeDefined();
        expect(screen.getByText(/On The Way/i)).toBeDefined();
      });

      // Click progression button
      const progressBtn = screen.getByText(/On The Way/i);
      fireEvent.click(progressBtn);

      await waitFor(() => {
        expect(api.patch).toHaveBeenCalledWith('/incidents/inc_active/status', {
          status: 'on-the-way',
        });
      });
    });
  });

  describe('3. MyReportsPage Attendee Tracking', () => {
    it('renders attendee reports without leaking unshared volunteer phone numbers', async () => {
      api.get.mockImplementation((url) => {
        if (url.includes('/me/incidents')) {
          return Promise.resolve({
            data: {
              data: [
                {
                  _id: 'my_inc_1',
                  title: 'Water Leak at Restroom',
                  description: 'Slippery floor near Gate 4',
                  priority: 'medium',
                  status: 'on-the-way',
                  createdAt: new Date().toISOString(),
                  assignedTo: { name: 'Field Tech Bob' }, // phone is undefined or stripped by server
                },
              ],
            },
          });
        }
        return Promise.resolve({ data: { data: [] } });
      });

      render(
        <MemoryRouter>
          <MyReportsPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/Water Leak at Restroom/i)).toBeDefined();
        expect(screen.getByText(/Field Tech Bob/i)).toBeDefined();
        // Phone icon or phone string must not be present
        expect(screen.queryByText(/📞/i)).toBeNull();
      });
    });
  });
});
