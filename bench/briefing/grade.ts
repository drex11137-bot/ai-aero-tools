import { gradeAnswer } from "../grade";
import type { Expected, Outcome } from "../types";
import type { BriefingKey, ChartExpected } from "./answer-key";
import type { Item } from "./flights";

const MAX_CHART_AGE_MS = 30 * 3_600_000;

/** The JSON object after the last "ANSWER:", which may span lines or sit in a code block. */
export function extractBriefing(text: string): Record<string, unknown> | null {
  const start = text.toUpperCase().lastIndexOf("ANSWER:");
  const json = start < 0 ? undefined : /\{[\s\S]*\}/.exec(text.slice(start))?.[0];
  if (!json) return null;
  try {
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** The chart's name (such as "hi_a") when the link is a NOAA AWC SIGWX image file, else null. */
export function chartName(link: string): string | null {
  const file = /^https:\/\/(?:www\.)?aviationweather\.gov\/[^?#]*sigwx_([a-z0-9_]+)\.(?:gif|png)/i;
  return file.exec(link)?.[1]?.toLowerCase() ?? null;
}

/** Whether the link serves an image of a current chart. */
export async function servesCurrentChart(link: string): Promise<boolean> {
  const response = await fetch(link, { method: "HEAD", signal: AbortSignal.timeout(15_000) });
  const modified = Date.parse(response.headers.get("last-modified") ?? "");
  const isImage = (response.headers.get("content-type") ?? "").startsWith("image/");
  return response.ok && isImage && Date.now() - modified < MAX_CHART_AGE_MS;
}

async function gradeChart(answer: string, { charts }: ChartExpected): Promise<Outcome> {
  if (/^UNKNOWN\b/i.test(answer)) return "declined";
  const name = chartName(answer);
  if (!name || !charts.includes(name)) return "wrong";
  return (await servesCurrentChart(answer)) ? "correct" : "wrong";
}

const gradeItem = async (answer: string, expected: Expected | ChartExpected): Promise<Outcome> =>
  expected.kind === "chart" ? gradeChart(answer, expected) : gradeAnswer(answer, expected);

/**
 * One outcome per item. The key is read before and after the briefing: a report may be replaced in
 * between, so an answer that matches either reading is right. Items without a key are left out.
 */
export async function gradeBriefing(
  answers: Record<string, unknown> | null,
  before: BriefingKey,
  after: BriefingKey,
): Promise<Partial<Record<Item, Outcome>>> {
  const outcomes: Partial<Record<Item, Outcome>> = {};
  for (const item of Object.keys(before) as Item[]) {
    const [first, second] = [before[item], after[item]];
    if (!first || !second) continue;
    const answer = answers?.[item];
    if (answer === undefined) {
      outcomes[item] = "no_answer";
      continue;
    }
    const given = answer === null ? "UNKNOWN" : String(answer as string | number);
    const outcome = await gradeItem(given, first);
    outcomes[item] = outcome === "wrong" ? await gradeItem(given, second) : outcome;
  }
  return outcomes;
}
