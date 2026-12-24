import { useEffect, useRef, useState } from "react";
import type { Forecast } from "../api/schemas";
import { downloadForecastCsv } from "../lib/forecastCsv";
import {
  copyForecastMarkdown,
  downloadForecastMarkdown,
  forecastToMarkdown,
} from "../lib/forecastMarkdown";
import { dayLabel } from "../lib/format";
import type { Units } from "../lib/units";
import { describeWeather } from "../lib/weatherCodes";
import { Temp } from "./Temp";
import { WeatherIcon } from "./WeatherIcon";

export const FORECAST_LENGTH = 5;

interface Props {
  forecast: Forecast;
  units: Units;
  cityName?: string;
  selectedDate?: string;
  onSelectDate?: (date: string) => void;
}

export function ForecastList({ forecast, units, cityName, selectedDate, onSelectDate }: Props) {
  const days = forecast.days.slice(1, 1 + FORECAST_LENGTH);
  const selectable = forecast.hourly.length > 0 && Boolean(onSelectDate);
  const [mdCopyState, setMdCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const mdCopyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (mdCopyTimer.current !== null) clearTimeout(mdCopyTimer.current);
    };
  }, []);

  // WX-24: copy exactly the Markdown that Download .md saves for the days shown.
  async function handleCopyMarkdown() {
    const ok = await copyForecastMarkdown(forecastToMarkdown(days, units, cityName));
    setMdCopyState(ok ? "copied" : "failed");
    if (mdCopyTimer.current !== null) clearTimeout(mdCopyTimer.current);
    mdCopyTimer.current = setTimeout(() => setMdCopyState("idle"), 2000);
  }
  return (
    <section aria-labelledby="forecast-title" className="forecast">
      <h2 id="forecast-title" className="section-title">
        Next {days.length} days
      </h2>
      <ol className="days">
        {days.map((d) => {
          const { weekday, date } = dayLabel(d.date);
          const condition = describeWeather(d.weatherCode);
          const selected = selectable && selectedDate === d.date;
          const content = (
            <>
              <p className="day-name">
                <span>{weekday}</span> <span className="day-date">{date}</span>
              </p>
              <WeatherIcon kind={condition.icon} size={40} />
              <p className="day-condition">{condition.label}</p>
              <p className="day-temps">
                <Temp c={d.maxC} units={units} prefix="High" />
                <Temp c={d.minC} units={units} prefix="Low" className="day-low" />
              </p>
              {d.precipitationChance !== null ? (
                <p className="day-rain">{Math.round(d.precipitationChance)}% rain</p>
              ) : null}
            </>
          );
          return (
            <li key={d.date} className={selectable ? "day-item" : "card day"}>
              {selectable ? (
                <button
                  type="button"
                  className="card day day-button"
                  aria-pressed={selected}
                  onClick={() => onSelectDate?.(d.date)}
                >
                  {content}
                </button>
              ) : (
                content
              )}
            </li>
          );
        })}
      </ol>
      <div
        className="forecast-actions"
        style={{ marginTop: "0.75rem", display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}
      >
        <button
          type="button"
          className="copy-btn"
          onClick={() => void handleCopyMarkdown()}
          disabled={days.length === 0}
        >
          {mdCopyState === "copied" ? "Copied" : "Copy as Markdown"}
        </button>
        <span className="sr-only" role="status" aria-live="polite">
          {mdCopyState === "copied"
            ? "Forecast Markdown copied to clipboard"
            : mdCopyState === "failed"
              ? "Could not copy the forecast Markdown"
              : ""}
        </span>
        <button
          type="button"
          className="copy-btn"
          onClick={() => downloadForecastMarkdown(days, units, cityName)}
          disabled={days.length === 0}
        >
          Download .md
        </button>
        <button
          type="button"
          className="copy-btn"
          onClick={() => downloadForecastCsv(days, units)}
          disabled={days.length === 0}
        >
          Export CSV
        </button>
      </div>
    </section>
  );
}
