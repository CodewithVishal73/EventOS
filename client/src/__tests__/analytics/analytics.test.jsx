import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import TabAnalytics from '../../organizer/pages/workspace/TabAnalytics';
import TabAudit from '../../organizer/pages/workspace/TabAudit';
import api from '../../lib/api';
import * as ToastContext from '../../context/ToastContext';

vi.mock('../../lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('Prompt 9 Client Analytics and Audit Suite', () => {
  const mockToast = {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  };

  const sampleEvent = {
    _id: 'evt_p9_1',
    name: 'Tech Fest 2026',
    status: 'completed',
    venue: { name: 'Main Campus Auditorium' },
  };

  const populatedAnalyticsData = {
    eventName: 'Tech Fest 2026',
    status: 'completed',
    isCompleted: true,
    registrations: {
      total: 150,
      capacity: 200,
      capacityUtilization: 75,
      timeline: [
        { label: '2026-10-25', value: 50 },
        { label: '2026-10-26', value: 100 },
      ],
    },
    checkins: {
      total: 120,
      checkInRate: 80,
      timeline: [
        { label: '09:00', value: 40 },
        { label: '10:00', value: 80 },
      ],
    },
    incidents: {
      total: 6,
      unresolvedCount: 1,
      offlineSyncShare: 33.3,
      byType: {
        medical: 2,
        infrastructure: 4,
      },
      byPriority: {
        critical: 1,
        high: 2,
        medium: 3,
      },
      timing: {
        avgTimeToAssignMinutes: 5,
        medianTimeToAssignMinutes: 4,
        avgTimeToArriveMinutes: 10,
        medianTimeToArriveMinutes: 8,
        avgTimeToResolveMinutes: 25,
        medianTimeToResolveMinutes: 20,
      },
    },
    busiestZones: [
      { name: 'Auditorium North', count: 4 },
      { name: 'Hack Space', count: 2 },
    ],
    volunteerWorkload: [
      { name: 'Alex Rivera', email: 'alex@campus.edu', count: 3, avgResolutionTime: 18 },
      { name: 'Sam Taylor', email: 'sam@campus.edu', count: 2, avgResolutionTime: 22 },
    ],
    contentCounts: {
      announcements: 4,
      scheduleChanges: 2,
    },
    packDownloads: {
      total: 88,
    },
  };

  const zeroAnalyticsData = {
    eventName: 'Tech Fest 2026',
    status: 'draft',
    registrations: {
      total: 0,
      capacity: 0,
      capacityUtilization: 0,
      timeline: [],
    },
    checkins: {
      total: 0,
      checkInRate: 0,
      timeline: [],
    },
    incidents: {
      total: 0,
      unresolvedCount: 0,
      offlineSyncShare: 0,
      byType: {},
      byPriority: {},
      timing: {
        avgTimeToAssignMinutes: null,
        medianTimeToAssignMinutes: null,
        avgTimeToArriveMinutes: null,
        medianTimeToArriveMinutes: null,
        avgTimeToResolveMinutes: null,
        medianTimeToResolveMinutes: null,
      },
    },
    busiestZones: [],
    volunteerWorkload: [],
    contentCounts: {
      announcements: 0,
      scheduleChanges: 0,
    },
    packDownloads: {
      total: 0,
    },
  };

  const sampleAuditLogs = [
    {
      _id: 'aud_1',
      action: 'event:update',
      entityType: 'Event',
      entityId: 'evt_p9_1',
      summary: 'Updated event title and capacity',
      actor: { name: 'Dr. Jane Admin', role: 'admin' },
      at: '2026-10-28T10:30:00.000Z',
      ip: '192.168.*.*',
      userAgent: 'Mozilla/5.0 Chrome',
      before: { title: 'Old Title', capacity: 100 },
      after: { title: 'Tech Fest 2026', capacity: 200 },
    },
    {
      _id: 'aud_2',
      action: 'incident:resolve',
      entityType: 'Incident',
      entityId: 'inc_99',
      summary: 'Resolved power trip in Hall A',
      actor: { name: 'Bob Ops', role: 'ops' },
      at: '2026-10-28T11:45:00.000Z',
      ip: '10.0.*.*',
      userAgent: 'Mobile Safari',
      before: { status: 'arrived' },
      after: { status: 'resolved', resolutionNote: 'Breaker reset' },
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(ToastContext, 'useToast').mockReturnValue(mockToast);
  });

  describe('TabAnalytics Component', () => {
    it('renders populated analytics KPI cards and breakdowns', async () => {
      api.get.mockResolvedValueOnce({
        data: { success: true, data: populatedAnalyticsData },
      });

      render(
        <TabAnalytics
          event={sampleEvent}
          permissions={['analytics:view']}
          userRole="owner"
        />
      );

      await waitFor(() => {
        expect(screen.getByText(/Event Analytics & Operations Intelligence/i)).toBeTruthy();
      });

      // KPI Metric Cards
      expect(screen.getAllByText('150').length).toBeGreaterThan(0); // Registrations
      expect(screen.getAllByText('120').length).toBeGreaterThan(0); // Check-ins
      expect(screen.getAllByText('88').length).toBeGreaterThan(0);  // Pack Downloads
      expect(screen.getAllByText('6').length).toBeGreaterThan(0);   // Incidents Total

      // Velocity & Timing sections
      expect(screen.getByText(/Registrations Over Time/i)).toBeTruthy();
      expect(screen.getByText(/Check-in Hourly Peak Timeline/i)).toBeTruthy();
      expect(screen.getByText(/Resolution Velocity/i)).toBeTruthy();
      expect(screen.getAllByText(/5m/i).length).toBeGreaterThan(0);  // Avg Assign Time
      expect(screen.getAllByText(/20m/i).length).toBeGreaterThan(0); // Median Resolve Time

      // Busiest zones and volunteer workload
      expect(screen.getByText('Auditorium North')).toBeTruthy();
      expect(screen.getByText('Alex Rivera')).toBeTruthy();

      // Post-event retrospective banner (event is completed)
      expect(screen.getByText(/Executive Post-Event Brief/i)).toBeTruthy();
    });

    it('renders gracefully on zero data without NaN or broken UI', async () => {
      api.get.mockResolvedValueOnce({
        data: { success: true, data: zeroAnalyticsData },
      });

      render(
        <TabAnalytics
          event={{ ...sampleEvent, status: 'draft' }}
          permissions={['analytics:view']}
          userRole="owner"
        />
      );

      await waitFor(() => {
        expect(screen.getByText(/Event Analytics & Operations Intelligence/i)).toBeTruthy();
      });

      // Check for clean zeros and dashes instead of NaN
      expect(screen.queryByText(/NaN/i)).toBeNull();
      expect(screen.getByText(/0% of 0/i)).toBeTruthy();
      expect(screen.getAllByText('0').length).toBeGreaterThan(0);
      expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    });

    it('blocks access when user lacks analytics:view permission', () => {
      render(
        <TabAnalytics
          event={sampleEvent}
          permissions={[]}
          userRole="volunteer"
        />
      );

      expect(screen.getByText('Analytics Access Restricted')).toBeTruthy();
      expect(api.get).not.toHaveBeenCalled();
    });
  });

  describe('TabAudit Component', () => {
    it('renders audit logs and allows expanding before/after diffs', async () => {
      api.get.mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            logs: sampleAuditLogs,
            total: 2,
            totalPages: 1,
          },
        },
      });

      render(
        <TabAudit
          event={sampleEvent}
          permissions={['audit:view']}
          userRole="owner"
        />
      );

      await waitFor(() => {
        expect(screen.getByText(/Event Audit History/i)).toBeTruthy();
      });

      // Renders summaries and actors
      expect(screen.getByText('Updated event title and capacity')).toBeTruthy();
      expect(screen.getByText('Dr. Jane Admin')).toBeTruthy();
      expect(screen.getByText('Resolved power trip in Hall A')).toBeTruthy();
      expect(screen.getByText('Bob Ops')).toBeTruthy();

      // Expand diff test
      const diffButtons = screen.getAllByRole('button', { name: 'Diff' });
      expect(diffButtons.length).toBe(2);

      fireEvent.click(diffButtons[0]);

      // Diff viewer should show before/after fields
      await waitFor(() => {
        expect(screen.getByText(/Old Title/i)).toBeTruthy();
        expect(screen.getByText(/Tech Fest 2026/i)).toBeTruthy();
      });
    });

    it('blocks access when user lacks audit:view permission', () => {
      render(
        <TabAudit
          event={sampleEvent}
          permissions={['content:manage']}
          userRole="editor"
        />
      );

      expect(screen.getByText('Audit Access Restricted')).toBeTruthy();
      expect(api.get).not.toHaveBeenCalled();
    });

    it('displays empty state when no audit records are found', async () => {
      api.get.mockResolvedValueOnce({
        data: {
          success: true,
          data: [],
          pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
        },
      });

      render(
        <TabAudit
          event={sampleEvent}
          permissions={['audit:view']}
          userRole="owner"
        />
      );

      await waitFor(() => {
        expect(screen.getByText('No Audit Records Found')).toBeTruthy();
      });
    });
  });
});
