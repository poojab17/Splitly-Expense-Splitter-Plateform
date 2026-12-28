function LoadingSkeleton({ rows = 2 }) {
  return (
    <div aria-busy="true" aria-label="Loading content" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="skeleton skeleton-row" />
      ))}
    </div>
  );
}

export default LoadingSkeleton;
