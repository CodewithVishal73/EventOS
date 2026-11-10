import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from '../../ui/Button';

export default function Pagination({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  onPageChange,
  loading = false,
}) {
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label="Pagination Navigation"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 'var(--space-4) 0',
        marginTop: 'var(--space-4)',
        borderTop: '1px solid var(--color-border)',
        flexWrap: 'wrap',
        gap: 'var(--space-3)',
      }}
    >
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
        Showing page <strong style={{ color: 'var(--color-ink)' }}>{currentPage}</strong> of{' '}
        <strong style={{ color: 'var(--color-ink)' }}>{totalPages}</strong>
        {totalItems > 0 && ` (${totalItems} total)`}
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={currentPage <= 1 || loading}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous Page"
        >
          <ChevronLeft size={14} style={{ marginRight: '4px' }} /> Prev
        </Button>

        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, padding: '0 8px', fontFamily: 'var(--font-mono)' }}>
          {currentPage} / {totalPages}
        </span>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={currentPage >= totalPages || loading}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next Page"
        >
          Next <ChevronRight size={14} style={{ marginLeft: '4px' }} />
        </Button>
      </div>
    </nav>
  );
}
