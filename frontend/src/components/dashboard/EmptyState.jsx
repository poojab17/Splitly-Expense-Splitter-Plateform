import MiniBlob from './MiniBlob.jsx';

function EmptyState({ blob = 'yellow', title, description, action = null }) {
  return (
    <div className="empty-state">
      <MiniBlob variant={blob} size={58} />
      <h3 className="empty-state__title">{title}</h3>
      <p className="empty-state__text">{description}</p>
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}

export default EmptyState;
