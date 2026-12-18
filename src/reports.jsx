import { useEffect, useState } from 'react';

const bucketDuration = 5 * 60 * 1000;
const reportDuration = 24 * 60 * 60 * 1000;
const eventQuery = new URLSearchParams({ query: 'Hourly task ran.' });
const tickTime = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric', minute: '2-digit',
});
const bucketTime = new Intl.DateTimeFormat(undefined, {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});

function countEvents(events, end) {
  const start = end - reportDuration;
  const firstBucket = Math.floor(start / bucketDuration) * bucketDuration;
  const lastBucket = Math.floor(end / bucketDuration) * bucketDuration;
  const buckets = Array.from(
    { length: (lastBucket - firstBucket) / bucketDuration + 1 },
    (_, index) => ({ time: firstBucket + index * bucketDuration, count: 0 }),
  );

  for (const event of events) {
    const time = Date.parse(event?.timestamp);
    if (time >= start && time <= end) {
      buckets[Math.floor((time - firstBucket) / bucketDuration)].count += 1;
    }
  }
  return buckets;
}

function EventChart({ buckets }) {
  const left = 65;
  const right = 838;
  const top = 20;
  const bottom = 224;
  const last = buckets.length - 1;
  const highestCount = Math.max(...buckets.map(bucket => bucket.count));
  const step = Math.max(1, Math.ceil(highestCount / 4));
  const tickCount = Math.max(1, Math.ceil(highestCount / step));
  const x = index => left + (index / last) * (right - left);
  const y = count => bottom - (count / (step * tickCount)) * (bottom - top);

  return (
    <div className="report-chart" tabIndex={0} role="region" aria-label="Hourly task event chart">
      <svg viewBox="0 0 890 290" role="img" aria-labelledby="report-chart-title">
        <title id="report-chart-title">Hourly task events per five-minute interval over the past 24 hours</title>
        {Array.from({ length: tickCount + 1 }, (_, index) => {
          const count = index * step;
          return (
            <g key={count}>
              <line x1={left} y1={y(count)} x2={right} y2={y(count)} className={count ? 'chart-grid' : 'chart-axis'} />
              <text x={left - 10} y={y(count)} textAnchor="end" dominantBaseline="middle">{count}</text>
            </g>
          );
        })}
        <line x1={left} y1={top} x2={left} y2={bottom} className="chart-axis" />
        {[0, 1, 2, 3, 4].map(tick => {
          const index = Math.round(last * tick / 4);
          return <text key={tick} x={x(index)} y={bottom + 24} textAnchor="middle">{tickTime.format(buckets[index].time)}</text>;
        })}
        <text x={(left + right) / 2} y="277" textAnchor="middle">Local time</text>
        <text x="15" y={(top + bottom) / 2} transform={`rotate(-90 15 ${(top + bottom) / 2})`} textAnchor="middle">Count</text>
        {buckets.map(({ time, count }, index) => (
          <circle key={time} cx={x(index)} cy={y(count)} r={count ? 3.5 : 1.2}>
            <title>{`${bucketTime.format(time)} · ${count}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

export function Reports({ apiFetch, onSessionExpired }) {
  const [buckets, setBuckets] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadEvents() {
      try {
        const response = await apiFetch(`/event-search?${eventQuery}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          onSessionExpired();
          return;
        }
        if (!response.ok) throw new Error('Event search failed');
        const events = await response.json();
        if (!Array.isArray(events)) throw new Error('Invalid event search response');
        if (!controller.signal.aborted) setBuckets(countEvents(events, Date.now()));
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }

    loadEvents();
    return () => controller.abort();
  }, [apiFetch, onSessionExpired]);

  return (
    <section className="board query-board" aria-labelledby="reports-title">
      <h1 id="reports-title">Reports</h1>
      <h2 className="report-heading">Hourly task events</h2>
      <p className="report-period">Past 24 hours in five-minute intervals</p>
      {error && <p className="login-error" role="alert">Unable to load hourly task events.</p>}
      {!error && !buckets && <p role="status">Loading hourly task events…</p>}
      {buckets && <EventChart buckets={buckets} />}
    </section>
  );
}
