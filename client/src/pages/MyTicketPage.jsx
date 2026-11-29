import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import Ticket from "../ui/Ticket";
import RuledListRow from "../ui/RuledListRow";
import EmptyState from "../ui/EmptyState";
import Skeleton from "../ui/Skeleton";
import Pill, { statusVariant, statusLabel } from "../ui/Pill";
import Button from "../ui/Button";

export default function MyTicketPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isOnline = useOnlineStatus();

  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);

  // Selected pass for viewing
  const [activeReg, setActiveReg] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [loadingQr, setLoadingQr] = useState(false);
  const [qrError, setQrError] = useState("");
  const [qrRetry, setQrRetry] = useState(0);

  useEffect(() => {
    document.title = "My Tickets — EventOS";
  }, []);

  useEffect(() => {
    let mounted = true;

    const loadRegistrations = async () => {
      setLoading(true);

      // Check locally cached registrations
      let cachedRegs = [];
      try {
        const stored = localStorage.getItem("eventos_cached_registrations");
        if (stored) cachedRegs = JSON.parse(stored);
      } catch {
        // Local storage parse issue
      }

      if (mounted && cachedRegs.length > 0) {
        setRegistrations(cachedRegs);
        setActiveReg(cachedRegs[0]);
      }

      if (isOnline) {
        try {
          const res = await api.get("/me/registrations");
          if (mounted && res.data.success) {
            setRegistrations(res.data.data);
            setActiveReg(res.data.data[0] || null);
            try {
              localStorage.setItem(
                "eventos_cached_registrations",
                JSON.stringify(res.data.data),
              );
            } catch {
              // Ignore quota
            }
          }
        } catch {
          if (mounted && cachedRegs.length === 0) {
            toast.error("Failed to load registrations");
          }
        }
      }

      if (mounted) setLoading(false);
    };

    loadRegistrations();
    return () => {
      mounted = false;
    };
  }, [isOnline]);

  // Load or fetch the server-signed QR for the selected confirmed registration.
  useEffect(() => {
    let mounted = true;
    setQrDataUrl("");
    setQrError("");
    setLoadingQr(false);

    if (!activeReg || activeReg.status !== "registered") return;

    const eventId =
      activeReg.event?._id ||
      activeReg.event?.id ||
      (typeof activeReg.event === "string" ? activeReg.event : null);
    const ticketKey = `eventos_ticket_qr_${activeReg.ticketId || activeReg._id}`;

    try {
      const cachedQr = localStorage.getItem(ticketKey);
      if (cachedQr) {
        setQrDataUrl(cachedQr);
        if (!isOnline) return;
      }
    } catch {
      // A blocked or unavailable cache must not prevent an online QR request.
    }

    if (!isOnline) return;
    if (!eventId) {
      setQrError(
        "Event ID missing. Refresh the page to reload your registration.",
      );
      return;
    }

    setLoadingQr(true);
    api
      .post("/qr/ticket", { eventId })
      .then((res) => {
        if (!res.data.success || !res.data.data?.qr) {
          throw new Error(
            res.data.message || "The server did not return a QR code.",
          );
        }
        if (!mounted) return;
        setQrDataUrl(res.data.data.qr);
        try {
          localStorage.setItem(ticketKey, res.data.data.qr);
        } catch {
          // The QR remains usable even if the cache cannot be written.
        }
      })
      .catch((err) => {
        if (!mounted) return;
        setQrDataUrl("");
        const message =
          err.response?.data?.message ||
          err.message ||
          "Could not generate ticket QR code.";
        setQrError(message);
      })
      .finally(() => {
        if (mounted) setLoadingQr(false);
      });

    return () => {
      mounted = false;
    };
  }, [activeReg, isOnline, qrRetry]);

  if (loading) {
    return (
      <div
        className="container-public"
        style={{ padding: "var(--space-xl) var(--space-md)" }}
      >
        <Skeleton type="row" count={4} />
      </div>
    );
  }

  return (
    <div
      className="container-public"
      style={{ padding: "var(--space-xl) var(--space-md) var(--space-2xl)" }}
    >
      <div style={{ marginBottom: "var(--space-xl)" }}>
        <h1
          style={{
            fontSize: "var(--text-3xl)",
            fontWeight: 700,
            color: "var(--color-ink)",
          }}
        >
          My tickets
        </h1>
        <p
          style={{
            fontSize: "var(--text-sm)",
            color: "var(--color-muted)",
            marginTop: "var(--space-2xs)",
          }}
        >
          Show your ticket at the entrance. Tickets are saved on this device and
          work offline.
        </p>
      </div>

      {registrations.length === 0 ? (
        <EmptyState
          title="No tickets yet."
          description="When you register for an event, your digital entry pass will appear here."
          action={
            <Button as={Link} to="/events" variant="primary">
              Discover events
            </Button>
          }
        />
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              registrations.length > 1
                ? "minmax(0, 1.1fr) minmax(0, 1fr)"
                : "1fr",
            gap: "var(--space-xl)",
            alignItems: "start",
          }}
        >
          {/* List of registrations if more than 1 */}
          {registrations.length > 1 && (
            <div>
              <div
                style={{
                  fontSize: "var(--text-sm)",
                  fontWeight: 600,
                  color: "var(--color-muted)",
                  marginBottom: "var(--space-xs)",
                }}
              >
                {registrations.length} tickets
              </div>

              <ul className="ruled-list">
                {registrations.map((reg) => {
                  const isSelected = activeReg?._id === reg._id;
                  const ev = reg.event || {};
                  const dateObj = ev.startDate ? new Date(ev.startDate) : null;
                  const day = dateObj ? dateObj.getDate() : undefined;
                  const weekday = dateObj
                    ? dateObj.toLocaleDateString(undefined, {
                        weekday: "short",
                      })
                    : undefined;
                  const venueName =
                    typeof ev.venue === "object" ? ev.venue?.name : ev.venue;

                  return (
                    <RuledListRow
                      key={reg._id}
                      day={day}
                      weekday={weekday}
                      title={ev.name || "Event pass"}
                      detail={venueName || "Venue announced soon"}
                      pill={
                        <Pill variant={statusVariant(reg.status)}>
                          {statusLabel(reg.status)}
                        </Pill>
                      }
                      onClick={() => setActiveReg(reg)}
                      style={{
                        background: isSelected
                          ? "var(--color-paper-2)"
                          : undefined,
                        paddingInline: "var(--space-xs)",
                      }}
                    />
                  );
                })}
              </ul>
            </div>
          )}

          {/* Active Ticket Card */}
          {activeReg && (
            <div style={{ position: "sticky", top: "84px" }}>
              {activeReg.status === "waitlisted" ? (
                <div className="well" style={{ maxWidth: "480px" }}>
                  <h2
                    style={{
                      fontSize: "var(--text-xl)",
                      marginBottom: "var(--space-xs)",
                    }}
                  >
                    You are on the waitlist.
                  </h2>
                  <p
                    style={{
                      color: "var(--color-muted)",
                      fontSize: "var(--text-sm)",
                    }}
                  >
                    We will email you if a place opens. Your ticket and entrance
                    code will be issued once confirmed.
                  </p>
                </div>
              ) : activeReg.status === "pending_approval" ? (
                <div className="well" style={{ maxWidth: "480px" }}>
                  <h2
                    style={{
                      fontSize: "var(--text-xl)",
                      marginBottom: "var(--space-xs)",
                    }}
                  >
                    Registration under review.
                  </h2>
                  <p
                    style={{
                      color: "var(--color-muted)",
                      fontSize: "var(--text-sm)",
                    }}
                  >
                    Event staff are reviewing your registration. Your ticket
                    will appear here once approved.
                  </p>
                </div>
              ) : (
                <Ticket
                  eventName={activeReg.event?.name}
                  attendeeName={user?.name || "Attendee"}
                  date={
                    activeReg.event?.startDate
                      ? new Date(activeReg.event.startDate).toLocaleDateString(
                          undefined,
                          {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          },
                        )
                      : undefined
                  }
                  time={
                    activeReg.event?.startDate
                      ? new Date(activeReg.event.startDate).toLocaleTimeString(
                          undefined,
                          {
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )
                      : undefined
                  }
                  venue={
                    typeof activeReg.event?.venue === "object"
                      ? activeReg.event.venue?.name
                      : activeReg.event?.venue
                  }
                  status={activeReg.status}
                  ticketCode={
                    activeReg.ticketId
                      ? `TICKET-${activeReg.ticketId.slice(0, 8).toUpperCase()}`
                      : undefined
                  }
                  qrCode={
                    loadingQr ? (
                      <div
                        style={{
                          padding: "var(--space-lg)",
                          textAlign: "center",
                          fontSize: "var(--text-xs)",
                          color: "var(--color-muted)",
                        }}
                      >
                        Generating ticket...
                      </div>
                    ) : qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt="Ticket QR code"
                        style={{
                          display: "block",
                          width: "100%",
                          height: "auto",
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          padding: "var(--space-md)",
                          textAlign: "center",
                          fontSize: "var(--text-xs)",
                          color: "var(--color-muted)",
                        }}
                      >
                        <p role={qrError ? "alert" : undefined}>
                          {qrError ||
                            (isOnline
                              ? "Ticket code not loaded yet."
                              : "Connect online once to load ticket code.")}
                        </p>
                        {isOnline && (
                          <Button
                            variant="secondary"
                            onClick={() => setQrRetry((value) => value + 1)}
                          >
                            Retry QR
                          </Button>
                        )}
                      </div>
                    )
                  }
                  doorText="Show this at the door."
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
