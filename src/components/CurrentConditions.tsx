import type { Forecast, Place } from "../api/schemas";
import { hourLabel, placeLabel } from "../lib/format";
import { formatPrecip, formatWind } from "../lib/units";
import type { Units } from "../lib/units";
import { describeWeather } from "../lib/weatherCodes";
import { Temp } from "./Temp";
import { WeatherIcon } from "./WeatherIcon";

interface Props {
  place: Place;
  forecast: Forecast;
  units: Units;
  isHome?: boolean;
  onToggleHome?: (place: Place) => void;
}

export function CurrentConditions({ place, forecast, units, isHome = false, onToggleHome }: Props) {
  const { current } = forecast;
  const today = forecast.days[0];
  const condition = describeWeather(current.weatherCode);

  return (
    <section aria-labelledby="current-title" className="card current">
      <div className="current-header">
        <h2 id="current-title" className="place">
          {placeLabel(place)}
        </h2>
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
        {today ? (
          <div>
            <dt>Today</dt>
            <dd>
              <Temp c={today.maxC} units={units} prefix="High" /> /{" "}
              <Temp c={today.minC} units={units} prefix="Low" />
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}
