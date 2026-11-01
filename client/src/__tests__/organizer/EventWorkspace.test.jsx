import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route, BrowserRouter } from 'react-router-dom';
import React from 'react';
import EventWorkspacePage, { clearWorkspaceCache } from '../../organizer/pages/workspace/EventWorkspacePage';
import TabDetails from '../../organizer/pages/workspace/TabDetails';
import TabOverview from '../../organizer/pages/workspace/TabOverview';
import api from '../../lib/api';
import * as AuthContext from '../../context/AuthContext';
import * as ToastContext from '../../context/ToastContext';

vi.mock('../../lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Event Workspace Permissions & Role Visibility', () => {
  const mockToast = {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  };

  const sampleEvent = {
    _id: '507f1f77bcf86cd799439011',
    name: 'College Hackfest',
    status: 'draft',
    visibility: 'college',
    packVersion: 2,
    startDate: '2026-11-20T09:00:00.000Z',
    endDate: '2026-11-21T18:00:00.000Z',
    venue: { name: 'Main Campus Lab' },
    registration: { mode: 'internal', maxAttendees: 200 },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    clearWorkspaceCache();
    vi.spyOn(ToastContext, 'useToast').mockReturnValue(mockToast);
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      organizerUser: { _id: 'user1', name: 'John Doe', role: 'organizer' },
      isAdmin: false,
    });
  });

  it('hides the Staff tab for viewer accounts lacking staff:manage permission', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: sampleEvent,
        userRole: 'viewer',
        permissions: ['audit:view', 'analytics:view'],
      },
    });

    render(
      <MemoryRouter initialEntries={['/organizer/events/507f1f77bcf86cd799439011']}>
        <Routes>
          <Route path="/organizer/events/:id" element={<EventWorkspacePage />} />
        </Routes>
      </MemoryRouter>
    );

    // Wait for event to load
    expect(await screen.findByText(/College Hackfest/i)).toBeDefined();

    // "Overview", "Schedule", "FAQs" tabs exist
    expect(screen.getByRole('tab', { name: /Overview/i })).toBeDefined();
    expect(screen.getByRole('tab', { name: /Schedule/i })).toBeDefined();

    // Staff tab must NOT exist for a viewer
    expect(screen.queryByRole('tab', { name: /Staff/i })).toBeNull();
  });

  it('renders the Staff tab for accounts possessing staff:manage permission', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: sampleEvent,
        userRole: 'owner',
        permissions: ['event:edit', 'staff:manage', 'content:manage'],
      },
    });

    render(
      <MemoryRouter initialEntries={['/organizer/events/507f1f77bcf86cd799439011']}>
        <Routes>
          <Route path="/organizer/events/:id" element={<EventWorkspacePage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/College Hackfest/i)).toBeDefined();

    // Staff tab must exist for owner
    expect(screen.getByRole('tab', { name: /Staff/i })).toBeDefined();
  });

  it('displays read-only lock banner and disables inputs in TabDetails when user lacks event:edit', () => {
    render(
      <BrowserRouter>
        <TabDetails
          event={sampleEvent}
          permissions={['audit:view']}
          userRole="viewer"
          onRefresh={vi.fn()}
        />
      </BrowserRouter>
    );

    expect(screen.getByText(/Read-only view/i)).toBeDefined();
    const nameInput = screen.getByLabelText(/Event Name/i);
    expect(nameInput.disabled).toBe(true);
  });

  it('displays publish button in TabOverview only when user has event:publish', () => {
    const { rerender } = render(
      <BrowserRouter>
        <TabOverview
          event={sampleEvent}
          permissions={['audit:view']} // lacks event:publish
          userRole="viewer"
          onRefresh={vi.fn()}
        />
      </BrowserRouter>
    );

    // Publish button is NOT visible for viewer
    expect(screen.queryByRole('button', { name: /Publish Event/i })).toBeNull();

    // Rerender with event:publish permission
    rerender(
      <BrowserRouter>
        <TabOverview
          event={sampleEvent}
          permissions={['event:publish']}
          userRole="editor"
          onRefresh={vi.fn()}
        />
      </BrowserRouter>
    );

    // Publish button IS now visible
    expect(screen.getByRole('button', { name: /Publish Event/i })).toBeDefined();
  });
});
