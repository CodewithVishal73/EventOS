import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { SystemStatePage } from '../ui/SystemStates';
import Button from '../ui/Button';

export default function NotFoundPage() {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'Page Not Found — EventOS';
  }, []);

  return (
    <div style={{ padding: '0 var(--space-4, 16px)' }}>
      <SystemStatePage
        code="404 — NOT FOUND"
        title="This page doesn't exist"
        description="The link you followed may be broken, or the event or resource may have been moved or removed."
        action={
          <>
            <Button variant="primary" onClick={() => navigate('/events')}>
              Discover Events
            </Button>
            <Button variant="secondary" onClick={() => navigate('/')}>
              Home
            </Button>
          </>
        }
      />
    </div>
  );
}
