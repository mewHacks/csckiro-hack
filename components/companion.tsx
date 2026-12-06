import Image from "next/image";

export const COMPANION_NAME = "Mochi";

export type Mood = "idle" | "excited" | "working";

const GIF = { excited: "/excited.gif", working: "/working.gif" } as const;

export function Mascot({ mood, className }: { mood: Mood; className: string }) {
  if (mood === "idle") {
    return (
      <Image
        src="/mascot.png"
        alt=""
        width={160}
        height={160}
        priority
        className={`${className} w-auto motion-safe:animate-float`}
      />
    );
  }
  // Native fallback: users who turn off motion get the still mascot instead of the GIF.
  return (
    <picture>
      <source srcSet="/mascot.png" media="(prefers-reduced-motion: reduce)" />
      <img src={GIF[mood]} alt="" className={`${className} w-auto`} />
    </picture>
  );
}

/** The mascot plus a speech bubble. The bubble is a live region so screen readers hear each new line. */
export function Companion({
  mood = "idle",
  layout = "row",
  children,
}: {
  mood?: Mood;
  layout?: "row" | "stack";
  children: React.ReactNode;
}) {
  const stack = layout === "stack";
  return (
    <div className={stack ? "flex flex-col items-center gap-4 text-center" : "flex items-end gap-3"}>
      <div className={`flex shrink-0 justify-center ${stack ? "h-32" : "h-16 max-w-28"}`}>
        <Mascot mood={mood} className={stack ? "h-32" : "h-16 max-w-full object-contain"} />
      </div>
      <div
        aria-live="polite"
        className={`relative rounded-2xl border border-border bg-card px-4 py-3 text-sm leading-6 shadow-sm ${
          stack ? "max-w-md" : "rounded-bl-sm"
        }`}
      >
        <p className="sr-only">{COMPANION_NAME} says:</p>
        {children}
      </div>
    </div>
  );
}
