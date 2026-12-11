/**
 * `counter`: the example card type (spec 02-card-types §2). It shows each part of a definition an
 * app writes: data with a default and a check, a summary for the tile and the parent's rollups
 * (`facts`), a description for search and the assistant, one action (`card.counter.add`: the
 * view's button, the palette and the assistant all call it), and React views through `fromReact`.
 * Register it before `mountChlorofil` (main.tsx).
 */
import { cardAction, type CardTypeDef, MUTATING } from "@chlorofil-os/core";
import { fromReact } from "@chlorofil-os/react";
import { CounterFull, CounterThumbnail } from "./CounterViews";

export interface CounterData {
  readonly count: number;
}

export const COUNTER = "counter";

/** Whole numbers only; anything else shows as invalid data and is kept as it is. */
function isCounter(data: unknown): data is CounterData {
  return (
    typeof data === "object" &&
    data !== null &&
    Number.isInteger((data as { count?: unknown }).count)
  );
}

export const counterType: CardTypeDef<CounterData> = {
  type: COUNTER,
  label: "Counter",
  icon: { name: "hash" },
  defaultData: () => ({ count: 0 }),
  isValid: isCounter,
  acceptsChildren: false,
  suggestTitle: () => "New counter",
  summarize: ({ count }) => ({ text: String(count), facts: { "counter.total": count } }),
  describe: ({ count }) => `Counter at ${count}`,
  actions: {
    add: cardAction({
      title: "Add to counter",
      description: "Adds `by` (default 1, negative to subtract) and returns the new count.",
      inputSchema: {
        type: "object",
        properties: { by: { type: "integer", minimum: -100, maximum: 100 } },
        additionalProperties: false,
      },
      annotations: MUTATING,
      run: (data: CounterData, { by = 1 }) => ({
        data: { count: data.count + by },
        result: { count: data.count + by },
      }),
    }),
  },
  views: { thumbnail: fromReact(CounterThumbnail), full: fromReact(CounterFull) },
};
