import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import React from 'react';
import EventWizardPage from '../../organizer/pages/wizard/EventWizardPage';
import api from '../../lib/api';
import * as AuthContext from '../../context/AuthContext';
import * as ToastContext from '../../context/ToastContext';

vi.mock('../../lib/api', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
    put: vi.fn(),
  },
}));

describe('Organizer Event Creation Wizard', () => {
  const mockToast = {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(ToastContext, 'useToast').mockReturnValue(mockToast);
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      organizerUser: {
        _id: 'user123',
        name: 'Prof. Sharma',
        role: 'organizer',
        college: { _id: 'col123', name: 'Delhi Technological University' },
      },
      isAdmin: false,
    });
  });

  it('validates Step 1 required fields and prevents advancing without event name', async () => {
    render(
      <BrowserRouter>
        <EventWizardPage />
      </BrowserRouter>
    );

    expect(screen.getByText(/Step 1: Event Basics/i)).toBeDefined();

    // Click "Next Step" without entering name
    const nextBtn = screen.getByRole('button', { name: /Next Step/i });
    fireEvent.click(nextBtn);

    // Expect field-level error
    expect(screen.getByText(/Event name is required/i)).toBeDefined();
    expect(mockToast.error).toHaveBeenCalledWith('Please fix validation errors before proceeding');
  });

  it('allows saving a draft when event name is provided', async () => {
    api.post.mockResolvedValueOnce({
      data: {
        success: true,
        data: { _id: 'new-event-789', name: 'Hackfest 2026' },
      },
    });

    render(
      <BrowserRouter>
        <EventWizardPage />
      </BrowserRouter>
    );

    // Enter name
    const nameInput = screen.getByLabelText(/Event Name/i);
    fireEvent.change(nameInput, { target: { value: 'Hackfest 2026' } });

    // Click "Save Draft"
    const saveDraftBtn = screen.getAllByRole('button', { name: /Save Draft/i })[0];
    fireEvent.click(saveDraftBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/organizer/events',
        expect.objectContaining({
          name: 'Hackfest 2026',
        })
      );
      expect(mockToast.success).toHaveBeenCalledWith('Draft event saved successfully!');
    });
  });

  it('validates dates in Step 2: requires end date to be after start date', async () => {
    render(
      <BrowserRouter>
        <EventWizardPage />
      </BrowserRouter>
    );

    // Fill Step 1
    fireEvent.change(screen.getByLabelText(/Event Name/i), { target: { value: 'Annual Fest' } });
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));

    // Now on Step 2
    expect(screen.getByText(/Step 2: Dates and Venue/i)).toBeDefined();

    // Set end date before start date
    const startInput = screen.getByLabelText(/Start Date & Time/i);
    const endInput = screen.getByLabelText(/End Date & Time/i);
    const venueInput = screen.getByLabelText(/Venue Name/i);

    fireEvent.change(startInput, { target: { value: '2026-11-10T10:00' } });
    fireEvent.change(endInput, { target: { value: '2026-11-09T10:00' } });
    fireEvent.change(venueInput, { target: { value: 'Main Lawn' } });

    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));

    expect(screen.getByText(/End date must be after start date/i)).toBeDefined();
  });

  it('renders server-side validation error messages when draft save fails', async () => {
    api.post.mockRejectedValueOnce({
      response: {
        data: {
          success: false,
          message: 'Server validation failed: invalid format',
          errors: { name: 'Name contains disallowed characters' },
        },
      },
    });

    render(
      <BrowserRouter>
        <EventWizardPage />
      </BrowserRouter>
    );

    fireEvent.change(screen.getByLabelText(/Event Name/i), { target: { value: 'Invalid!@#$' } });
    const saveDraftBtn = screen.getAllByRole('button', { name: /Save Draft/i })[0];
    fireEvent.click(saveDraftBtn);

    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Server validation failed: invalid format');
      expect(screen.getByText(/Name contains disallowed characters/i)).toBeDefined();
    });
  });
});

