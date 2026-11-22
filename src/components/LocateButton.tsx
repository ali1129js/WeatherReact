import { useState } from "react";
import type { Place } from "../api/schemas";
import { LocateError, locate, locateMessage } from "../lib/geolocation";

interface Props {
  onLocate: (place: Place) => void;
  /** Injected in tests; defaults to the browser's geolocation. */
  geolocation?: Geolocation | undefined;
}

export function LocateButton({ onLocate, geolocation }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function run() {
    setBusy(true);
    setMessage("");
    try {
      onLocate(await (geolocation === undefined ? locate() : locate(geolocation)));
    } catch (err) {
      setMessage(err instanceof LocateError ? err.message : locateMessage("unavailable"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="locate">
      <button
        type="button"
        className="button button-quiet"
        onClick={() => void run()}
        disabled={busy}
        aria-busy={busy}
      >
        {busy ? "Finding your location…" : "Use my location"}
      </button>
      <p role="status" className="search-status locate-status">
        {message}
      </p>
    </div>
  );
}
