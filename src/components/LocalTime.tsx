import { useEffect, useState } from "react";
import { localTime } from "../lib/localTime";

const UPDATE_MS = 15_000;

/** WX-31: always the current time, independent of the selected forecast day. */
export function LocalTime({ timeZone }: { timeZone: string }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const update = () => setNow(new Date());
    const timer = window.setInterval(update, UPDATE_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const local = localTime(now, timeZone);
  if (!local) return null;
  return (
    <dl className="current-local-time small">
      <dt>Local time</dt>
      <dd>
        <time dateTime={now.toISOString()}>{local.time}</time> ({local.timeZone}),{" "}
        {local.difference}
      </dd>
    </dl>
  );
}
