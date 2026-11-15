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
import EmptyTicket from '../ui/EmptyTicket';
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
      <div className={styles.container} style={{ maxWidth: '640px', margin: '4rem auto' }}>
        <EmptyTicket
          title="Event pack not found"
          description="This event pack is not accessible, is restricted, or does not exist."
          action={
            <Button as={Link} to="/events" variant="primary">
              Discover events
            </Button>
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
        <ArrowLeft size={14} /> Back to event details
      </Link>

      <header className={styles.header}>
        <div className={styles.titleArea}>
          <div className={styles.badgeRow}>
            <Pill variant="in">Offline pack verified</Pill>
            <Pill variant="quiet">Version {pack?.packVersion || 1}</Pill>
          </div>
          <h1 className={styles.title}>{event.name || 'Offline event pack'}</h1>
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
            Refresh pack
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

      {/* Storage & Sync Status Well */}
      <section className={styles.statusWell}>
        <div className={styles.statsGrid}>
          <div className={styles.statItem}>
            <span className={styles.statLabel}>Storage state</span>
            <span className={styles.statValue}>Saved in browser</span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statLabel}>Dataset size</span>
            <span className={styles.statValue}>{packSize}</span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statLabel}>Last synchronized</span>
            <span className={styles.statValue}>
              {pack?.downloadedAt ? format(new Date(pack.downloadedAt), 'MMM dd, hh:mm a') : 'Current'}
            </span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statLabel}>Network connection</span>
            <span className={styles.statValue}>
              {isOnline ? 'Online' : 'You are offline'}
            </span>
          </div>
        </div>
      </section>

      {/* Pack Contents List */}
      <h2 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 var(--space-4, 16px)', color: 'var(--color-ink)' }}>
        Pack contents
      </h2>
      <ul className={styles.packList}>
        <li className={styles.packRow}>
          <Calendar size={20} style={{ color: 'var(--color-accent)' }} aria-hidden="true" />
          <div>
            <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-ink)' }}>
              Schedule & sessions
            </div>
            <div style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '2px' }}>
              {scheduleCount} sessions, workshops, and keynotes with room allocations.
            </div>
          </div>
          <Button as={Link} to={`/events/${id}/schedule`} variant="secondary" size="sm">
            Browse schedule
          </Button>
        </li>

        <li className={styles.packRow}>
          <Compass size={20} style={{ color: 'var(--color-accent)' }} aria-hidden="true" />
          <div>
            <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-ink)' }}>
              Venue map & zones
            </div>
            <div style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '2px' }}>
              {zonesCount} zone coordinates, booths, and key locations.
            </div>
          </div>
          <Button as={Link} to={`/events/${id}/map`} variant="secondary" size="sm">
            Open map
          </Button>
        </li>

        <li className={styles.packRow}>
          <FileText size={20} style={{ color: 'var(--color-accent)' }} aria-hidden="true" />
          <div>
            <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-ink)' }}>
              Guidelines & organizer details
            </div>
            <div style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '2px' }}>
              {rulesCount} ground rules, emergency procedures, and contact points.
            </div>
          </div>
          <Button as={Link} to={`/events/${id}`} variant="secondary" size="sm">
            View rules
          </Button>
        </li>
      </ul>

      {/* Raw JSON Snapshot Disclosure */}
      <details className={styles.inspector}>
        <summary>Inspect raw pack payload</summary>
        <pre className={styles.jsonPre}>
          {JSON.stringify(pack, null, 2)}
        </pre>
      </details>
    </div>
  );
}
