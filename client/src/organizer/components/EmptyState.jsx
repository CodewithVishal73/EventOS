import UIEmptyState from '../../ui/EmptyState';

export default function EmptyState({
  icon = null,
  title = 'No items found',
  description = 'There are no items to display right now.',
  action = null,
  style = {},
}) {
  return (
    <div style={style}>
      <UIEmptyState
        title={title}
        description={description}
        action={action}
      />
    </div>
  );
}
