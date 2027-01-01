import { useId } from "react";
import type { DayForecast } from "../api/schemas";
import data from "../data/day-notices.json";
import { dayNotices, formatGust, formatUv } from "../lib/dayNotices";
import { dayLabel } from "../lib/format";
import type { Units } from "../lib/units";

export function DayNotices({ day, units }: { day: DayForecast; units: Units }) {
  const id = useId();
  const { weekday, date } = dayLabel(day.date);
  const notices = dayNotices(day, units);
  return (
    <section className="card day-notices" aria-labelledby={id}>
      <h2 id={id} className="day-notices-title">
        {data.heading.replace("{day}", weekday + " " + date)}
      </h2>
      <dl className="day-notices-values">
        <div>
          <dt>{data.gustLabel}</dt>
          <dd>{formatGust(day, units)}</dd>
        </div>
        <div>
          <dt>{data.uvLabel}</dt>
          <dd>{formatUv(day)}</dd>
        </div>
      </dl>
      <h3>{data.noticesHeading}</h3>
      {notices.length > 0 ? (
        <ul>
          {notices.map((notice) => (
            <li key={notice.id} className={"day-notice day-notice-" + notice.id}>
              <strong>{notice.label}:</strong> {notice.message}
            </li>
          ))}
        </ul>
      ) : (
        <p>
          {day.windGustMaxKmh == null || day.uvIndexMax == null ? data.noneAvailable : data.none}
        </p>
      )}
      <p className="small">{data.disclaimer}</p>
    </section>
  );
}
