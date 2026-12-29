/**
 * Languages Sahife has and BookOrbit does not. They live apart from `locale.ts`, which upstream edits
 * whenever it adds a language, so the daily merge stays clean. Their catalogs, and Sahife's own
 * Turkish one, are in `client/src/locales/sahife`.
 */
export const SAHIFE_LOCALES = ["az", "kk", "tk", "uz"] as const;
export type SahifeLocale = (typeof SAHIFE_LOCALES)[number];

export const SAHIFE_LOCALE_LABELS: Record<SahifeLocale, string> = {
  az: "Azərbaycanca",
  kk: "Қазақша",
  tk: "Türkmençe",
  uz: "Oʻzbekcha",
};

export const SAHIFE_LOCALE_DIRECTIONS: Record<SahifeLocale, "ltr" | "rtl"> = {
  az: "ltr",
  kk: "ltr",
  tk: "ltr",
  uz: "ltr",
};
