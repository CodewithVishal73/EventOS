import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import api from '../lib/api';
import {
  getEventPack,
  getAllEventPacks,
  applyPackUpdate,
  saveGateRoster,
  getGateRoster,
  recordLocalCheckin,
} from '../lib/db';
import { verifyCompactQR } from '../lib/verify';

export default function QRScannerPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { user, isOrganizer } = useAuth();
  const isOnline = useOnlineStatus();

  // Mode: 'general' or 'gate'
  const [scannerMode, setScannerMode] = useState('general');

  // Gate mode state
  const [savedPacks, setSavedPacks] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [gateRoster, setGateRoster] = useState(null);
  const [downloadingRoster, setDownloadingRoster] = useState(false);

  // Scanner state
  const [scanning, setScanning] = useState(false);
  const [scanOutcome, setScanOutcome] = useState(null);
  const [manualInput, setManualInput] = useState('');
  const [processing, setProcessing] = useState(false);

  const scannerInstance = useRef(null);

  // Load saved packs for Gate Mode selection
  useEffect(() => {
    getAllEventPacks().then((packs) => {
      setSavedPacks(packs);
      if (packs.length > 0 && !selectedEventId) {
        setSelectedEventId(packs[0].eventId || packs[0].event?._id);
      }
    });
  }, [selectedEventId]);

  // Load local gate roster when event changes
  useEffect(() => {
    if (selectedEventId) {
      getGateRoster(selectedEventId).then((r) => setGateRoster(r || null));
    }
  }, [selectedEventId]);

  useEffect(() => {
    return () => {
      if (scannerInstance.current) {
        scannerInstance.current.clear().catch(() => {});
      }
    };
  }, []);

  const handleDownloadRoster = async () => {
    if (!selectedEventId) return;
    setDownloadingRoster(true);
    try {
      const res = await api.get(`/organizer/events/${selectedEventId}/roster`);
      if (res.data.success) {
        await saveGateRoster(res.data.data);
        setGateRoster(res.data.data);
        toast.success('Gate Roster Downloaded', `${res.data.data.count} attendees saved for offline check-in.`);
      }
    } catch (err) {
      toast.error('Download Failed', err.response?.data?.message || 'Could not download gate roster.');
    } finally {
      setDownloadingRoster(false);
    }
  };

  const startScanner = () => {
    setScanning(true);
    setScanOutcome(null);
    setTimeout(() => {
      scannerInstance.current = new Html5QrcodeScanner(
        'qr-reader',
        { fps: 10, qrbox: { width: 250, height: 250 } },
        false
      );
      scannerInstance.current.render(
        async (decodedText) => {
          await processScannedText(decodedText);
          stopScanner();
        },
        () => {}
      );
    }, 100);
  };

  const stopScanner = () => {
    if (scannerInstance.current) {
      scannerInstance.current.clear().catch(() => {});
      scannerInstance.current = null;
    }
    setScanning(false);
  };

  const processScannedText = async (text) => {
    setProcessing(true);
    setScanOutcome(null);

    try {
      const rawText = text.trim();

      // Check if Place QR "You Are Here" deep link: /events/:id/map?from=:placeId
      const mapMatch = rawText.match(/\/events\/([^/?#]+)\/map\?from=([^&#]+)/);
      if (mapMatch) {
        const targetEventId = mapMatch[1];
        const fromPlaceId = mapMatch[2];
        toast.success('📍 You Are Here QR Recognized', 'Setting start point on campus map...');
        navigate(`/events/${targetEventId}/map?from=${fromPlaceId}`);
        return;
      }

      // Check if signed compact format: payloadB64.sigB64
      if (rawText.includes('.')) {
        // Try decoding payload first to read eventId
        const [payloadB64] = rawText.split('.');
        let payloadObj = null;
        try {
          let b64 = payloadB64.replace(/-/g, '+').replace(/_/g, '/');
          while (b64.length % 4) b64 += '=';
          payloadObj = JSON.parse(atob(b64));
        } catch {
          setScanOutcome({
            valid: false,
            type: 'unknown',
            reason: 'Malformed QR payload: could not decode JSON.',
          });
          setProcessing(false);
          return;
        }

        const targetEventId = payloadObj.eventId || selectedEventId;

        // Retrieve public key from local downloaded Event Pack
        const cachedPack = await getEventPack(targetEventId);
        const publicKeyPem = cachedPack?.publicKey;

        if (!publicKeyPem) {
          setScanOutcome({
            valid: false,
            type: payloadObj.t || payloadObj.type || 'unknown',
            reason: `Offline verification key not found for event ${targetEventId}. Please download the Event Pack first.`,
          });
          setProcessing(false);
          return;
        }

        // Verify cryptographic signature with WebCrypto
        const verification = await verifyCompactQR(rawText, publicKeyPem);
        if (!verification.valid) {
          setScanOutcome({
            valid: false,
            type: payloadObj.t || payloadObj.type || 'unknown',
            reason: verification.reason || 'Cryptographic signature verification failed (tampered data).',
          });
          setProcessing(false);
          return;
        }

        const data = verification.payload;

        // ── Case A: Ticket QR ───────────────────────────────────────────────
        if (data.t === 'ticket' || data.type === 'ticket') {
          // Expiry check
          if (data.exp && data.exp < Math.floor(Date.now() / 1000)) {
            setScanOutcome({
              valid: false,
              type: 'ticket',
              reason: 'Ticket QR has expired.',
              data,
            });
            setProcessing(false);
            return;
          }

          // In Gate Mode: verify against offline roster and record check-in
          if (scannerMode === 'gate') {
            if (selectedEventId && String(data.eventId) !== String(selectedEventId)) {
              setScanOutcome({
                valid: false,
                type: 'ticket',
                reason: `Event mismatch! Ticket is for event ${data.eventId}, but gate is set to ${selectedEventId}.`,
                data,
              });
              setProcessing(false);
              return;
            }

            const rosterItem = gateRoster?.roster?.find((r) => r.ticketId === data.tid);
            const attendeeName = rosterItem?.attendeeName || 'Registered Attendee';

            // Record check-in in local IndexedDB
            const checkinResult = await recordLocalCheckin(data.eventId, data.tid, attendeeName);

            if (checkinResult.duplicate) {
              setScanOutcome({
                valid: false,
                type: 'ticket',
                duplicate: true,
                attendeeName,
                ticketId: data.tid,
                reason: checkinResult.message,
                data,
              });
            } else {
              setScanOutcome({
                valid: true,
                type: 'ticket',
                attendeeName,
                ticketId: data.tid,
                message: `✅ Check-in Recorded for ${attendeeName}`,
                data,
              });
              toast.success('Check-in Recorded!', attendeeName);
            }
          } else {
            // General Attendee mode verification
            setScanOutcome({
              valid: true,
              type: 'ticket',
              ticketId: data.tid,
              message: 'Valid signed ticket pass.',
              data,
            });
          }
        }

        // ── Case B: Event Update QR ─────────────────────────────────────────
        else if (data.t === 'update' || data.type === 'event-update') {
          // Expiry check
          if (data.expiresAt && data.expiresAt < Math.floor(Date.now() / 1000)) {
            setScanOutcome({
              valid: false,
              type: 'update',
              reason: 'Update QR code has expired.',
              data,
            });
            setProcessing(false);
            return;
          }

          try {
            await applyPackUpdate(data.eventId, data);
            setScanOutcome({
              valid: true,
              type: 'update',
              newVersion: data.newVersion,
              message: `✅ Update applied locally! Pack bumped to v${data.newVersion}.`,
              data,
            });
            toast.success('Update Applied!', `Pack updated to v${data.newVersion}`);
          } catch (updateErr) {
            setScanOutcome({
              valid: false,
              type: 'update',
              reason: updateErr.message,
              data,
            });
          }
        } else {
          setScanOutcome({
            valid: true,
            type: data.t || data.type || 'custom',
            message: 'Signed QR payload verified.',
            data,
          });
        }
      } else {
        // Fallback: legacy uncompacted JSON or plain string
        try {
          const parsed = JSON.parse(rawText);
          setScanOutcome({
            valid: false,
            type: parsed.type || 'legacy',
            reason: 'Unsigned legacy QR format. Cryptographic signature is missing.',
            data: parsed,
          });
        } catch {
          setScanOutcome({
            valid: false,
            type: 'text',
            reason: 'Unsigned text data. Cryptographic signature is missing.',
            rawText,
          });
        }
      }
    } catch (err) {
      setScanOutcome({
        valid: false,
        type: 'error',
        reason: err.message || 'Error processing QR code.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    await processScannedText(manualInput.trim());
  };

  return (
    <div className="animate-fade-in" style={{ maxWidth: '640px', margin: '0 auto', padding: '1.5rem 1rem 4rem' }}>
      {/* Header */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--color-ink)', marginBottom: '4px' }}>
          Pass verification
        </h1>
        <p style={{ fontSize: '0.875rem', color: 'var(--color-ink-2)' }}>
          Offline cryptographic verification for entry tickets and live event schedule updates.
        </p>
      </div>

      {/* Mode Switcher */}
      <div
        style={{
          display: 'flex',
          background: 'var(--color-paper-2)',
          padding: '4px',
          borderRadius: '10px',
          marginBottom: '1.5rem',
          gap: '4px',
          border: '1px solid var(--color-rule)',
        }}
      >
        <button
          type="button"
          onClick={() => {
            setScannerMode('general');
            setScanOutcome(null);
          }}
          style={{
            flex: 1,
            padding: '10px 12px',
            borderRadius: '8px',
            border: 'none',
            fontSize: '0.85rem',
            fontWeight: 600,
            cursor: 'pointer',
            background: scannerMode === 'general' ? 'var(--color-paper)' : 'transparent',
            color: 'var(--color-ink)',
            boxShadow: scannerMode === 'general' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
          }}
        >
          General Verification
        </button>
        <button
          type="button"
          onClick={() => {
            setScannerMode('gate');
            setScanOutcome(null);
          }}
          style={{
            flex: 1,
            padding: '10px 12px',
            borderRadius: '8px',
            border: 'none',
            fontSize: '0.85rem',
            fontWeight: 600,
            cursor: 'pointer',
            background: scannerMode === 'gate' ? 'var(--color-paper)' : 'transparent',
            color: 'var(--color-ink)',
            boxShadow: scannerMode === 'gate' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
          }}
        >
          Gate Mode (Staff and volunteer)
        </button>
      </div>

      {/* Gate Mode Controls */}
      {scannerMode === 'gate' && (
        <div
          style={{
            background: '#ffffff',
            border: '2px solid var(--ink, #0F0F10)',
            borderRadius: '20px',
            padding: '24px',
            marginBottom: '24px',
            boxShadow: '4px 4px 0 var(--ink, #0F0F10)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <strong style={{ fontSize: '18px', color: 'var(--ink, #0F0F10)' }}>Gate Check-in Mode</strong>
          </div>
          <p style={{ fontSize: '14px', color: 'var(--muted, #5E6068)', lineHeight: 1.5, marginBottom: '16px' }}>
            Verify attendee tickets offline with zero internet. Download the roster prior to the event; scans will check
            against the local list, flag duplicates, and automatically queue check-in sync events.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ink, #0F0F10)', display: 'block', marginBottom: '6px' }}>
                Select Event:
              </label>
              <select
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '12px',
                  border: '2px solid var(--ink, #0F0F10)',
                  fontSize: '14px',
                  fontWeight: 600,
                  background: '#ffffff',
                  color: 'var(--ink, #0F0F10)',
                  outline: 'none',
                }}
              >
                {savedPacks.map((p) => {
                  const eid = p.eventId || p.event?._id;
                  return (
                    <option key={eid} value={eid}>
                      {p.event?.name || eid} (v{p.packVersion})
                    </option>
                  );
                })}
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ fontSize: '14px', color: 'var(--ink, #0F0F10)' }}>
                {gateRoster ? (
                  <span>
                    Roster cached: <strong>{gateRoster.count} attendees</strong>
                  </span>
                ) : (
                  <span style={{ color: 'var(--color-muted)' }}>No roster saved locally</span>
                )}
              </div>

              {isOnline && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleDownloadRoster}
                  disabled={downloadingRoster || !selectedEventId}
                >
                  {downloadingRoster ? 'Downloading...' : 'Download Offline Roster'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Camera Scanner Card */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '20px',
          border: '2px solid var(--ink, #0F0F10)',
          boxShadow: '4px 4px 0 var(--ink, #0F0F10)',
          padding: '24px',
          marginBottom: '24px',
        }}
      >
        <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--ink, #0F0F10)', marginBottom: '16px' }}>
          Camera scan
        </h2>

        {!scanning ? (
          <button
            type="button"
            className="btn p"
            onClick={startScanner}
            style={{ width: '100%', height: '48px' }}
          >
            Start Camera Scanner
          </button>
        ) : (
          <div>
            <div id="qr-reader" style={{ width: '100%', borderRadius: '12px', border: '2px solid var(--ink, #0F0F10)', overflow: 'hidden' }} />
            <button
              type="button"
              className="btn"
              onClick={stopScanner}
              style={{ width: '100%', marginTop: '16px' }}
            >
              Stop Scanner
            </button>
          </div>
        )}
      </div>

      {/* Manual Input (Accessibility & Testing) */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '20px',
          border: '2px solid var(--ink, #0F0F10)',
          boxShadow: '4px 4px 0 var(--ink, #0F0F10)',
          padding: '24px',
          marginBottom: '24px',
        }}
      >
        <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--ink, #0F0F10)', marginBottom: '12px' }}>
          Manual paste
        </h2>
        <form onSubmit={handleManualSubmit}>
          <textarea
            rows={3}
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Paste compact signed QR string (payload.signature) or QR text..."
            style={{
              width: '100%',
              padding: '12px 14px',
              borderRadius: '12px',
              border: '2px solid var(--ink, #0F0F10)',
              fontSize: '14px',
              fontFamily: 'var(--font-mono)',
              marginBottom: '14px',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
          <button
            type="submit"
            className="btn"
            disabled={processing || !manualInput.trim()}
            style={{ width: '100%' }}
          >
            {processing ? 'Verifying Signature...' : 'Verify & Process QR'}
          </button>
        </form>
      </div>

      {/* Verification Result Card (§10 Check-in & Scanner patterns) */}
      {scanOutcome && (
        <div
          role="alert"
          style={{
            background: scanOutcome.valid && !scanOutcome.duplicate
              ? 'var(--color-accent-soft)'
              : scanOutcome.duplicate
              ? 'var(--color-paper-3)'
              : 'var(--color-danger-soft)',
            color: scanOutcome.valid && !scanOutcome.duplicate
              ? 'var(--color-accent-soft-ink)'
              : scanOutcome.duplicate
              ? 'var(--color-ink)'
              : 'var(--color-danger-soft-ink)',
            border: scanOutcome.duplicate
              ? '1px solid var(--color-ink)'
              : 'none',
            borderRadius: '12px',
            padding: '24px',
            marginBottom: '24px',
          }}
        >
          <div style={{ fontSize: '28px', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.1, marginBottom: '8px' }}>
            {scanOutcome.valid
              ? scanOutcome.duplicate
                ? 'Already checked in'
                : 'Checked in'
              : 'Not registered'}
          </div>

          <p style={{ fontSize: '15px', margin: '0 0 16px', lineHeight: 1.5, opacity: 0.9 }}>
            {scanOutcome.message || scanOutcome.reason}
          </p>

          {/* Detailed payload */}
          {scanOutcome.data && (
            <div
              style={{
                background: 'rgba(255, 255, 255, 0.85)',
                padding: '14px 16px',
                borderRadius: '8px',
                fontSize: '13px',
                fontFamily: 'var(--font-mono)',
                color: 'var(--color-ink)',
                display: 'grid',
                gap: '4px',
              }}
            >
              {scanOutcome.attendeeName && (
                <div>
                  <strong>Attendee:</strong> {scanOutcome.attendeeName}
                </div>
              )}
              {scanOutcome.data.tid && (
                <div>
                  <strong>Ticket ID:</strong> {scanOutcome.data.tid}
                </div>
              )}
              <div>
                <strong>Event ID:</strong> {scanOutcome.data.eventId}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
