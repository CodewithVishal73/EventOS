import { useState, useEffect } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import FormField from '../../components/FormField';
import MapPicker from '../../components/MapPicker';
import StatusBadge from '../../components/StatusBadge';
import { clearWorkspaceCache } from './EventWorkspacePage';
import { clearMapDataCache } from '../../components/map/MapEditor';
import { zonesCache } from './TabVenueZones';

export default function TabDetails({ event, permissions = [], userRole = '', onRefresh }) {
  const toast = useToast();
  const canEdit = permissions.includes('event:edit') || userRole === 'admin';

  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState({});

  const [form, setForm] = useState({
    name: event.name || '',
    tagline: event.tagline || '',
    description: event.description || '',
    eventType: event.eventType || 'fest',
    tags: Array.isArray(event.tags) ? event.tags.join(', ') : '',
    bannerUrl: event.bannerUrl || '',
    startDate: event.startDate ? new Date(event.startDate).toISOString().slice(0, 16) : '',
    endDate: event.endDate ? new Date(event.endDate).toISOString().slice(0, 16) : '',
    venueName: event.venue?.name || (typeof event.venue === 'string' ? event.venue : ''),
    venueAddress: event.venue?.address || '',
    venueMapUrl: event.venue?.mapUrl || '',
    lat: event.venue?.lat ?? null,
    lng: event.venue?.lng ?? null,
    visibility: event.visibility || 'public',
    isPaid: Boolean(event.isPaid || event.registration?.isPaid),
    price: event.price ?? event.registration?.price ?? 0,
    currency: event.currency || event.registration?.currency || 'USD',
    registrationMode: event.registration?.mode || 'internal',
    externalUrl: event.registration?.externalUrl || '',
    maxAttendees: event.registration?.maxAttendees || event.maxAttendees || 500,
    eligibility: event.registration?.eligibility || '',
    enabledSections: event.enabledSections || {},
  });

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  const update = (field, val) => {
    if (!canEdit) return;
    setForm((prev) => ({ ...prev, [field]: val }));
    setDirty(true);
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return;

    if (!form.name.trim()) {
      setErrors({ name: 'Event name is required' });
      toast.error('Event name is required');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        tagline: form.tagline.trim() || undefined,
        description: form.description.trim() || undefined,
        eventType: form.eventType,
        tags: form.tags
          ? form.tags
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
          : [],
        bannerUrl: form.bannerUrl.trim() || undefined,
        startDate: form.startDate ? new Date(form.startDate).toISOString() : undefined,
        endDate: form.endDate ? new Date(form.endDate).toISOString() : undefined,
        venue: {
          name: form.venueName.trim(),
          address: form.venueAddress.trim() || undefined,
          mapUrl: form.venueMapUrl.trim() || undefined,
          lat: form.lat !== null && form.lat !== undefined && form.lat !== '' ? Number(form.lat) : undefined,
          lng: form.lng !== null && form.lng !== undefined && form.lng !== '' ? Number(form.lng) : undefined,
        },
        ...(form.lat !== null && form.lat !== undefined && form.lat !== '' && form.lng !== null && form.lng !== undefined && form.lng !== ''
          ? { map: { center: { lat: Number(form.lat), lng: Number(form.lng) } } }
          : {}),
        visibility: form.visibility,
        isPaid: Boolean(form.isPaid),
        price: form.isPaid ? Number(form.price || 0) : 0,
        currency: form.currency || 'USD',
        registration: {
          mode: form.registrationMode,
          isPaid: Boolean(form.isPaid),
          price: form.isPaid ? Number(form.price || 0) : 0,
          currency: form.currency || 'USD',
          externalUrl: form.registrationMode === 'external' ? form.externalUrl.trim() : undefined,
          maxAttendees: form.maxAttendees ? parseInt(form.maxAttendees, 10) : undefined,
          eligibility: form.eligibility.trim() || undefined,
        },
        enabledSections: form.enabledSections,
        maxAttendees: form.maxAttendees ? parseInt(form.maxAttendees, 10) : undefined,
      };

      const res = await api.put(`/organizer/events/${event._id}`, payload);
      if (res.data.success) {
        clearWorkspaceCache();
        clearMapDataCache(event._id);
        zonesCache.delete(event._id);
        toast.success('Event details saved successfully!');
        setDirty(false);
        onRefresh();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update event';
      toast.error(msg);
      if (err.response?.data?.errors) {
        setErrors(err.response.data.errors);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} style={{ maxWidth: '850px' }}>
      {!canEdit && (
        <div
          style={{
            padding: '0.75rem 1rem',
            background: '#fef3c7',
            border: '1px solid #fde68a',
            borderRadius: '8px',
            color: '#92400e',
            fontSize: '0.85rem',
            fontWeight: 600,
            marginBottom: '1.25rem',
          }}
        >
          🔒 Read-only view. You do not have permission (`event:edit`) to modify event details.
        </div>
      )}

      {dirty && canEdit && (
        <div
          style={{
            padding: '0.625rem 1rem',
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            borderRadius: '8px',
            color: '#1d4ed8',
            fontSize: '0.85rem',
            fontWeight: 600,
            marginBottom: '1.25rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>⚠️ You have unsaved changes.</span>
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      )}

      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.75rem',
          marginBottom: '1.5rem',
        }}
      >
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1.25rem', color: '#0f172a' }}>
          Basics & Classification
        </h3>

        <FormField
          id="detail-name"
          label="Event Name"
          required
          disabled={!canEdit}
          value={form.name}
          onChange={(e) => update('name', e.target.value)}
          error={errors.name}
        />

        <FormField
          id="detail-tagline"
          label="Tagline"
          disabled={!canEdit}
          value={form.tagline}
          onChange={(e) => update('tagline', e.target.value)}
        />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <FormField
            id="detail-type"
            label="Event Type"
            type="select"
            disabled={!canEdit}
            value={form.eventType}
            onChange={(e) => update('eventType', e.target.value)}
          >
            <option value="fest">Fest / Festival</option>
            <option value="concert">Music / Concert</option>
            <option value="hackathon">Hackathon</option>
            <option value="workshop">Workshop</option>
            <option value="conference">Conference</option>
            <option value="exhibition">Exhibition</option>
            <option value="sports">Sports</option>
            <option value="meetup">Meetup</option>
            <option value="webinar">Webinar</option>
            <option value="other">Other</option>
          </FormField>

          <FormField
            id="detail-tags"
            label="Tags (comma-separated)"
            disabled={!canEdit}
            value={form.tags}
            onChange={(e) => update('tags', e.target.value)}
          />
        </div>

        <FormField
          id="detail-desc"
          label="Description"
          type="textarea"
          rows={4}
          disabled={!canEdit}
          value={form.description}
          onChange={(e) => update('description', e.target.value)}
        />

        <FormField
          id="detail-banner"
          label="Banner Image URL"
          disabled={!canEdit}
          value={form.bannerUrl}
          onChange={(e) => update('bannerUrl', e.target.value)}
        />
      </div>

      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.75rem',
          marginBottom: '1.5rem',
        }}
      >
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1.25rem', color: '#0f172a' }}>
          Dates and Venue
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <FormField
            id="detail-start"
            label="Start Date & Time"
            type="datetime-local"
            disabled={!canEdit}
            value={form.startDate}
            onChange={(e) => update('startDate', e.target.value)}
          />
          <FormField
            id="detail-end"
            label="End Date & Time"
            type="datetime-local"
            disabled={!canEdit}
            value={form.endDate}
            onChange={(e) => update('endDate', e.target.value)}
          />
        </div>

        <FormField
          id="detail-venue-name"
          label="Venue Name"
          required
          disabled={!canEdit}
          value={form.venueName}
          onChange={(e) => update('venueName', e.target.value)}
        />

        <FormField
          id="detail-venue-address"
          label="Venue Address"
          disabled={!canEdit}
          value={form.venueAddress}
          onChange={(e) => update('venueAddress', e.target.value)}
        />

        <MapPicker
          lat={form.lat}
          lng={form.lng}
          disabled={!canEdit}
          onChange={({ lat, lng }) => {
            update('lat', lat);
            update('lng', lng);
          }}
        />
      </div>

      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.75rem',
          marginBottom: '1.5rem',
        }}
      >
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1.25rem', color: '#0f172a' }}>
          Audience & Registration
        </h3>

        <FormField
          id="detail-visibility"
          label="Visibility"
          type="select"
          disabled={!canEdit}
          value={form.visibility}
          onChange={(e) => update('visibility', e.target.value)}
        >
          <option value="public">🌐 Public (All Visitors & Colleges)</option>
          <option value="college">🏛️ College-Restricted (My College Only)</option>
          <option value="private">🔒 Private (Invited Emails Only)</option>
        </FormField>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <FormField
            id="detail-reg-mode"
            label="Registration Mode"
            type="select"
            disabled={!canEdit}
            value={form.registrationMode}
            onChange={(e) => update('registrationMode', e.target.value)}
          >
            <option value="internal">EventOS Internal (QR Tickets)</option>
            <option value="external">External Link</option>
            <option value="none">No Registration (Walk-in)</option>
          </FormField>

          <FormField
            id="detail-reg-cap"
            label="Capacity (Max Attendees)"
            type="number"
            disabled={!canEdit}
            value={form.maxAttendees}
            onChange={(e) => update('maxAttendees', e.target.value)}
          />
        </div>

        <div style={{ marginTop: '1rem', padding: '1rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#1e293b', marginBottom: '0.5rem' }}>
            Ticket Admission Pricing
          </label>
          <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.75rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}>
              <input
                type="radio"
                name="isPaid"
                disabled={!canEdit}
                checked={!form.isPaid}
                onChange={() => update('isPaid', false)}
              />
              <span>✨ Free RSVP</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}>
              <input
                type="radio"
                name="isPaid"
                disabled={!canEdit}
                checked={form.isPaid}
                onChange={() => update('isPaid', true)}
              />
              <span>💳 Paid Event</span>
            </label>
          </div>

          {form.isPaid && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '0.5rem' }}>
              <FormField
                id="detail-ticket-price"
                label="Ticket Price"
                type="number"
                min="0"
                step="0.01"
                disabled={!canEdit}
                value={form.price}
                onChange={(e) => update('price', e.target.value)}
                hint="Collected via platform Stripe account"
              />
              <FormField
                id="detail-ticket-currency"
                label="Currency"
                type="select"
                disabled={!canEdit}
                value={form.currency}
                onChange={(e) => update('currency', e.target.value)}
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="INR">INR (₹)</option>
                <option value="CAD">CAD ($)</option>
                <option value="AUD">AUD ($)</option>
              </FormField>
            </div>
          )}
        </div>

        {form.registrationMode === 'external' && (
          <FormField
            id="detail-ext-url"
            label="External Registration URL"
            disabled={!canEdit}
            value={form.externalUrl}
            onChange={(e) => update('externalUrl', e.target.value)}
          />
        )}
      </div>

      {canEdit && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || !dirty}
          >
            {saving ? 'Saving...' : 'Save Details'}
          </button>
        </div>
      )}
    </form>
  );
}

