import { clearCache, layout, prepare, setLocale } from "@chenglou/pretext";
import type { EstimateSettings } from "./estimate-core.js";

let locale: string | undefined;
let epoch = -1;
export function pretextBatch(
  texts: string[],
  width: number,
  settings: EstimateSettings,
  nextLocale?: string,
  fontEpoch = 0,
): number[] {
  if (locale !== nextLocale) {
    locale = nextLocale;
    setLocale(locale);
  }
  if (fontEpoch !== epoch) {
    epoch = fontEpoch;
    clearCache();
  }
  return texts.map((text) => {
    const prepared = prepare(text.replace(/\r\n?/g, "\n"), settings.font, {
      whiteSpace: "pre-wrap",
    });
    return (
      Math.max(1, layout(prepared, width, settings.lineHeight).lineCount) *
        settings.lineHeight +
      settings.padding
    );
  });
}
