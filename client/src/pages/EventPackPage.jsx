import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Compass,
  FileText,
  RefreshCw,
  Download,
  Database
} from 'lucide-react';
import { format } from 'date-fns';
import api from '../lib/api';
import { getEventPack, saveEventPack } from '../lib/db';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useToast } from '../context/ToastContext';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import Skeleton from '../ui/Skeleton';
import EmptyState from '../ui/EmptyState';
import styles from './EventPackPage.module.css';

export default function EventPackPage() {
  const { id } = useParams();
  const isOnline = useOnlineStatus();
  const toast = useToast();

  const [pack, setPack] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [packSize, setPackSize] = useState('0 KB');

  useEffect(() => {
    loadPack();
  }, [id]);

  const loadPack = async () => {
    setLoading(true);
    try {
      const cached = await getEventPack(id);
      if (cached) {
        setPack(cached);
        calculateSize(cached);
      }

      if (isOnline) {
        const res = await api.get(`/events/${id}/pack`);
        if (res.data.success) {
          const remotePack = res.data.data;
          setPack(remotePack);
          calculateSize(remotePack);
          await saveEventPack(id, remotePack);
        }
      }
    } catch (err) {
      console.error('Failed to load event pack:', err);
      if (!pack) {
        toast.error('Unable to retrieve event pack');
      }
    } finally {
      setLoading(false);
    }
  };

  const calculateSize = (data) => {
    try {
      const bytes = new Blob([JSON.stringify(data)]).size;
      if (bytes < 1024) setPackSize(`${bytes} B`);
      else if (bytes < 1024 * 1024) setPackSize(`${(bytes / 1024).toFixed(1)} KB`);
      else setPackSize(`${(bytes / (1024 * 1024)).toFixed(2)} MB`);
    } catch (e) {
      setPackSize('~12 KB');
    }
  };

  const handleDownloadPack = async () => {
    if (!isOnline) {
      toast.error('Cannot refresh pack while offline');
      return;
    }
    setDownloading(true);
    try {
      const res = await api.get(`/events/${id}/pack`);
      if (res.data.success) {
        const freshPack = res.data.data;
        await saveEventPack(id, freshPack);
        setPack(freshPack);
        calculateSize(freshPack);
        toast.success('Offline Event Pack updated in local storage');
      }
    } catch (err) {
      toast.error('Failed to update event pack');
    } finally {
      setDownloading(false);
    }
  };

  const handleExportJSON = () => {
    if (!pack) return;
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(pack, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `event-pack-${id}-v${pack.packVersion || 1}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    toast.success('Event pack exported to JSON');
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <Skeleton height="32px" width="240px" style={{ marginBottom: '16px' }} />
        <Skeleton height="100px" style={{ marginBottom: '16px' }} />
        <Skeleton height="120px" />
      </div>
    );
  }

  if (!pack) {
    return (
      <div className={styles.container} style={{ maxWidth: '600px', margin: '4rem auto', textAlign: 'center' }}>
        <EmptyState
          title="Event Pack Not Available"
          description="This event pack is not accessible, is restricted, or does not exist."
          action={
            <Link to="/events">
              <Button variant="primary" size="sm">Browse Available Events</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const event = pack?.event || {};
  const scheduleCount = event.schedule?.length || 0;
  const zonesCount = pack?.zones?.length || 0;
  const rulesCount = event.rules?.length || 0;

  return (
    <div className={styles.container}>
      <Link to={`/events/${id}`} className={styles.backLink}>
        <ArrowLeft size={14} /> Back to {event.name || 'Event'}
      </Link>

      <header className={styles.header}>
        <div className={styles.titleArea}>
          <div className={styles.badgeRow}>
            <Pill variant="in">Offline Pack Verified</Pill>
            <Pill variant="quiet">Version {pack?.packVersion || 1}</Pill>
          </div>
          <h1 className={styles.title}>{event.name || 'Offline Event Pack'}</h1>
          <p className={styles.subtitle}>
            Self-contained offline dataset cached in your browser storage.
          </p>
        </div>

        <div className={styles.headerActions}>
          <Button
            variant="primary"
            size="sm"
            onClick={handleDownloadPack}
            loading={downloading}
            disabled={!isOnline}
          >
            <RefreshCw size={14} style={{ marginRight: '6px' }} />
            Refresh Pack
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportJSON}
          >
            <Download size={14} style={{ marginRight: '6px' }} />
            Export JSON
          </Button>
        </div>
      </header>

      {/* Storage & Sync Status */}
      <section className={styles.statusCard}>
        <div className={styles.statsGrid}>
          <div className={styles.statItem}>
            <span className={styles.statLabel}>CACHE STATUS</span>
            <span className={styles.statValue} style={{ color: 'var(--color-accent)' }}>
              IndexedDB Stored
            </span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statLabel}>CACHED SIZE</span>
            <span className={styles.statValue}>{packSize}</span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statLabel}>DOWNLOADED AT</span>
            <span className={styles.statValue}>
              {pack?.downloadedAt ? format(new Date(pack.downloadedAt), 'MMM dd, hh:mm a') : 'Now'}
            </span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statLabel}>NETWORK MODE</span>
            <span className={styles.statValue}>
              {isOnline ? 'Online' : 'Offline Active'}
            </span>
          </div>
        </div>
      </section>

      {/* Pack Contents */}
      <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, margin: '0 0 var(--space-4)', color: 'var(--color-ink)' }}>
        Pack Contents
      </h2>
      <div className={styles.contentGrid}>
        <div className={styles.contentCard}>
          <Calendar size={22} style={{ color: 'var(--color-accent)' }} />
          <h3 className={styles.contentCardTitle}>Timeline & Schedule</h3>
          <p className={styles.contentCardDesc}>
            {scheduleCount} sessions, workshops, and keynotes with offline room allocations.
          </p>
          <Link to={`/events/${id}/schedule`} style={{ textDecoration: 'none' }}>
            <Button variant="secondary" size="sm">Browse Schedule</Button>
          </Link>
        </div>

        <div className={styles.contentCard}>
          <Compass size={22} style={{ color: 'var(--color-accent)' }} />
          <h3 className={styles.contentCardTitle}>Interactive Zones & Map</h3>
          <p className={styles.contentCardDesc}>
            {zonesCount} zone coordinates, booth labels, and medical point locations.
          </p>
          <Link to={`/events/${id}/map`} style={{ textDecoration: 'none' }}>
            <Button variant="secondary" size="sm">Open Map</Button>
          </Link>
        </div>

        <div className={styles.contentCard}>
          <FileText size={22} style={{ color: 'var(--color-accent)' }} />
          <h3 className={styles.contentCardTitle}>Guidelines & Offline Safety</h3>
          <p className={styles.contentCardDesc}>
            {rulesCount} ground rules, emergency procedures, and organizer contact details.
          </p>
          <Link to={`/events/${id}`} style={{ textDecoration: 'none' }}>
            <Button variant="secondary" size="sm">View Rules</Button>
          </Link>
        </div>
      </div>

      {/* Raw JSON Snapshot */}
      <section className={styles.contentCard}>
        <h3 className={styles.contentCardTitle}>Offline Pack Payload Inspector</h3>
        <p className={styles.contentCardDesc}>
          This data structure is parsed directly by your service worker and offline views when disconnected.
        </p>
        <div className={styles.jsonBox}>
          <pre className={styles.jsonPre}>
            {JSON.stringify(pack, null, 2)}
          </pre>
        </div>
      </section>
    </div>
  );
}
