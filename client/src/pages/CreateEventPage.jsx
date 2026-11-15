import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Plus, MapPin, Tag, FileText, ArrowLeft } from 'lucide-react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import Button from '../ui/Button';
import Pill from '../ui/Pill';

export default function CreateEventPage() {
  const navigate = useNavigate();
  const toast = useToast();

  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    tagline: '',
    description: '',
    venue: '',
    startDate: '',
    endDate: '',
    maxAttendees: 500,
    isPaid: false,
    price: 0,
    currency: 'USD',
    status: 'published',
    bannerUrl: '',
    tags: '',
    rules: '',
  });

  const [scheduleItems, setScheduleItems] = useState([
    {
      title: 'Opening Keynote & Welcome',
      speaker: 'Keynote Speaker',
      venue: 'Main Auditorium',
      zone: 'Zone A',
      startTime: '',
      endTime: '',
      type: 'session',
      description: 'Welcome address and opening remarks.'
    }
  ]);

  const handleAddScheduleItem = () => {
    setScheduleItems([
      ...scheduleItems,
      {
        title: '',
        speaker: '',
        venue: '',
        zone: '',
        startTime: '',
        endTime: '',
        type: 'session',
        description: ''
      }
    ]);
  };

  const handleRemoveScheduleItem = (index) => {
    if (scheduleItems.length === 1) return;
    setScheduleItems(scheduleItems.filter((_, i) => i !== index));
  };

  const handleScheduleChange = (index, field, value) => {
    const updated = [...scheduleItems];
    updated[index][field] = value;
    setScheduleItems(updated);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.venue || !formData.startDate || !formData.endDate) {
      toast.error('Please fill in all required event details');
      return;
    }

    setLoading(true);
    try {
      const processedSchedule = scheduleItems
        .filter(item => item.title.trim())
        .map(item => ({
          ...item,
          startTime: item.startTime ? new Date(item.startTime).toISOString() : new Date(formData.startDate).toISOString(),
          endTime: item.endTime ? new Date(item.endTime).toISOString() : new Date(formData.endDate).toISOString(),
        }));

      const payload = {
        ...formData,
        isPaid: Boolean(formData.isPaid),
        price: formData.isPaid ? Number(formData.price) : 0,
        currency: formData.currency || 'USD',
        status: 'published',
        startDate: new Date(formData.startDate).toISOString(),
        endDate: new Date(formData.endDate).toISOString(),
        maxAttendees: Number(formData.maxAttendees),
        tags: formData.tags ? formData.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
        rules: formData.rules ? formData.rules.split('\n').map(r => r.trim()).filter(Boolean) : [],
        schedule: processedSchedule,
      };

      const res = await api.post('/organizer/events', payload);
      if (res.data?.success) {
        toast.success('Event published successfully!');
        navigate(`/events/${res.data.data._id}`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create event');
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '8px 12px',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--color-border)',
    background: 'var(--color-paper-2)',
    color: 'var(--color-ink)',
    fontSize: 'var(--text-sm)',
    outline: 'none',
  };

  const labelStyle = {
    display: 'block',
    fontSize: 'var(--text-xs)',
    fontWeight: 600,
    color: 'var(--color-ink)',
    marginBottom: '4px',
  };

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: 'var(--space-6) var(--space-4) 5rem' }}>
      <header style={{ marginBottom: 'var(--space-6)' }}>
        <button
          type="button"
          onClick={() => navigate('/events')}
          style={{
            background: 'none',
            border: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: 'var(--text-xs)',
            color: 'var(--color-muted)',
            cursor: 'pointer',
            padding: 0,
            marginBottom: 'var(--space-2)',
          }}
        >
          <ArrowLeft size={14} /> Back to Events
        </button>
        <h1 style={{ fontSize: 'var(--text-2xl)', fontWeight: 700, margin: 0, color: 'var(--color-ink)' }}>
          Create & Publish Event
        </h1>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', margin: '4px 0 0' }}>
          Define the event parameters, sub-events agenda, and participant capacity.
        </p>
      </header>

      <form onSubmit={handleSubmit}>
        {/* Core Info */}
        <section
          style={{
            background: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-sm)',
            padding: 'var(--space-6)',
            marginBottom: 'var(--space-6)',
          }}
        >
          <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: '0 0 var(--space-4)' }}>
            Basic Event Information
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
            <div>
              <label style={labelStyle}>Event Name *</label>
              <input
                type="text"
                value={formData.name}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Apex Tech Fest 2026"
                style={inputStyle}
                required
              />
            </div>

            <div>
              <label style={labelStyle}>Tagline</label>
              <input
                type="text"
                value={formData.tagline}
                onChange={e => setFormData({ ...formData, tagline: e.target.value })}
                placeholder="e.g. Where Resilience Meets Innovation"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Description</label>
              <textarea
                rows="3"
                value={formData.description}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
                placeholder="Summary of the fest, tracks, and target audience..."
                style={{ ...inputStyle, resize: 'vertical' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--space-4)' }}>
            <div>
              <label style={labelStyle}>Primary Venue *</label>
              <input
                type="text"
                value={formData.venue}
                onChange={e => setFormData({ ...formData, venue: e.target.value })}
                placeholder="e.g. Campus Convention Center"
                style={inputStyle}
                required
              />
            </div>

            <div>
              <label style={labelStyle}>Capacity (Max Attendees)</label>
              <input
                type="number"
                value={formData.maxAttendees}
                onChange={e => setFormData({ ...formData, maxAttendees: e.target.value })}
                style={inputStyle}
              />
            </div>
          </div>
        </section>

        {/* Schedule & Dates */}
        <section
          style={{
            background: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-sm)',
            padding: 'var(--space-6)',
            marginBottom: 'var(--space-6)',
          }}
        >
          <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: '0 0 var(--space-4)' }}>
            Date & Timeline
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
            <div>
              <label style={labelStyle}>Start Date & Time *</label>
              <input
                type="datetime-local"
                value={formData.startDate}
                onChange={e => setFormData({ ...formData, startDate: e.target.value })}
                style={inputStyle}
                required
              />
            </div>

            <div>
              <label style={labelStyle}>End Date & Time *</label>
              <input
                type="datetime-local"
                value={formData.endDate}
                onChange={e => setFormData({ ...formData, endDate: e.target.value })}
                style={inputStyle}
                required
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
            <h3 style={{ margin: 0, fontSize: 'var(--text-sm)', fontWeight: 700 }}>Initial Schedule Items</h3>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAddScheduleItem}
            >
              <Plus size={12} style={{ marginRight: '4px' }} /> Add Item
            </Button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {scheduleItems.map((item, idx) => (
              <div
                key={idx}
                style={{
                  padding: 'var(--space-4)',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--color-paper-2)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
                  <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-muted)', fontFamily: 'var(--font-mono)' }}>
                    ITEM #{idx + 1}
                  </span>
                  {scheduleItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveScheduleItem(idx)}
                      style={{ background: 'none', border: 'none', color: 'var(--color-danger)', cursor: 'pointer', fontSize: 'var(--text-xs)', fontWeight: 600 }}
                    >
                      ✕ Remove
                    </button>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
                  <input
                    type="text"
                    value={item.title}
                    onChange={e => handleScheduleChange(idx, 'title', e.target.value)}
                    placeholder="Session / Activity Title *"
                    style={inputStyle}
                    required
                  />
                  <input
                    type="text"
                    value={item.speaker}
                    onChange={e => handleScheduleChange(idx, 'speaker', e.target.value)}
                    placeholder="Speaker or Host"
                    style={inputStyle}
                  />
                  <select
                    value={item.type}
                    onChange={e => handleScheduleChange(idx, 'type', e.target.value)}
                    style={inputStyle}
                  >
                    <option value="session">Session</option>
                    <option value="workshop">Workshop</option>
                    <option value="break">Break</option>
                    <option value="ceremony">Ceremony</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--space-3)' }}>
                  <input
                    type="datetime-local"
                    value={item.startTime}
                    onChange={e => handleScheduleChange(idx, 'startTime', e.target.value)}
                    style={inputStyle}
                  />
                  <input
                    type="datetime-local"
                    value={item.endTime}
                    onChange={e => handleScheduleChange(idx, 'endTime', e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Extra Information */}
        <section
          style={{
            background: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-sm)',
            padding: 'var(--space-6)',
            marginBottom: 'var(--space-6)',
          }}
        >
          <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: '0 0 var(--space-4)' }}>
            Offline Guidelines & Tags
          </h2>

          <div style={{ marginBottom: 'var(--space-4)' }}>
            <label style={labelStyle}>Tags (comma separated)</label>
            <input
              type="text"
              value={formData.tags}
              onChange={e => setFormData({ ...formData, tags: e.target.value })}
              placeholder="hackathon, tech, outdoor, coding"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Guidelines & Rules (one per line)</label>
            <textarea
              rows="3"
              value={formData.rules}
              onChange={e => setFormData({ ...formData, rules: e.target.value })}
              placeholder="Keep student ID visible&#10;Follow designated emergency exits&#10;Report network disruptions to booth #4"
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          </div>
        </section>

        {/* Submit Actions */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={() => navigate('/events')}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={loading}
            style={{ minWidth: '160px' }}
          >
            {loading ? 'Creating...' : 'Publish Event'}
          </Button>
        </div>
      </form>
    </div>
  );
}
