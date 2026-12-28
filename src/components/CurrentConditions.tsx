import { useEffect, useState } from "react";
import type { Forecast, Place } from "../api/schemas";
import { copyCurrentConditionsText, formatCurrentConditionsText } from "../lib/currentText";
import { daylightMinutes, formatDaylight } from "../lib/daylight";
import { copyForecastText, formatForecastText } from "../lib/forecastText";
import { hourLabel, placeLabel } from "../lib/format";
import { formatPrecip, formatWind } from "../lib/units";
import type { Units } from "../lib/units";
import { describeWeather } from "../lib/weatherCodes";
import { LocalTime } from "./LocalTime";
import { Temp } from "./Temp";
import { WeatherIcon } from "./WeatherIcon";

interface Props {
  place: Place;
  forecast: Forecast;
  units: Units;
  selectedDate?: string;
  isHome?: boolean;
  onToggleHome?: (place: Place) => void;
  /** WX-27: refetch the selected city's forecast. */
  onRefresh?: () => void;
  isRefreshing?: boolean;
  refreshFailed?: boolean;
}

export function CurrentConditions({
  place,
  forecast,
  units,
  selectedDate,
  isHome = false,
  onToggleHome,
  onRefresh,
  isRefreshing = false,
  refreshFailed = false,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [copiedCurrent, setCopiedCurrent] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!copiedCurrent) return;
    const timer = setTimeout(() => setCopiedCurrent(false), 2000);
    return () => clearTimeout(timer);
  }, [copiedCurrent]);

  async function handleCopy() {
    const ok = await copyForecastText(formatForecastText(place, forecast, units, selectedDate));
    if (ok) setCopied(true);
  }

  async function handleCopyCurrent() {
    const ok = await copyCurrentConditionsText(formatCurrentConditionsText(place, forecast, units));
    if (ok) setCopiedCurrent(true);
  }
  const { current } = forecast;
  const today = forecast.days[0];
  // WX-28: daylight length of today, hidden when a sun time is missing.
  const daylight = daylightMinutes(today?.sunrise, today?.sunset);
  const condition = describeWeather(current.weatherCode);

  return (
    <section aria-labelledby="current-title" className="card current">
      <div className="current-header">
        <h2 id="current-title" className="place">
          {placeLabel(place)}
        </h2>
        <div className="current-actions">
          <button type="button" className="button" onClick={() => void handleCopyCurrent()}>
            {copiedCurrent ? "Copied current" : "Copy"}
          </button>
          <button type="button" className="button" onClick={() => void handleCopy()}>
            {copied ? "Copied" : "Copy forecast"}
          </button>
          <button type="button" className="button" onClick={() => window.print()}>
            Print
          </button>
          <span className="sr-only" role="status" aria-live="polite">
            {copiedCurrent
              ? "Current conditions copied to clipboard"
              : copied
                ? "Forecast copied to clipboard"
                : ""}
          </span>
          {onToggleHome ? (
            <button
              type="button"
              className="button home-toggle"
              aria-pressed={isHome}
              onClick={() => onToggleHome(place)}
            >
              {isHome ? "Clear home" : "Set as home"}
            </button>
          ) : null}
        </div>
      </div>
      <LocalTime timeZone={forecast.timezone} />
      <div className="current-main">
        <WeatherIcon kind={condition.icon} night={!current.isDay} size={72} />
        <div>
          <p className="temp">
            <Temp c={current.temperatureC} units={units} />
          </p>
          <p className="condition">{condition.label}</p>
        </div>
      </div>
      <dl className="facts">
        <div>
          <dt>Feels like</dt>
          <dd>
            <Temp c={current.feelsLikeC} units={units} />
          </dd>
        </div>
        <div>
          <dt>Humidity</dt>
          <dd>{Math.round(current.humidity)}%</dd>
        </div>
        <div>
          <dt>Wind</dt>
          <dd>{formatWind(current.windKmh, units)}</dd>
        </div>
        {today && (today.precipitationChance !== null || today.precipitationMm !== null) ? (
          <div>
            <dt>Precipitation</dt>
            <dd>
              {[
                today.precipitationChance !== null
                  ? Math.round(today.precipitationChance) + "% chance"
                  : null,
                today.precipitationMm !== null ? formatPrecip(today.precipitationMm, units) : null,
              ]
                .filter((part): part is string => part !== null)
                .join(", ")}
            </dd>
          </div>
        ) : null}
        {today?.sunrise ? (
          <div>
            <dt>Sunrise</dt>
            <dd>{hourLabel(today.sunrise)}</dd>
          </div>
        ) : null}
        {today?.sunset ? (
          <div>
            <dt>Sunset</dt>
            <dd>{hourLabel(today.sunset)}</dd>
          </div>
        ) : null}
        {daylight !== null ? (
          <div>
            <dt>Daylight</dt>
            <dd>{formatDaylight(daylight)}</dd>
          </div>
        ) : null}
        {today ? (
          <div>
            <dt>Today</dt>
            <dd>
              <Temp c={today.maxC} units={units} prefix="High" /> /{" "}
              <Temp c={today.minC} units={units} prefix="Low" />
            </dd>
          </div>
        ) : null}
        <div>
          <dt>Updated</dt>
          <dd>{hourLabel(current.time)}</dd>
        </div>
      </dl>
      {onRefresh ? (
        <div className="current-refresh">
          <button type="button" className="button" onClick={onRefresh} disabled={isRefreshing}>
            {isRefreshing ? "Refreshing..." : "Refresh"}
          </button>
          <p className="small" aria-live="polite">
            {refreshFailed && !isRefreshing
              ? "The refresh failed. Showing the last loaded forecast."
              : ""}
          </p>
        </div>
      ) : null}
    </section>
  );
}
