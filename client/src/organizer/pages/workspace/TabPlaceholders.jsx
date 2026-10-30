import EmptyState from '../../components/EmptyState';

export function TabIncidentsPlaceholder() {
  return (
    <EmptyState
      icon="🚨"
      title="Incident Command Center"
      description="The real-time incident resolution workflow, volunteer task assignment, and live dispatch system will arrive in Prompt 8."
      action={
        <span
          style={{
            fontSize: '0.8rem',
            fontWeight: 700,
            background: '#eff6ff',
            color: '#1d4ed8',
            padding: '4px 12px',
            borderRadius: '9999px',
          }}
        >
          Coming in Prompt 8
        </span>
      }
    />
  );
}

export function TabAnalyticsPlaceholder() {
  return (
    <EmptyState
      icon="📊"
      title="Analytics & Attendance Intelligence"
      description="Aggregated attendee demographics, attendance velocity, and zone density analytics will arrive in Prompt 9."
      action={
        <span
          style={{
            fontSize: '0.8rem',
            fontWeight: 700,
            background: '#fef3c7',
            color: '#b45309',
            padding: '4px 12px',
            borderRadius: '9999px',
          }}
        >
          Coming in Prompt 9
        </span>
      }
    />
  );
}

