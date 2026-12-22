import { z } from "zod";
import { placeSchema } from "../api/schemas";
import type { Place } from "../api/schemas";
import { DEFAULT_UNITS, MAX_RECENT, homeSchema, recentsSchema, unitsSchema } from "./storage";
import type { Units } from "./units";

export const PREFS_BACKUP_VERSION = 1 as const;

export const prefsBackupV1Schema = z.object({
  version: z.literal(PREFS_BACKUP_VERSION),
  home: homeSchema,
  recents: recentsSchema,
  unit: unitsSchema,
});

export type PrefsBackup = z.infer<typeof prefsBackupV1Schema>;

export type PrefsBackupParseResult =
  { ok: true; data: PrefsBackup; migrated: boolean } | { ok: false; error: string };

const legacyPlaceListSchema = z.array(placeSchema);

export function createPrefsBackup(input: {
  home: Place | null;
  recents: readonly Place[];
  unit: Units;
}): PrefsBackup {
  return {
    version: PREFS_BACKUP_VERSION,
    home: input.home,
    recents: input.recents.slice(0, MAX_RECENT),
    unit: input.unit,
  };
}

export function serializePrefsBackup(input: {
  home: Place | null;
  recents: readonly Place[];
  unit: Units;
}): string {
  return JSON.stringify(createPrefsBackup(input), null, 2);
}

/**
 * Parses and validates a preferences backup JSON string.
 * Supports v1 directly and migrates legacy v0 / unversioned objects without wiping valid fields.
 */
export function parsePrefsBackup(raw: string): PrefsBackupParseResult {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }

  if (typeof parsedJson !== "object" || parsedJson === null || Array.isArray(parsedJson)) {
    return { ok: false, error: "Backup must be a JSON object." };
  }

  const obj = parsedJson as Record<string, unknown>;

  if (obj.version === PREFS_BACKUP_VERSION) {
    const res = prefsBackupV1Schema.safeParse(obj);
    if (!res.success) {
      return { ok: false, error: "Backup fields are invalid." };
    }
    return { ok: true, data: res.data, migrated: false };
  }

  // Migrate legacy v0 or unversioned backups (never wipe valid fields)
  if (obj.version === undefined || obj.version === 0) {
    const hasKnownKey = "home" in obj || "recents" in obj || "unit" in obj || "units" in obj;
    if (!hasKnownKey) {
      return { ok: false, error: "Unrecognized backup format." };
    }

    const homeVal = obj.home === undefined ? null : obj.home;
    const homeParsed = homeSchema.safeParse(homeVal);
    if (!homeParsed.success) {
      return { ok: false, error: "Invalid home city in legacy backup." };
    }

    const recentsVal = obj.recents === undefined ? [] : obj.recents;
    const recentsParsed = legacyPlaceListSchema.safeParse(recentsVal);
    if (!recentsParsed.success) {
      return { ok: false, error: "Invalid recent cities in legacy backup." };
    }

    const rawUnit = obj.unit ?? obj.units ?? DEFAULT_UNITS;
    const unitParsed = unitsSchema.safeParse(rawUnit);
    if (!unitParsed.success) {
      return { ok: false, error: "Invalid unit in legacy backup." };
    }

    return {
      ok: true,
      data: {
        version: PREFS_BACKUP_VERSION,
        home: homeParsed.data,
        recents: recentsParsed.data.slice(0, MAX_RECENT),
        unit: unitParsed.data,
      },
      migrated: true,
    };
  }

  return { ok: false, error: `Unsupported backup version: ${String(obj.version)}.` };
}

export function downloadPrefsBackup(input: {
  home: Place | null;
  recents: readonly Place[];
  unit: Units;
}): void {
  const json = serializePrefsBackup(input);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "weather-prefs-backup.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
