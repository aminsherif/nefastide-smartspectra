import type { CSSProperties } from "react";
import { CUPS, CUPS_NOTE, FACE_NAME, endingLine, sameSigns, storyRecord, type Mood, type Reaction, type Story } from "@/cups/story.mjs";

const ETHIOPIC_FONT =
  '"Noto Sans Ethiopic", "Ebrima", "Nyala", "Abyssinica SIL", "Kefa", sans-serif';

const MOOD_WORDS: Record<Mood, string> = {
  waiting: "is waiting",
  asking: "is asking with raised brows",
  pleased: "is smiling",
  puzzled: "looks puzzled",
  leaving: "is getting up to leave",
};

const MOUTH: Record<Mood, string> = {
  waiting: "M188 127 Q200 131 212 127",
  asking: "M191 128 Q200 135 209 128 Q200 124 191 128",
  pleased: "M184 122 Q200 141 216 122",
  puzzled: "M190 131 Q197 125 203 130 T213 127",
  leaving: "M189 128 Q200 132 211 128",
};

/** Where each cup stands, from left to right. */
const cupX = (at: number) => 292 + at * 50;

/**
 * The guest, the pot, and three cups. Drawn with the theme colors.
 * `lift` is how far the face is toward the one this cup needs, from 0 to 1.
 * The pot rises with it. `pouring` plays the pour for the current cup.
 */
