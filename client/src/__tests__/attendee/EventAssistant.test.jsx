import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import EventAssistant from '../../components/EventAssistant';
import api from '../../lib/api';
import * as OnlineStatusHook from '../../hooks/useOnlineStatus';
import { features } from '../../config/features';

vi.mock('../../lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('Attendee EventAssistant Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(OnlineStatusHook, 'useOnlineStatus').mockReturnValue(true);
  });

  afterEach(() => {
    features.offline = false;
  });

  it('renders nothing when assistant is disabled or returns 404', async () => {
    api.get.mockRejectedValueOnce({ response: { status: 404 } });

    const { container } = render(
      <MemoryRouter>
        <EventAssistant eventId="ev-123" eventName="HackNova" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/events/ev-123/assistant');
    });

    expect(container.firstChild).toBeNull();
  });

  it('renders assistant panel with automated badge and quick prompts when enabled', async () => {
    api.get.mockResolvedValueOnce({
      data: { success: true, data: { enabled: true, eventId: 'ev-123' } },
    });

    render(
      <MemoryRouter>
        <EventAssistant eventId="ev-123" eventName="HackNova 2026" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Ask About This Event')).toBeDefined();
      expect(screen.getByText('Automated Assistant')).toBeDefined();
      expect(screen.getByText(/What time does the event start/i)).toBeDefined();
    });
  });

  it('shows offline warning and disables question asking when offline', async () => {
    features.offline = true;
    vi.spyOn(OnlineStatusHook, 'useOnlineStatus').mockReturnValue(false);
    api.get.mockResolvedValueOnce({
      data: { success: true, data: { enabled: true, eventId: 'ev-123' } },
    });

    render(
      <MemoryRouter>
        <EventAssistant eventId="ev-123" eventName="HackNova 2026" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Assistant is not available offline/i)).toBeDefined();
      expect(screen.queryByPlaceholderText(/Ask about start time/i)).toBeNull();
    });
  });

  it('submits question, displays grounded answer and verified sources', async () => {
    api.get.mockResolvedValueOnce({
      data: { success: true, data: { enabled: true, eventId: 'ev-123' } },
    });

    api.post.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          answer: 'The Opening Keynote starts at 10:00 AM in the Main Auditorium. [subevent-1]',
          sources: [
            {
              id: 'subevent-1',
              type: 'schedule',
              title: 'Schedule: Opening Keynote',
              target: 'schedule',
            },
          ],
        },
      },
    });

    render(
      <MemoryRouter>
        <EventAssistant eventId="ev-123" eventName="HackNova 2026" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Ask about start time/i)).toBeDefined();
    });

    const input = screen.getByPlaceholderText(/Ask about start time/i);
    fireEvent.change(input, { target: { value: 'When does the keynote start?' } });

    const askButton = screen.getByRole('button', { name: 'Ask' });
    fireEvent.click(askButton);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/events/ev-123/assistant', {
        question: 'When does the keynote start?',
      });
      expect(screen.getByText(/Opening Keynote starts at 10:00 AM/i)).toBeDefined();
      expect(screen.getByText('Schedule: Opening Keynote')).toBeDefined();
    });
  });

  it('submits anonymous feedback on answer without PII', async () => {
    api.get.mockResolvedValueOnce({
      data: { success: true, data: { enabled: true, eventId: 'ev-123' } },
    });

    api.post
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            answer: 'Venue is Apex Hall [venue-1]',
            sources: [{ id: 'venue-1', type: 'venue', title: 'Apex Hall', target: 'map' }],
          },
        },
      })
      .mockResolvedValueOnce({
        data: { success: true, message: 'Thank you for your feedback' },
      });

    render(
      <MemoryRouter>
        <EventAssistant eventId="ev-123" eventName="HackNova 2026" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Ask about start time/i)).toBeDefined();
    });

    const input = screen.getByPlaceholderText(/Ask about start time/i);
    fireEvent.change(input, { target: { value: 'Where is the venue?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    await waitFor(() => {
      expect(screen.getByText(/Venue is Apex Hall/i)).toBeDefined();
    });

    const yesBtn = screen.getByRole('button', { name: 'Helpful' });
    fireEvent.click(yesBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/events/ev-123/assistant/feedback', {
        helpful: true,
      });
      expect(screen.getByText(/Thank you for your feedback!/i)).toBeDefined();
    });
  });
});
