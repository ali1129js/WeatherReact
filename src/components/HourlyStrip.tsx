import { useEffect, useRef, useState } from "react";
import type { Forecast } from "../api/schemas";
import { dayLabel, hourLabel, hoursForDay } from "../lib/format";
import type { Units } from "../lib/units";
import { describeWeather } from "../lib/weatherCodes";
import { summarizeHours } from "../lib/hourlySummary";
import { hourlyToMarkdown } from "../lib/hourlyMarkdown";
import { copyForecastMarkdown } from "../lib/forecastMarkdown";
import { tempUnitLabel } from "../lib/units";
import { Temp } from "./Temp";
import { WeatherIcon } from "./WeatherIcon";

interface Props {
  forecast: Forecast;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  units: Units;
  /** WX-25: city named in the copied hourly Markdown heading. */
  cityName?: string;
}

export function HourlyStrip({ forecast, selectedDate, onSelectDate, units, cityName }: Props) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) clearTimeout(copyTimer.current);
    };
  }, []);

  if (forecast.hourly.length === 0) return null;

  const today = forecast.days[0]?.date ?? "";
  const isToday = selectedDate === today;
  const hours = hoursForDay(forecast, selectedDate);
  const summary = summarizeHours(hours, units);
  const unit = tempUnitLabel(units);
  if (hours.length === 0) return null;

  // WX-25: copy the hours shown for the selected day as a Markdown table.
  async function handleCopyHourly() {
    const md = hourlyToMarkdown(hours, { cityName, date: selectedDate, isToday, units });
    const ok = await copyForecastMarkdown(md);
    setCopyState(ok ? "copied" : "failed");
    if (copyTimer.current !== null) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopyState("idle"), 2000);
  }

  const heading = isToday
    ? "Hourly — Today"
    : (() => {
        const { weekday, date } = dayLabel(selectedDate);
        return `Hourly — ${weekday} ${date}`;
      })();

  return (
    <section aria-labelledby="hourly-title" className="hourly">
      <div className="hourly-header">
        <h2 id="hourly-title" className="section-title">
          {heading}
        </h2>
        <div className="hourly-actions" style={{ display: "flex", gap: "0.5rem" }}>
          <button
            type="button"
            className="copy-btn"
            onClick={() => void handleCopyHourly()}
            disabled={hours.length === 0}
          >
            {copyState === "copied" ? "Copied" : "Copy hourly as Markdown"}
          </button>
          {!isToday && today ? (
            <button type="button" className="chip hourly-today" onClick={() => onSelectDate(today)}>
              Back to Today
            </button>
          ) : null}
          <span className="sr-only" role="status" aria-live="polite">
            {copyState === "copied"
              ? "Hourly Markdown copied to clipboard"
              : copyState === "failed"
                ? "Could not copy the hourly Markdown"
                : ""}
          </span>
        </div>
      </div>
      {summary ? (
        <dl
          className="week-summary-grid hourly-summary"
          data-testid="hourly-summary"
          aria-label="Hourly summary"
        >
          <div>
            <dt>Warmest hour</dt>
            <dd data-testid="hourly-warmest">
              {summary.warmest.temp}
              {unit} at {summary.warmest.time}
            </dd>
          </div>
          <div>
            <dt>Coldest hour</dt>
            <dd data-testid="hourly-coldest">
              {summary.coldest.temp}
              {unit} at {summary.coldest.time}
            </dd>
          </div>
          <div>
            <dt>Highest rain chance</dt>
            <dd data-testid="hourly-rainiest">
              {summary.rainiest
                ? summary.rainiest.chance + "% at " + summary.rainiest.time
                : "No rain data"}
            </dd>
          </div>
        </dl>
      ) : null}
      <ol className="hourly-strip" aria-label={heading}>
        {hours.map((h) => {
          const condition = describeWeather(h.weatherCode);
          return (
            <li key={h.time} className="card hour-tile">
              <p className="hour-time">{hourLabel(h.time)}</p>
              <span className="hour-icon" role="img" aria-label={condition.label}>
                <WeatherIcon kind={condition.icon} size={28} />
              </span>
              <p className="hour-temp">
                <Temp c={h.temperatureC} units={units} />
              </p>
              {h.precipitationChance !== null ? (
                <p className="hour-rain">{Math.round(h.precipitationChance)}% rain</p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
