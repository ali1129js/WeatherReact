import { z } from "zod";

/** A place returned by the Open-Meteo geocoding API, reduced to what the app uses. */
export const placeSchema = z.object({
  id: z.number().int(),
  name: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  country: z.string().nullable(),
  admin1: z.string().nullable(),
});
export type Place = z.infer<typeof placeSchema>;

const rawPlaceSchema = z.object({
  id: z.number().int(),
  name: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  country: z.string().optional(),
  admin1: z.string().optional(),
});

/** The API omits `results` entirely when nothing matches. */
export const geocodingResponseSchema = z
  .object({ results: z.array(rawPlaceSchema).optional() })
  .transform(({ results }): Place[] =>
    (results ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      latitude: r.latitude,
      longitude: r.longitude,
      country: r.country ?? null,
      admin1: r.admin1 ?? null,
    })),
  );

export interface CurrentWeather {
  time: string;
  temperatureC: number;
  feelsLikeC: number;
  humidity: number;
  windKmh: number;
  weatherCode: number;
  isDay: boolean;
}

export interface DayForecast {
  date: string;
  weatherCode: number;
  maxC: number;
  minC: number;
  /** Percent, or null when the model has no value for that day. */
  precipitationChance: number | null;
  /** Total precipitation in millimetres, or null when the payload has none. */
  precipitationMm: number | null;
  /** Local ISO datetime such as "2026-10-29T06:58", or null when missing (older cached payloads). */
  sunrise: string | null;
  sunset: string | null;
  /** Maximum wind gust in km/h; missing or null in older cached forecasts. */
  windGustMaxKmh?: number | null;
  uvIndexMax?: number | null;
}

export interface HourlyForecast {
  /** Local ISO datetime such as "2026-10-29T12:00". */
  time: string;
  temperatureC: number;
  weatherCode: number;
  /** Percent, or null when missing from the payload. */
  precipitationChance: number | null;
}

export interface Forecast {
  timezone: string;
  current: CurrentWeather;
  /** Today first, then the following days. */
  days: DayForecast[];
  /** Empty when an older cached payload has no hourly block. */
  hourly: HourlyForecast[];
}

const hourlyBlockSchema = z
  .object({
    time: z.array(z.string()),
    temperature_2m: z.array(z.number()),
    weather_code: z.array(z.number().int()),
    precipitation_probability: z.array(z.number().nullable()).optional(),
  })
  .refine(
    (h) =>
      h.temperature_2m.length === h.time.length &&
      h.weather_code.length === h.time.length &&
      (h.precipitation_probability === undefined ||
        h.precipitation_probability.length === h.time.length),
    { message: "hourly arrays differ in length" },
  );

/** WX-34: missing or unreadable gust and UV values must not hide the rest of the forecast. */
const optionalDailyNumbers = z.unknown().optional();

function optionalNumber(values: unknown, index: number): number | null {
  if (!Array.isArray(values)) return null;
  const value: unknown = values[index];
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

export const forecastResponseSchema = z
  .object({
    timezone: z.string(),
    current: z.object({
      time: z.string(),
      temperature_2m: z.number(),
      relative_humidity_2m: z.number(),
      apparent_temperature: z.number(),
      weather_code: z.number().int(),
      wind_speed_10m: z.number(),
      is_day: z.union([z.literal(0), z.literal(1)]),
    }),
    daily: z.object({
      time: z.array(z.string()).min(1),
      weather_code: z.array(z.number().int()),
      temperature_2m_max: z.array(z.number()),
      temperature_2m_min: z.array(z.number()),
      precipitation_probability_max: z.array(z.number().nullable()),
      precipitation_sum: z.array(z.number().nullable()).optional(),
      sunrise: z.array(z.string().nullable()).optional(),
      sunset: z.array(z.string().nullable()).optional(),
      wind_gusts_10m_max: optionalDailyNumbers,
      uv_index_max: optionalDailyNumbers,
    }),
    hourly: hourlyBlockSchema.optional(),
  })
  .refine(
    ({ daily }) =>
      [
        daily.weather_code,
        daily.temperature_2m_max,
        daily.temperature_2m_min,
        daily.precipitation_probability_max,
        ...[daily.precipitation_sum, daily.sunrise, daily.sunset].filter((a) => a !== undefined),
      ].every((a) => a.length === daily.time.length),
    { message: "daily arrays differ in length", path: ["daily"] },
  )
  .transform(({ timezone, current, daily, hourly }): Forecast => {
    const days: DayForecast[] = daily.time.map((date, i) => ({
      date,
      weatherCode: daily.weather_code[i] ?? 0,
      maxC: daily.temperature_2m_max[i] ?? 0,
      minC: daily.temperature_2m_min[i] ?? 0,
      precipitationChance: daily.precipitation_probability_max[i] ?? null,
      precipitationMm: daily.precipitation_sum?.[i] ?? null,
      sunrise: daily.sunrise?.[i] ?? null,
      sunset: daily.sunset?.[i] ?? null,
      ...(daily.wind_gusts_10m_max !== undefined
        ? { windGustMaxKmh: optionalNumber(daily.wind_gusts_10m_max, i) }
        : {}),
      ...(daily.uv_index_max !== undefined
        ? { uvIndexMax: optionalNumber(daily.uv_index_max, i) }
        : {}),
    }));
    const hourlyList: HourlyForecast[] = hourly
      ? hourly.time.map((time, i) => ({
          time,
          temperatureC: hourly.temperature_2m[i] ?? 0,
          weatherCode: hourly.weather_code[i] ?? 0,
          precipitationChance: hourly.precipitation_probability?.[i] ?? null,
        }))
      : [];
    return {
      timezone,
      current: {
        time: current.time,
        temperatureC: current.temperature_2m,
        feelsLikeC: current.apparent_temperature,
        humidity: current.relative_humidity_2m,
        windKmh: current.wind_speed_10m,
        weatherCode: current.weather_code,
        isDay: current.is_day === 1,
      },
      days,
      hourly: hourlyList,
    };
  });
