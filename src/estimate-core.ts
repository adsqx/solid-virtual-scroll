import { createCoarseEstimator } from "./coarse.js";
export {createCoarseEstimator, estimateCoarse} from "./coarse.js";
export type EstimateKind = "coarse" | "canvas" | "pretext";
export interface EstimateSettings {
  kind: EstimateKind;
  /** CSS canvas font shorthand, e.g. '15px Inter, sans-serif'. */
  font: string;
  /** Resolved line height in CSS pixels. */
  lineHeight: number;
  /** Total non-text height in CSS pixels. */
  padding: number;
}
export interface EstimateRequest {
  id: number;
  texts: string[];
  width: number;
  settings: EstimateSettings;
  locale?: string;
  fontEpoch: number;
}
export type EstimateReply =
  | { id: number; values: number[]; kind: EstimateKind }
  | { id: number; error: string };

let ctx:
  | CanvasRenderingContext2D
  | OffscreenCanvasRenderingContext2D
  | null
  | undefined;
function canvasContext() {
  if (ctx !== undefined) return ctx;
  try {
    ctx =
      typeof document !== "undefined"
        ? document.createElement("canvas").getContext("2d")
        : typeof OffscreenCanvas !== "undefined"
          ? new OffscreenCanvas(1, 1).getContext("2d")
          : null;
  } catch {
    ctx = null;
  }
  return ctx;
}


const graphemes =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : undefined;
function pieces(word: string) {
  return graphemes
    ? Array.from(graphemes.segment(word), (entry) => entry.segment)
    : Array.from(word);
}

/** Greedy approximate plain-text wrapper. No DOM measurements. */
function canvasHeight(
  text: string,
  width: number,
  settings: EstimateSettings,
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
) {
  const paras = text.replace(/\r\n?/g, "\n").split("\n");
  if (paras.length > 1 && paras.at(-1) === "") paras.pop();
  let lines = 0;
  for (const para of paras) {
    let line = "",
      pending = "";
    lines++;
    for (const token of para.match(/[^\s]+|[^\S\n]+/gu) ?? []) {
      if (/^\s/u.test(token)) {
        pending += token.replace(/\t/g, "        ");
        continue;
      }
      if (context.measureText(line + pending + token).width <= width) {
        line += pending + token;
      } else {
        if (line) {
          lines++;
          line = "";
        }
        if (context.measureText(token).width <= width) {
          line = token;
        } else {
          for (const piece of pieces(token)) {
            if (line && context.measureText(line + piece).width > width) {
              lines++;
              line = "";
            }
            line += piece;
          }
        }
      }
      pending = "";
    }
  }
  return Math.max(1, lines) * settings.lineHeight + settings.padding;
}

function normalized(req: EstimateRequest) {
  const width = Number.isFinite(req.width) ? Math.max(1, req.width) : 1;
  const settings = {
    ...req.settings,
    lineHeight: Number.isFinite(req.settings.lineHeight)
      ? Math.max(1, req.settings.lineHeight)
      : 20,
    padding: Number.isFinite(req.settings.padding)
      ? Math.max(0, req.settings.padding)
      : 0,
  };
  return { width, settings };
}

export async function estimateCore(
  req: EstimateRequest,
): Promise<{ values: number[]; kind: EstimateKind }> {
  const { width, settings } = normalized(req);
  if (settings.kind === "pretext") {
    try {
      const { pretextBatch } = await import("./pretext.js");
      return {
        values: pretextBatch(
          req.texts,
          width,
          settings,
          req.locale,
          req.fontEpoch,
        ),
        kind: "pretext",
      };
    } catch {
      /* Optional dependency, unavailable locale/font API or canvas. */
    }
  }
  return estimateCheap(req);
}

export function estimateCheap(req: EstimateRequest): { values: number[]; kind: EstimateKind } {
  const { width, settings } = normalized(req);
  if (settings.kind !== "coarse") {
    const c = canvasContext();
    if (c) {
      c.font = "16px sans-serif";
      if (settings.font) c.font = settings.font;
      return {
        values: req.texts.map((t) => canvasHeight(t, width, settings, c)),
        kind: "canvas",
      };
    }
  }
  return {
    values: req.texts.map(createCoarseEstimator(width,settings)),
    kind: "coarse",
  };
}
