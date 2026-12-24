import type { Place } from "../api/schemas";
import { placeLabel } from "../lib/format";

interface Props {
  places: readonly Place[];
  selectedId: number | null;
  homeId?: number | null;
  onSelect: (p: Place) => void;
  /** WX-22: empties the saved recent list. The home city is stored separately and stays. */
  onClear?: () => void;
}

export function RecentCities({ places, selectedId, homeId = null, onSelect, onClear }: Props) {
  if (places.length === 0) return null;
  return (
    <section aria-labelledby="recent-title" className="recent">
      <div className="recent-head">
        <h2 id="recent-title" className="section-title">
          Recent cities
        </h2>
        {onClear ? (
          <button type="button" className="button recent-clear-btn" onClick={onClear}>
            Clear recent
          </button>
        ) : null}
      </div>
      <ul className="chips">
        {places.map((p) => (
          <li key={p.id}>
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
          </li>
        ))}
      </ul>
    </section>
  );
}
