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
        padding: '1rem 0',
        marginTop: '1rem',
        borderTop: '1px solid var(--color-border, #e2e8f0)',
        flexWrap: 'wrap',
        gap: '0.75rem',
      }}
    >
      <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary, #64748b)' }}>
        Showing page <strong>{currentPage}</strong> of <strong>{totalPages}</strong>
        {totalItems > 0 && ` (${totalItems} total items)`}
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={currentPage <= 1 || loading}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous Page"
        >
          ← Prev
        </button>

        <span style={{ fontSize: '0.85rem', fontWeight: 600, padding: '0 0.5rem' }}>
          {currentPage} / {totalPages}
        </span>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={currentPage >= totalPages || loading}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next Page"
        >
          Next →
        </button>
      </div>
    </nav>
  );
}

