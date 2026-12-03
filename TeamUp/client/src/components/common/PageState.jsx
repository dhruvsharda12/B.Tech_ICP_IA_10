export function PageState({ query, empty, children }) {
  if (query.isPending) return <p role="status" className="muted">Loading…</p>;
  if (query.isError) return <div role="alert" className="feedback">
    <p>{query.error.message}</p>
    <button type="button" className="secondary" onClick={() => query.refetch()}>Retry</button>
  </div>;
  if (empty) return <p className="muted">{empty}</p>;
  return children;
}

export function MoreButton({ query, children }) {
  if (!query.hasNextPage) return null;
  return <button type="button" className="secondary" disabled={query.isFetchingNextPage}
    onClick={() => query.fetchNextPage()}>
    {query.isFetchingNextPage ? 'Loading…' : children}
  </button>;
}
