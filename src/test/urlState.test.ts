import { describe, expect, it } from "vitest";
import { parseUrlState, serializeUrlState } from "../lib/urlState";

describe("urlState", () => {
  it("parses valid city and unit params", () => {
    expect(parseUrlState("?city=Berlin&unit=imperial")).toEqual({
      city: "Berlin",
      unit: "imperial",
      id: null,
      lat: null,
      lon: null,
    });
    expect(parseUrlState("?city=%20Tokyo%20&unit=c")).toEqual({
      city: "Tokyo",
      unit: "metric",
      id: null,
      lat: null,
      lon: null,
    });
    expect(parseUrlState("?unit=f")).toEqual({
      city: null,
      unit: "imperial",
      id: null,
      lat: null,
      lon: null,
    });
  });

  it("ignores blank city and unknown unit values", () => {
    expect(parseUrlState("?city=%20%20&unit=kelvin")).toEqual({
      city: null,
      unit: null,
      id: null,
      lat: null,
      lon: null,
    });
    expect(parseUrlState("")).toEqual({ city: null, unit: null, id: null, lat: null, lon: null });
  });

  it("serializes city and unit while preserving unrelated query params", () => {
    expect(serializeUrlState({ city: "Berlin", unit: "metric" }, "?ref=portfolio")).toBe(
      "?ref=portfolio&city=Berlin&unit=metric",
    );
    expect(serializeUrlState({ city: null, unit: "imperial" }, "?city=Paris&unit=metric")).toBe(
      "?unit=imperial",
    );
  });
});
