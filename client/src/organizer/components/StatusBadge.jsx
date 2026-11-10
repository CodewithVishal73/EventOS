import Pill from '../../ui/Pill';

export default function StatusBadge({ status, type = 'status', className = '' }) {
  if (!status) return null;

  const normalized = String(status).toLowerCase();

  const getVariant = (s) => {
    if (['published', 'live', 'public', 'registered', 'active', 'owner'].includes(s)) return 'in';
    if (['cancelled', 'rejected', 'failed'].includes(s)) return 'danger';
    if (['draft', 'completed', 'viewer', 'waitlisted'].includes(s)) return 'neutral';
    if (['college', 'editor', 'ops', 'volunteer', 'admin', 'starting_soon'].includes(s)) return 'quiet';
    return 'neutral';
  };

  const getLabel = (s) => {
    const map = {
      live: 'Live Now',
      public: 'Public',
      college: 'College',
      private: 'Private',
      draft: 'Draft',
      published: 'Published',
      completed: 'Completed',
      cancelled: 'Cancelled',
      registered: 'Registered',
      waitlisted: 'Waitlisted',
      owner: 'Owner',
      editor: 'Editor',
      ops: 'Ops',
      volunteer: 'Volunteer',
      viewer: 'Viewer',
      admin: 'Admin',
    };
    return map[s] || status;
  };

  return (
    <Pill variant={getVariant(normalized)} className={className}>
      {getLabel(normalized)}
    </Pill>
  );
}
