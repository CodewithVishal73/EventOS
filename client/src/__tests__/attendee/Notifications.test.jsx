import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import NotificationsPage from '../../pages/attendee/NotificationsPage';
import NotificationPreferencesPage from '../../pages/attendee/NotificationPreferencesPage';
import UrgentBanner from '../../components/UrgentBanner';
import PushOptInModal from '../../components/PushOptInModal';
import api from '../../lib/api';
import * as AuthContext from '../../context/AuthContext';
import * as SocketContext from '../../context/SocketContext';
import * as ToastContext from '../../context/ToastContext';

vi.mock('../../components/SyncStatus', () => ({
  default: () => <div data-testid="sync-status" />,
}));

vi.mock('../../lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Prompt 16: Client Notification Pipeline Suite', () => {
  const mockUser = {
    _id: 'user1',
    name: 'Aarav Patel',
    email: 'aarav@apex.example',
    role: 'attendee',
  };

  const mockToast = {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  };

  const mockSocket = {
    on: vi.fn(),
    off: vi.fn(),
    emit: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: mockUser,
      organizerUser: null,
      logout: vi.fn(),
    });
    vi.spyOn(SocketContext, 'useSocket').mockReturnValue(mockSocket);
    vi.spyOn(ToastContext, 'useToast').mockReturnValue(mockToast);
  });

  describe('1. Navbar Bell Icon & Unread Counter', () => {
    it('fetches unread count and displays badge on bell icon', async () => {
      api.get.mockResolvedValueOnce({
        data: { success: true, data: { unreadCount: 3 } },
      });

      render(
        <MemoryRouter>
          <Navbar />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(api.get).toHaveBeenCalledWith('/me/notifications/unread-count');
      });

      expect(screen.getByText('3')).toBeDefined();
      expect(screen.getByRole('link', { name: /notifications/i })).toBeDefined();
    });
  });

  describe('2. NotificationsPage Inbox Experience', () => {
    it('renders notification list, handles mark as read and mark all as read', async () => {
      const mockNotifications = [
        {
          _id: 'n1',
          title: 'Opening Ceremony Delayed',
          body: 'Session moved from 10:00 -> 10:30',
          kind: 'schedule-change',
          priority: 'normal',
          readAt: null,
          createdAt: new Date().toISOString(),
          event: { _id: 'ev1', name: 'Tech Fest 2026' },
          link: { type: 'schedule', id: 'ev1' },
        },
        {
          _id: 'n2',
          title: 'Welcome to Campus',
          body: 'Please proceed to registration desk',
          kind: 'announcement',
          priority: 'normal',
          readAt: null,
          createdAt: new Date().toISOString(),
          event: { _id: 'ev1', name: 'Tech Fest 2026' },
        },
      ];

      api.get.mockResolvedValueOnce({
        data: {
          success: true,
          data: mockNotifications,
          pagination: { hasMore: false, nextCursor: null },
        },
      });

      render(
        <MemoryRouter>
          <NotificationsPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Opening Ceremony Delayed')).toBeDefined();
      });

      expect(screen.getByText('Changed')).toBeDefined();
      expect(screen.getByText('View Details →')).toBeDefined();

      // Test Mark as Read
      api.post.mockResolvedValueOnce({ data: { success: true } });
      const markReadButtons = screen.getAllByText('Mark as read');
      fireEvent.click(markReadButtons[0]);

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith('/me/notifications/n1/read');
      });

      // Test Mark All Read
      api.post.mockResolvedValueOnce({ data: { success: true } });
      const markAllBtn = screen.getByText('✓ Mark All Read');
      fireEvent.click(markAllBtn);

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith('/me/notifications/read-all', { eventId: undefined });
      });
      expect(mockToast.success).toHaveBeenCalledWith('All marked as read');
    });
  });

  describe('3. Urgent Notification Banner & Acknowledgement', () => {
    it('renders emergency broadcast banner and clears upon explicit acknowledgement', async () => {
      const urgentItem = {
        _id: 'u1',
        title: 'Severe Thunderstorm Warning',
        body: 'Please move to indoor concourse immediately.',
        priority: 'urgent',
      };

      api.get.mockResolvedValueOnce({
        data: {
          success: true,
          data: [urgentItem],
        },
      });

      render(<UrgentBanner />);

      await waitFor(() => {
        expect(screen.getByText(/Severe Thunderstorm Warning/i)).toBeDefined();
      });

      expect(screen.getByText(/Please move to indoor concourse immediately/i)).toBeDefined();

      api.post.mockResolvedValueOnce({ data: { success: true } });
      const ackButton = screen.getByText('I Understand & Acknowledge');
      fireEvent.click(ackButton);

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith('/me/notifications/u1/read');
      });

      expect(localStorage.getItem('ack_urgent_u1')).toBe('true');
    });
  });

  describe('4. Notification Preferences & Safety Guarantee', () => {
    it('renders category toggles, quiet hours, and saves preferences via PUT', async () => {
      api.get.mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            categories: { announcements: true, reminders: false },
            quietHours: { from: '23:00', to: '07:00', tz: 'Asia/Kolkata' },
          },
        },
      });

      render(
        <MemoryRouter>
          <NotificationPreferencesPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Notification Preferences')).toBeDefined();
      });

      // Verify Safety Guarantee text is prominently shown
      expect(screen.getByText(/Emergency & Safety Alerts Are Always Delivered/i)).toBeDefined();

      // Submit preferences
      api.put.mockResolvedValueOnce({ data: { success: true } });
      const saveBtn = screen.getByText('Save Preferences');
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(api.put).toHaveBeenCalledWith('/me/notifications/preferences', expect.any(Object));
      });
      expect(mockToast.success).toHaveBeenCalledWith('Preferences saved successfully!');
    });
  });

  describe('5. PushOptInModal Component', () => {
    it('renders opt-in explanation and handles close', () => {
      const onClose = vi.fn();
      render(<PushOptInModal isOpen={true} onClose={onClose} />);

      expect(screen.getByText('Stay Updated with Event Alerts')).toBeDefined();
      const notNowBtn = screen.getByText('Not Now');
      fireEvent.click(notNowBtn);

      expect(onClose).toHaveBeenCalled();
    });
  });
});
