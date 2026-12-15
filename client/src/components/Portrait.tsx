// Slots 0-13 correspond to bosses 2-15. The final tile is the syndicate crest.
export function Portrait({ order }: { order: number }) {
  if (order === 1) return <img alt="" src="/sentinel.webp" />;
  const index = order - 2;
  return (
    <svg
      className="tile"
      viewBox={[(index % 3) * 512 + 5, Math.floor(index / 3) * 204.8 + 5, 502, 194].join(' ')}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <image href="/sectors.webp" width="1536" height="1024" />
    </svg>
  );
}
