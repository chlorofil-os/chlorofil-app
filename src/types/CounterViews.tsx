/**
 * The counter's views (spec 03-views §1), React components taking `{ ctx }`. The tile gets no
 * `data`, only the summary; the full view reads `ctx.data` and changes it through
 * `ctx.callAction`, the same tool the palette lists. Styled with Tailwind classes on the theme
 * tokens only.
 */
import { Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";
import type { FullContext, ThumbnailContext } from "@chlorofil-os/core";
import type { CounterData } from "./counter";

/** Tile body: the count from the summary. */
export function CounterThumbnail({ ctx }: { ctx: ThumbnailContext }) {
  return <p className="text-3xl font-semibold tabular-nums">{ctx.summary.text}</p>;
}

/** One step button of the full view. */
function Step({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
    >
      {children}
    </button>
  );
}

/** Stage: the count with a step down and a step up. */
export function CounterFull({ ctx }: { ctx: FullContext<CounterData> }) {
  const add = (by: number) => ctx.callAction("add", { by });
  return (
    <div className="flex items-center gap-4 p-6">
      <Step label="Subtract one" disabled={ctx.readOnly} onClick={() => add(-1)}>
        <Minus size={18} />
      </Step>
      <output
        aria-label="Count"
        className="min-w-16 text-center text-4xl font-semibold tabular-nums"
      >
        {ctx.data.count}
      </output>
      <Step label="Add one" disabled={ctx.readOnly} onClick={() => add(1)}>
        <Plus size={18} />
      </Step>
    </div>
  );
}
