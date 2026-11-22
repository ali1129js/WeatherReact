import { useQuery } from "@tanstack/react-query";
import { fetchForecast } from "../api/openMeteo";
import type { Place } from "../api/schemas";

export function useForecast(place: Place | null) {
  return useQuery({
    // Coordinates are part of the key: "Your location" keeps one id but can move.
    queryKey: ["forecast", place?.id ?? null, place?.latitude ?? null, place?.longitude ?? null],
    queryFn: ({ signal }) => {
      if (!place) throw new Error("no place selected");
      return fetchForecast(place, signal);
    },
    enabled: place !== null,
    staleTime: 10 * 60_000,
  });
}