export function CupScene({ story, mood, lift = 0, pouring = false }: { story: Story; mood: Mood; lift?: number; pouring?: boolean }) {
  const rise = Math.min(1, Math.max(0, lift));
  const pourX = cupX(story.index);
  const potStyle = {
    "--pour-x": `${pourX}px`,
    transform: `translate(34px, ${168 - rise * 16}px) rotate(${-rise * 10}deg) scale(1) translate(-34px, -168px)`,
  } as CSSProperties;
  const leftBrow = mood === "asking" ? -9 : 0;
  const rightBrow = mood === "asking" || mood === "puzzled" ? -9 : 0;
  const served = story.served.filter(Boolean).length;
  const away = mood === "leaving";
  const label = `Drawing. Your guest ${MOOD_WORDS[mood]}. ${served} of 3 cups served.`;
  return (
    <svg viewBox="0 0 480 270" role="img" aria-label={label} className="cup-scene block w-full rounded-xl border border-line-subtle bg-raised">
      <g className="cup-guest" style={{ transform: away ? "translate(150px, -14px)" : "none", opacity: away ? 0.45 : 1 }}>
        <path d="M128 232 Q132 168 178 158 L222 158 Q268 168 272 232 Z" fill="var(--accent)" />
        <path d="M178 158 L200 188 L222 158" fill="none" stroke="var(--accent-ink)" strokeWidth="4" />
        <rect x="190" y="138" width="20" height="24" rx="8" fill="var(--panel)" stroke="var(--ink)" strokeWidth="2.5" />
        <ellipse cx="200" cy="100" rx="40" ry="47" fill="var(--panel)" stroke="var(--ink)" strokeWidth="2.5" />
        <path d="M158 96 Q152 44 200 42 Q248 44 242 96 Q234 66 200 66 Q166 66 158 96 Z" fill="var(--ink)" />
        <path className="cup-brow" style={{ transform: `translateY(${leftBrow}px)` }} d="M174 90 Q183 84 193 89" fill="none" stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
        <path className="cup-brow" style={{ transform: `translateY(${rightBrow}px)` }} d="M207 89 Q217 84 226 90" fill="none" stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
        <circle cx="184" cy="101" r="3.6" fill="var(--ink)" />
        <circle cx="216" cy="101" r="3.6" fill="var(--ink)" />
        <path d={MOUTH[mood]} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
      </g>
      <rect x="24" y="222" width="432" height="14" rx="7" fill="var(--ink)" />
      <rect x="60" y="236" width="10" height="34" fill="var(--ink)" />
      <rect x="410" y="236" width="10" height="34" fill="var(--ink)" />
      {story.served[1] ? (
        <g aria-hidden="true">
          <path d="M124 222 L128 200 L156 200 L160 222 Z" fill="var(--panel)" stroke="var(--accent)" strokeWidth="3" />
          <path d="M130 200 Q142 186 154 200 Z" fill="var(--panel)" stroke="var(--accent)" strokeWidth="3" />
        </g>
      ) : null}
      {CUPS.map((cup, at) => {
        const x = cupX(at);
        const full = story.served[at];
        const now = !story.over && at === story.index;
        return (
          <g key={cup.id} aria-hidden="true">
            <clipPath id={`cup-${cup.id}`}>
              <path d={`M${x - 16} 194 L${x + 16} 194 Q${x + 14} 216 ${x} 218 Q${x - 14} 216 ${x - 16} 194 Z`} />
            </clipPath>
            <path d={`M${x - 16} 194 L${x + 16} 194 Q${x + 14} 216 ${x} 218 Q${x - 14} 216 ${x - 16} 194 Z`} fill="var(--panel)" stroke={now ? "var(--accent)" : "var(--ink)"} strokeWidth={now ? 4 : 2.5} />
            <g clipPath={`url(#cup-${cup.id})`}>
              <rect className={pouring && now ? "cup-fill cup-fill-poured" : "cup-fill"} x={x - 18} y="198" width="36" height="24" fill="var(--ink)" style={{ transform: `translateY(${full ? 0 : 24}px)` }} />
            </g>
            <rect x={x - 13} y="218" width="26" height="4" rx="2" fill="var(--ink)" />
            {full ? (
              <path className="cup-steam" d={`M${x - 5} 188 q-5 -8 0 -15 M${x + 6} 188 q-5 -8 0 -15`} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
            ) : null}
          </g>
        );
      })}
      {pouring ? (
        <path className="cup-stream" aria-hidden="true" d={`M${pourX} 158 L${pourX} 212`} stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
      ) : null}
      <g aria-hidden="true" className={pouring ? "cup-pot cup-pot-pours" : "cup-pot"} style={potStyle}>
        <path d="M62 222 Q44 214 48 194 Q52 176 72 172 L74 140 L90 140 L92 172 Q112 176 116 194 Q120 214 102 222 Z" fill="var(--ink)" />
        <path d="M74 142 L66 134 L92 134 L90 142 Z" fill="var(--ink)" />
        <path d="M90 150 Q114 150 106 178" fill="none" stroke="var(--ink)" strokeWidth="6" />
        <path d="M54 186 L34 168" stroke="var(--ink)" strokeWidth="8" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function CupHeading({ story }: { story: Story }) {
  const cup = CUPS[story.index];
  return (
    <div>
      <p className="text-sm text-accent">
        {cup.order}: {cup.name}{" "}
        <span lang="am" style={{ fontFamily: ETHIOPIC_FONT }}>
          {cup.amharic}
        </span>
      </p>
      <p className="mt-1 text-sm text-muted">{cup.opening}</p>
      <p className="mt-1 text-lg font-semibold leading-snug text-ink">{cup.goal}</p>
      <p className="mt-1 text-sm text-muted">
        Sign: <span className="text-base font-semibold text-ink">{cup.line}</span>
      </p>
    </div>
  );
}

export function GuestReply({ reaction }: { reaction: Reaction }) {
  return (
    <div>
      <p className="text-2xl font-semibold leading-tight text-ink">“{reaction.guest}”</p>
      <p className="mt-2 text-sm text-muted">
        Your guest understood: <span className="font-medium text-ink">{reaction.heard}</span>
      </p>
      <p className="mt-1 text-sm text-accent">{reaction.why}</p>
    </div>
  );
}

/** The point of the scene in two rows: the signs stayed the same and the meaning did not. */
export function SameSigns({ story }: { story: Story }) {
  const pair = sameSigns(story);
  if (!pair) return null;
  return (
    <div className="mt-2 rounded-lg border border-line-subtle bg-panel px-3 py-1 text-sm">
      <p className="text-muted">
        Same line, <span className="font-semibold text-ink">{pair.line}</span>, two faces:
      </p>
      <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5">
        {pair.rows.map((row) => (
          <div key={row.face} className="contents">
            <dt className="text-muted">{FACE_NAME[row.face][0].toUpperCase() + FACE_NAME[row.face].slice(1)}</dt>
            <dd className="font-medium text-ink">{row.heard}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function CupEnding({ story }: { story: Story }) {
  return (
    <section aria-live="polite">
      <h2 className="text-2xl font-semibold leading-tight text-ink">{endingLine(story)}</h2>
      <ul className="mt-3 grid gap-1.5 text-sm text-muted">
        {storyRecord(story).map((row) => (
          <li key={row.id}>
            <span className="font-medium text-ink">
              {row.name}, {row.served ? "served" : "not served"}.
            </span>{" "}
            {row.saw}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CupNote() {
  return <p className="text-xs leading-snug text-muted">{CUPS_NOTE}</p>;
}
