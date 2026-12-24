import type { DayForecast } from "../api/schemas";
import { summarizeWeek } from "../lib/weekSummary";
import { tempUnitLabel, type Units } from "../lib/units";

interface Props {
  days: readonly DayForecast[];
  units: Units;
}

export function WeekSummary({ days, units }: Props) {
  const summary = summarizeWeek(days, units);
  if (!summary) return null;
  const unit = tempUnitLabel(units);
  return (
    <section
      aria-labelledby="week-summary-title"
      className="card week-summary"
      data-testid="week-summary"
    >
      <h2 id="week-summary-title" className="section-title">
        {summary.days}-day summary
      </h2>
      <dl className="week-summary-grid">
        <div>
          <dt>Lowest</dt>
          <dd data-testid="week-min">
            {summary.min}
            {unit}
          </dd>
        </div>
        <div>
          <dt>Highest</dt>
          <dd data-testid="week-max">
            {summary.max}
            {unit}
          </dd>
        </div>
        <div>
          <dt>Average</dt>
          <dd data-testid="week-average">
            {summary.average}
            {unit}
          </dd>
        </div>
        <div>
          <dt>Rainy days</dt>
          <dd data-testid="week-rainy">
            {summary.rainyDays} of {summary.days}
          </dd>
        </div>
      </dl>
    </section>
  );
}
