import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import SkeletonLoader from '../../components/SkeletonLoader';
import EmptyState from '../../components/EmptyState';
import EventSwitcher from '../../components/EventSwitcher';
import Button from '../../../ui/Button';
import styles from './EventWorkspacePage.module.css';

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
    if (event?.name) {
      document.title = `${event.name} — Workspace — EventOS`;
    } else {
      document.title = 'Event Workspace — EventOS';
    }
  }, [event?.name]);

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

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    navigate(`/organizer/events/${eventId}/${tabId}`, { replace: true });
  };

  const navGroups = [
    {
      title: 'Event',
      items: [{ id: 'overview', label: 'Overview' }],
    },
    {
      title: 'Setup',
      items: [
        { id: 'details', label: 'Details' },
        { id: 'schedule', label: 'Schedule' },
        { id: 'venue', label: 'Venue & zones' },
        { id: 'announcements', label: 'Announcements' },
        { id: 'notifications', label: 'Notifications' },
        { id: 'faqs', label: 'FAQs' },
        { id: 'contacts', label: 'Contacts' },
        { id: 'documents', label: 'Documents' },
      ],
    },
    {
      title: 'Registration',
      items: [
        { id: 'registrations', label: 'Registrants' },
      ],
    },
    {
      title: 'Event day',
      items: [
        { id: 'operations', label: 'Operations & check-in' },
        ...(permissions.includes('staff:manage') || isAdmin
          ? [{ id: 'staff', label: 'Staff' }]
          : []),
        { id: 'updates', label: 'Updates' },
        ...(permissions.includes('analytics:view') || isAdmin
          ? [{ id: 'analytics', label: 'Analytics' }]
          : []),
        ...(permissions.includes('audit:view') || isAdmin
          ? [{ id: 'audit', label: 'Audit log' }]
          : []),
      ],
    },
  ];

  const allAvailableTabs = navGroups.flatMap((g) => g.items);

  return (
    <div className={styles.workspace}>
      {/* Breadcrumb & Top Action Header (§10, reference/checkin.html) */}
      <div className={styles.crumb}>
        <Link to="/organizer/dashboard">Events</Link>
        <span>/</span>
        <span style={{ color: 'var(--color-ink)', fontWeight: 600 }}>{event.title}</span>
      </div>

      <div className={styles.topBar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Button
            as={Link}
            to="/organizer/dashboard"
            variant="secondary"
            size="sm"
          >
            ← All events
          </Button>
          <EventSwitcher currentEventId={event._id} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
            Role: <strong>{userRole}</strong>
          </span>
          <Button
            as={Link}
            to="/scan"
            variant="primary"
            size="sm"
          >
            Scan ticket
          </Button>
        </div>
      </div>

      {/* Mobile Section Picker (< 900px) */}
      <div className={styles.mobilePicker}>
        <label htmlFor="workspace-mobile-tab" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-muted)', marginBottom: '6px' }}>
          Section
        </label>
        <select
          id="workspace-mobile-tab"
          className="ctl"
          value={activeTab}
          onChange={(e) => handleTabChange(e.target.value)}
        >
          {navGroups.map((group) => (
            <optgroup key={group.title} label={group.title}>
              {group.items.map((tabItem) => (
                <option key={tabItem.id} value={tabItem.id}>
                  {tabItem.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      {/* Two-Column Workspace Layout (§7, §10, reference/checkin.html) */}
      <div className={styles.wrk}>
        {/* Left Sub-Navigation */}
        <nav className={styles.sub} aria-label="Workspace sections">
          {navGroups.map((group) => (
            <div key={group.title}>
              <h4>{group.title}</h4>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  id={`tab-${item.id}`}
                  className={activeTab === item.id ? styles.cur : undefined}
                  onClick={() => handleTabChange(item.id)}
                  aria-selected={activeTab === item.id}
                  role="tab"
                >
                  {item.label}
                </button>
              ))}
            </div>
          ))}
        </nav>

        {/* Content Pane */}
        <div className={styles.content} role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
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
    </div>
  );
}

