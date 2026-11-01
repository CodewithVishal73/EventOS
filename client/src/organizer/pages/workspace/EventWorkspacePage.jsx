import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import Tabs from '../../components/Tabs';
import SkeletonLoader from '../../components/SkeletonLoader';
import EmptyState from '../../components/EmptyState';
import EventSwitcher from '../../components/EventSwitcher';

// Workspace Tabs
import TabOverview from './TabOverview';
import TabDetails from './TabDetails';
import TabSchedule from './TabSchedule';
import TabVenueZones from './TabVenueZones';
import TabAnnouncements from './TabAnnouncements';
import TabNotifications from './TabNotifications';
import TabFaqs from './TabFaqs';
import TabContacts from './TabContacts';
import TabDocuments from './TabDocuments';
import TabStaff from './TabStaff';
import TabUpdates from './TabUpdates';
import TabRegistrations from './TabRegistrations';
import TabOperations from './TabOperations';
import TabAnalytics from './TabAnalytics';
import TabAudit from './TabAudit';

const workspaceEventCache = new Map();
const CACHE_TTL_MS = 15000;

export const clearWorkspaceCache = () => {
  workspaceEventCache.clear();
};

export default function EventWorkspacePage() {
  const { id: eventId, tab } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();

  const [event, setEvent] = useState(() => workspaceEventCache.get(eventId)?.event || null);
  const [userRole, setUserRole] = useState(() => workspaceEventCache.get(eventId)?.userRole || '');
  const [permissions, setPermissions] = useState(() => workspaceEventCache.get(eventId)?.permissions || []);
  const [loading, setLoading] = useState(() => !workspaceEventCache.has(eventId));
  const [errorStatus, setErrorStatus] = useState(null); // 404 | 403 | 500

  const [activeTab, setActiveTab] = useState(tab || 'overview');

  useEffect(() => {
    if (tab && tab !== activeTab) {
      setActiveTab(tab);
    }
  }, [tab, activeTab]);

  const fetchEventData = useCallback(async (isInitial = false) => {
    if (!eventId) return;

    const cached = workspaceEventCache.get(eventId);
    if (isInitial && cached && Date.now() - cached.time < CACHE_TTL_MS) {
      setEvent(cached.event);
      setUserRole(cached.userRole);
      setPermissions(cached.permissions);
      setLoading(false);
      return;
    }

    if (isInitial && !cached) setLoading(true);
    setErrorStatus(null);
    try {
      const res = await api.get(`/organizer/events/${eventId}`);
      if (res.data?.success) {
        const role = res.data.userRole || (isAdmin ? 'admin' : 'viewer');
        const perms = res.data.permissions || [];
        setEvent(res.data.data);
        setUserRole(role);
        setPermissions(perms);
        workspaceEventCache.set(eventId, {
          event: res.data.data,
          userRole: role,
          permissions: perms,
          time: Date.now(),
        });
      }
    } catch (err) {
      const status = err.response?.status || 500;
      setErrorStatus(status);
    } finally {
      setLoading(false);
    }
  }, [eventId, isAdmin]);

  useEffect(() => {
    fetchEventData(true);
  }, [eventId, isAdmin]);

  if (loading) {
    return (
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '2rem 1rem' }}>
        <SkeletonLoader count={4} type="row" />
      </div>
    );
  }

  if (errorStatus) {
    const is404 = errorStatus === 404;
    const is403 = errorStatus === 403;
    return (
      <div style={{ maxWidth: '600px', margin: '4rem auto', padding: '0 1rem' }}>
        <EmptyState
          icon={is403 ? '🔒' : is404 ? '🔍' : '⚠️'}
          title={is403 ? 'Access Forbidden' : is404 ? 'Event Not Found' : 'Unable to Load Event'}
          description={
            is403
              ? 'You are not authorized to manage this event. Only assigned staff members or institution administrators can access this workspace.'
              : is404
              ? 'The event you are trying to view does not exist or may have an outdated link.'
              : 'A network or server error occurred while retrieving this event workspace. Please return to the dashboard.'
          }
          action={
            <Link to="/organizer/dashboard" className="btn btn-primary btn-sm">
              Back to Dashboard
            </Link>
          }
        />
      </div>
    );
  }

  if (!event) {
    return (
      <div style={{ maxWidth: '600px', margin: '4rem auto', padding: '0 1rem' }}>
        <EmptyState
          icon="🔍"
          title="Event Not Found"
          description="The event workspace could not be located."
          action={
            <Link to="/organizer/dashboard" className="btn btn-primary btn-sm">
              Back to Dashboard
            </Link>
          }
        />
      </div>
    );
  }

  // Build tabs based on permissions
  const availableTabs = [
    { id: 'overview', label: 'Overview', icon: '📊' },
    { id: 'details', label: 'Details', icon: '✏️' },
    { id: 'schedule', label: 'Schedule', icon: '📅' },
    { id: 'venue', label: 'Venue & Zones', icon: '🗺️' },
    { id: 'announcements', label: 'Announcements', icon: '📢' },
    { id: 'notifications', label: 'Notifications', icon: '🔔' },
    { id: 'faqs', label: 'FAQs', icon: '❓' },
    { id: 'contacts', label: 'Contacts', icon: '📞' },
    { id: 'documents', label: 'Documents', icon: '📁' },
    // Staff tab shown only if staff:manage or admin
    ...(permissions.includes('staff:manage') || isAdmin
      ? [{ id: 'staff', label: 'Staff', icon: '👥' }]
      : []),
    { id: 'registrations', label: 'Registrations', icon: '🎟️' },
    { id: 'updates', label: 'Updates', icon: '📜' },
    { id: 'operations', label: 'Operations', icon: '🚨' },
    ...(permissions.includes('analytics:view') || isAdmin
      ? [{ id: 'analytics', label: 'Analytics', icon: '📈' }]
      : []),
    ...(permissions.includes('audit:view') || isAdmin
      ? [{ id: 'audit', label: 'Audit Log', icon: '📋' }]
      : []),
  ];

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '1.25rem 1rem 4rem' }}>
      {/* Top Workspace Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1rem',
          paddingBottom: '0.75rem',
          borderBottom: '1px solid var(--color-border, #e2e8f0)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => navigate('/organizer/dashboard')}
            style={{ fontSize: '0.8rem', padding: '4px 8px' }}
          >
            ← All Events
          </button>
          <EventSwitcher currentEventId={event._id} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
            Logged in as <strong>{userRole}</strong>
          </span>
        </div>
      </div>

      {/* Tabs Bar */}
      <Tabs
        tabs={availableTabs}
        activeTab={activeTab}
        onTabChange={(tabId) => {
          setActiveTab(tabId);
          navigate(`/organizer/events/${eventId}/${tabId}`, { replace: true });
        }}
      />

      {/* Active Tab Panel */}
      <div role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
        {activeTab === 'overview' && (
          <TabOverview
            event={event}
            permissions={permissions}
            userRole={userRole}
            onRefresh={fetchEventData}
          />
        )}
        {activeTab === 'details' && (
          <TabDetails
            event={event}
            permissions={permissions}
            userRole={userRole}
            onRefresh={fetchEventData}
          />
        )}
        {activeTab === 'schedule' && (
          <TabSchedule
            event={event}
            permissions={permissions}
            userRole={userRole}
            onRefreshEvent={fetchEventData}
          />
        )}
        {activeTab === 'venue' && (
          <TabVenueZones
            event={event}
            permissions={permissions}
            userRole={userRole}
            onRefreshEvent={fetchEventData}
          />
        )}
        {activeTab === 'announcements' && (
          <TabAnnouncements
            event={event}
            permissions={permissions}
            userRole={userRole}
            onRefreshEvent={fetchEventData}
          />
        )}
        {activeTab === 'notifications' && (
          <TabNotifications
            event={event}
            permissions={permissions}
            userRole={userRole}
            onRefreshEvent={fetchEventData}
          />
        )}
        {activeTab === 'faqs' && (
          <TabFaqs
            event={event}
            permissions={permissions}
            userRole={userRole}
            onRefreshEvent={fetchEventData}
          />
        )}
        {activeTab === 'contacts' && (
          <TabContacts
            event={event}
            permissions={permissions}
            userRole={userRole}
            onRefreshEvent={fetchEventData}
          />
        )}
        {activeTab === 'documents' && (
          <TabDocuments
            event={event}
            permissions={permissions}
            userRole={userRole}
            onRefreshEvent={fetchEventData}
          />
        )}
        {activeTab === 'staff' && (
          <TabStaff
            event={event}
            permissions={permissions}
            userRole={userRole}
            onRefreshEvent={fetchEventData}
          />
        )}
        {activeTab === 'registrations' && (
          <TabRegistrations
            event={event}
            permissions={permissions}
            userRole={userRole}
          />
        )}
        {activeTab === 'updates' && <TabUpdates event={event} />}
        {(activeTab === 'operations' || activeTab === 'incidents') && (
          <TabOperations
            event={event}
            permissions={permissions}
            userRole={userRole}
          />
        )}
        {activeTab === 'analytics' && (
          <TabAnalytics
            event={event}
            permissions={permissions}
            userRole={userRole}
          />
        )}
        {activeTab === 'audit' && (
          <TabAudit
            event={event}
            permissions={permissions}
            userRole={userRole}
          />
        )}
      </div>
    </div>
  );
}

