import { ArrowUpRight, Newspaper } from 'lucide-react';
import type { AdverseMedia } from '../types';

const SEVERITY = {
  high: { label: 'Serious', cls: 'bg-danger-tint text-danger-text' },
  low: { label: 'Minor', cls: 'bg-warn-tint text-warn-text' },
  none: { label: 'Neutral', cls: 'bg-surface-2 text-fg-2' },
} as const;

export function AdverseMediaCard({ media }: { media: AdverseMedia }) {
  const items = media.items.slice(0, 5);
  return (
    <section className="rounded-panel border border-line bg-page overflow-hidden">
      <header className="px-5 py-3.5 flex items-center justify-between gap-3 border-b border-line">
        <div className="flex items-center gap-2.5">
          <Newspaper className="w-4 h-4 text-fg-2" />
          <h3 className="text-[15px] font-semibold text-fg">In the news</h3>
          <span className="text-xs text-fg-3">
            {media.high} serious · {media.low} minor
          </span>
        </div>
        <span className="text-xs text-fg-3 font-mono-tabular">
          Firecrawl search · {(media.elapsed_ms / 1000).toFixed(1)}s
        </span>
      </header>
      {items.length === 0 ? (
        <p className="px-5 py-4 text-sm text-fg-2">No press coverage found for "{media.query}".</p>
      ) : (
        <ul>
          {items.map((item) => {
            const sev = SEVERITY[item.severity];
            return (
              <li key={item.url} className="border-b border-line last:border-b-0">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group px-5 py-3 flex items-start gap-3 hover:bg-surface transition-colors"
                >
                  <span className={`mt-0.5 shrink-0 px-2 py-0.5 rounded-control text-[11px] font-medium ${sev.cls}`}>
                    {sev.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-fg leading-snug group-hover:underline">
                      {item.title}
                    </div>
                    <div className="text-xs text-fg-3 mt-0.5 truncate">
                      {item.domain}
                      {item.date ? ` · ${item.date}` : ''}
                      {item.terms.length ? ` · ${item.terms.join(', ')}` : ''}
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-fg-3 shrink-0 mt-1" />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
