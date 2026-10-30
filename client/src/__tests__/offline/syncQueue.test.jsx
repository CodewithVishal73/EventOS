/**
 * client/src/__tests__/offline/syncQueue.test.jsx
 * Unit and UI tests for useSyncQueue and SyncStatus component.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';
import SyncStatus from '../../components/SyncStatus';
import * as dbModule from '../../lib/db';
import * as onlineModule from '../../hooks/useOnlineStatus';

vi.mock('../../hooks/useOnlineStatus', () => ({
  useOnlineStatus: vi.fn(),
}));

vi.mock('../../lib/db', () => ({
  getAllSyncOps: vi.fn(),
  getPendingSyncOps: vi.fn(),
  updateSyncOpStatus: vi.fn(),
  retrySyncOp: vi.fn(),
  removeSyncOp: vi.fn(),
  clearAppliedSyncOps: vi.fn(),
}));

describe('SyncStatus Component & Offline Queue UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders "✓ Synced" when queue is completely empty and online', async () => {
    onlineModule.useOnlineStatus.mockReturnValue(true);
    dbModule.getAllSyncOps.mockResolvedValue([]);
    dbModule.getPendingSyncOps.mockResolvedValue([]);

    await act(async () => {
      render(<SyncStatus />);
    });

    expect(screen.getByText(/✓ Synced/i)).toBeDefined();
  });

  it('renders "📴 Offline (2)" when offline with two pending operations', async () => {
    onlineModule.useOnlineStatus.mockReturnValue(false);
    const mockOps = [
      {
        operationId: 'op-1',
        entity: 'incident',
        action: 'create',
        status: 'pending',
        label: 'Incident: Power Outage',
        clientTimestamp: new Date().toISOString(),
      },
      {
        operationId: 'op-2',
        entity: 'checkin',
        action: 'create',
        status: 'pending',
        label: 'Check-in: Alice Smith',
        clientTimestamp: new Date().toISOString(),
      },
    ];

    dbModule.getAllSyncOps.mockResolvedValue(mockOps);
    dbModule.getPendingSyncOps.mockResolvedValue(mockOps);

    await act(async () => {
      render(<SyncStatus />);
    });

    expect(screen.getByText(/📴 Offline \(2\)/i)).toBeDefined();
  });

  it('opens drawer and displays queued operations when clicked', async () => {
    onlineModule.useOnlineStatus.mockReturnValue(false);
    const mockOps = [
      {
        operationId: 'op-conflict-1',
        entity: 'incident',
        action: 'status',
        status: 'conflict',
        label: 'Incident Resolved: Stage 1',
        reason: 'Incident already resolved on server',
        serverState: { status: 'resolved' },
        clientTimestamp: new Date().toISOString(),
      },
    ];

    dbModule.getAllSyncOps.mockResolvedValue(mockOps);
    dbModule.getPendingSyncOps.mockResolvedValue([]);

    await act(async () => {
      render(<SyncStatus />);
    });

    // Expect pill button
    const pill = screen.getByRole('button', { name: /offline sync queue status/i });
    expect(pill).toBeDefined();

    // Click to open drawer
    await act(async () => {
      fireEvent.click(pill);
    });

    // Verify drawer contents
    expect(screen.getByText('Offline Sync Queue')).toBeDefined();
    expect(screen.getByText('Incident Resolved: Stage 1')).toBeDefined();
    expect(screen.getByText(/already resolved on server/i)).toBeDefined();
    expect(screen.getByText(/Keep Server State \(Dismiss\)/i)).toBeDefined();
  });

  it('dismisses operation when dismiss button is clicked', async () => {
    onlineModule.useOnlineStatus.mockReturnValue(false);
    const mockOps = [
      {
        operationId: 'op-dismiss-1',
        entity: 'incident',
        action: 'create',
        status: 'pending',
        label: 'Water Leak',
        clientTimestamp: new Date().toISOString(),
      },
    ];

    dbModule.getAllSyncOps.mockResolvedValue(mockOps);
    dbModule.getPendingSyncOps.mockResolvedValue(mockOps);
    dbModule.removeSyncOp.mockResolvedValue();

    await act(async () => {
      render(<SyncStatus />);
    });

    const pill = screen.getByRole('button', { name: /offline sync queue status/i });
    await act(async () => {
      fireEvent.click(pill);
    });

    const dismissBtn = screen.getByText('Dismiss');
    await act(async () => {
      fireEvent.click(dismissBtn);
    });

    expect(dbModule.removeSyncOp).toHaveBeenCalledWith('op-dismiss-1');
  });
});
