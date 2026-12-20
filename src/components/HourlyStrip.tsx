import type { Forecast } from "../api/schemas";
import { dayLabel, hourLabel, hoursForDay } from "../lib/format";
import type { Units } from "../lib/units";
import { describeWeather } from "../lib/weatherCodes";
import { Temp } from "./Temp";
import { WeatherIcon } from "./WeatherIcon";

interface Props {
  forecast: Forecast;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  units: Units;
}

export function HourlyStrip({ forecast, selectedDate, onSelectDate, units }: Props) {
  if (forecast.hourly.length === 0) return null;

  const today = forecast.days[0]?.date ?? "";
  const isToday = selectedDate === today;
  const hours = hoursForDay(forecast, selectedDate);
  if (hours.length === 0) return null;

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
        {!isToday && today ? (
          <button type="button" className="chip hourly-today" onClick={() => onSelectDate(today)}>
            Back to Today
          </button>
        ) : null}
      </div>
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
