import { useEffect, useRef } from "react";
import type { Place } from "../api/schemas";
import { placeLabel } from "../lib/format";

interface Props {
  places: readonly Place[];
  selectedId: number | null;
  homeId?: number | null;
  onSelect: (p: Place) => void;
  /** WX-22: empties the saved recent list. The home city is stored separately and stays. */
  onClear?: () => void;
  /** WX-23: removes only this city from the saved recent list. */
  onRemove?: (p: Place) => void;
}

export function RecentCities({
  places,
  selectedId,
  homeId = null,
  onSelect,
  onClear,
  onRemove,
}: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const pendingFocus = useRef<{ next: HTMLButtonElement | null; remaining: number } | null>(null);

  // Runs after the removed chip is gone, so the next chip (or the heading) is in place.
  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    if (pending.next && pending.next.isConnected) pending.next.focus();
    else if (pending.remaining > 0) headingRef.current?.focus();
    else document.querySelector<HTMLElement>('[role="combobox"]')?.focus();
  });

  function handleRemove(p: Place, index: number) {
    if (!onRemove) return;
    // Work out where focus goes before the chip is removed from the DOM.
    const chips = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>("button.chip") ?? [],
    );
    const next = chips[index + 1] ?? null;
    const remaining = places.length - 1;
    onRemove(p);
    pendingFocus.current = { next, remaining };
  }

  if (places.length === 0) return null;
  return (
    <section aria-labelledby="recent-title" className="recent">
      <div className="recent-head">
        <h2 id="recent-title" className="section-title" ref={headingRef} tabIndex={-1}>
          Recent cities
        </h2>
        {onClear ? (
          <button type="button" className="button recent-clear-btn" onClick={onClear}>
            Clear recent
          </button>
        ) : null}
      </div>
      <ul className="chips" ref={listRef}>
        {places.map((p, index) => (
          <li key={p.id} className={onRemove ? "chip-item" : undefined}>
            <button
              type="button"
              className="chip"
              aria-pressed={p.id === selectedId}
              aria-label={placeLabel(p)}
              onClick={() => onSelect(p)}
            >
              {p.name}
              {p.country ? <span className="chip-country">{p.country}</span> : null}
              {homeId === p.id ? <span className="chip-home">Home</span> : null}
            </button>
            {onRemove ? (
              <button
                type="button"
                className="chip-remove"
                aria-label={`Remove ${p.name} from recent cities`}
                onClick={() => handleRemove(p, index)}
              >
                <span aria-hidden="true">×</span>
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
