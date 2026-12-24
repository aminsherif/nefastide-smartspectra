import type { CSSProperties } from "react";
import type { Panel } from "@/cups/weave.mjs";
import { ClothPanel } from "./cloth";
import { CUPS, CUPS_NOTE, FACE_NAME, endingLine, sameSigns, cupCue, storyRecord, type FaceSaid, type Mood, type Reaction, type Story } from "@/cups/story.mjs";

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
  waiting: "M478 194 Q500 202 522 194",
  asking: "M484 195 Q500 186 516 195 Q500 209 484 195 Z",
  pleased: "M474 189 Q500 196 526 189 Q518 212 500 212 Q482 212 474 189 Z",
  puzzled: "M480 200 Q490 190 500 198 T522 194",
  leaving: "M480 197 Q500 203 520 197",
};

/** How each brow sits, as a move and a turn. The guest talks with the brows too. */
const BROWS: Record<Mood, [string, string]> = {
  waiting: ["none", "none"],
  asking: ["translateY(-15px)", "translateY(-15px)"],
  pleased: ["translateY(-7px)", "translateY(-7px)"],
  puzzled: ["translateY(5px) rotate(8deg)", "translateY(-15px) rotate(6deg)"],
  leaving: ["rotate(-7deg)", "rotate(7deg)"],
};

/** The guest shows a face to copy. */
const SHOWN: Record<FaceSaid, { brows: [string, string]; mouth: string }> = {
  neutral: { brows: ["none", "none"], mouth: MOUTH.waiting },
  up: { brows: ["translateY(-21px)", "translateY(-21px)"], mouth: MOUTH.asking },
  lowered: { brows: ["translateY(8px) rotate(13deg)", "translateY(8px) rotate(-13deg)"], mouth: "M482 198 Q500 192 518 198" },
  shake: { brows: ["translateY(3px) rotate(6deg)", "translateY(3px) rotate(-6deg)"], mouth: "M482 198 Q500 193 518 198" },
  nod: { brows: ["translateY(-5px)", "translateY(-5px)"], mouth: "M476 193 Q500 208 524 193" },
};

/** Where each cup stands, from left to right. */
const cupX = (at: number) => 584 + at * 60;

function Basket({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 60})`}>
      <ellipse cx="5" cy="7" rx="60" ry="60" fill="var(--s-wall-deep)" />
      <circle r="60" fill="var(--s-straw)" />
      <circle r="49" fill="none" stroke="var(--s-berry)" strokeWidth="9" strokeDasharray="15 10.6" />
      <circle r="35" fill="none" stroke="var(--s-leaf)" strokeWidth="8" strokeDasharray="10 8.3" />
      <circle r="20" fill="none" stroke="var(--s-berry)" strokeWidth="8" strokeDasharray="7 5.6" />
      <circle r="7" fill="var(--s-leaf)" />
      <circle r="42" fill="none" stroke="var(--s-straw-dark)" strokeWidth="1.5" />
      <circle r="28" fill="none" stroke="var(--s-straw-dark)" strokeWidth="1.5" />
      <circle r="59" fill="none" stroke="var(--s-straw-dark)" strokeWidth="2.5" />
    </g>
  );
}

/** Curls along the edge of the hair. */
const HAIR = [[432, 116], [430, 92], [440, 68], [458, 50], [480, 41], [502, 38], [524, 42], [545, 52], [561, 70], [570, 94], [568, 118]];

function Guest({ mood, shows }: { mood: Mood; shows?: FaceSaid | null }) {
  const [left, right] = shows ? SHOWN[shows].brows : BROWS[mood];
  const mouth = shows ? SHOWN[shows].mouth : MOUTH[mood];
  const open = shows ? shows === "up" : mood === "asking";
  const smile = !shows && mood === "pleased";
  const turn = shows === "shake" || shows === "nod" ? ` cup-head-${shows}` : smile ? " cup-head-glad" : "";
  return (
    <g className={`cup-guest cup-guest-${mood}`}>
      <path d="M358 350 Q360 268 446 248 L554 248 Q640 268 642 350 Z" fill="var(--s-cloth)" />
      <path d="M560 250 Q640 268 642 350 L588 350 Q596 292 560 250 Z" fill="var(--s-cloth-shade)" />
      <path d="M392 276 Q384 312 388 350 M420 262 Q400 306 412 350 M604 276 Q616 312 610 350" fill="none" stroke="var(--s-cloth-fold)" strokeWidth="3" strokeLinecap="round" />
      <path d="M474 210 L474 252 Q500 282 526 252 L526 210 Z" fill="var(--s-skin-shade)" />
      <path d="M436 250 Q470 300 566 350 L526 350 Q440 310 410 262 Z" fill="var(--s-berry)" />
      <path d="M423 256 Q456 306 546 350" fill="none" stroke="var(--s-straw)" strokeWidth="5" strokeDasharray="7 7" />
      <path d="M474 248 Q500 284 526 248 L542 251 Q500 306 446 251 Z" fill="var(--s-cloth)" />
      <g className={`cup-head${turn}`}>
        <path d="M424 142 Q412 40 500 38 Q588 40 576 142 Q572 176 560 186 L440 186 Q428 176 424 142 Z" fill="var(--s-hair)" />
        {HAIR.map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="13" fill="var(--s-hair)" />
        ))}
        <ellipse cx="438" cy="154" rx="10" ry="15" fill="var(--s-skin-shade)" />
        <ellipse cx="562" cy="154" rx="10" ry="15" fill="var(--s-skin-shade)" />
        <path d="M440 136 Q440 78 500 78 Q560 78 560 136 Q562 238 500 240 Q438 238 440 136 Z" fill="var(--s-skin)" />
        <path d="M544 98 Q560 112 560 136 Q562 238 500 240 Q548 214 544 98 Z" fill="var(--s-skin-shade)" />
        <path d="M452 176 Q458 190 470 192" fill="none" stroke="var(--s-skin-light)" strokeWidth="7" strokeLinecap="round" />
        {shows === "up" || (!shows && mood === "asking") ? (
          <path d="M474 86 Q500 80 526 86" fill="none" stroke="var(--s-skin-shade)" strokeWidth="3.5" strokeLinecap="round" />
        ) : null}
        {shows === "lowered" ? (
          <path d="M495 118 L493 131 M505 118 L507 131" fill="none" stroke="var(--s-skin-line)" strokeWidth="3" strokeLinecap="round" />
        ) : null}
        <g className={`cup-gaze ${shows === "up" || open ? "cup-gaze-wide" : shows === "lowered" ? "cup-gaze-narrow" : ""}`}>
        <g className="cup-eyes">
          <ellipse cx="474" cy="147" rx="11" ry="8" fill="var(--s-cloth)" />
          <ellipse cx="526" cy="147" rx="11" ry="8" fill="var(--s-cloth)" />
          <g className="cup-look">
            <circle cx="475" cy="147" r="6.4" fill="var(--s-hair)" />
            <circle cx="525" cy="147" r="6.4" fill="var(--s-hair)" />
            <circle cx="477.5" cy="144.5" r="1.9" fill="var(--s-cloth)" />
            <circle cx="527.5" cy="144.5" r="1.9" fill="var(--s-cloth)" />
          </g>
          <path d="M462 145 Q474 135 486 145 M514 145 Q526 135 538 145" fill="none" stroke="var(--s-skin-line)" strokeWidth="3" strokeLinecap="round" />
        </g>
        </g>
        <path className="cup-brow" style={{ transform: left }} d="M455 131 Q471 116 491 127" fill="none" stroke="var(--s-hair)" strokeWidth="8" strokeLinecap="round" />
        <path className="cup-brow" style={{ transform: right }} d="M509 127 Q529 116 545 131" fill="none" stroke="var(--s-hair)" strokeWidth="8" strokeLinecap="round" />
        <path d="M500 150 Q496 168 490 174 Q500 181 510 174" fill="none" stroke="var(--s-skin-line)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path
          d={mouth}
          fill={smile ? "var(--s-cloth)" : open ? "var(--s-skin-line)" : "none"}
          stroke="var(--s-skin-line)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}

const BARE: Panel = [];

/** Popcorn is served with the coffee. */
function Popcorn() {
  return (
    <g aria-hidden="true">
      {[[812, 312], [828, 303], [846, 306], [862, 301], [879, 310], [838, 294], [854, 292], [870, 298], [822, 314], [846, 314], [868, 314]].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="9" fill="var(--s-cloth)" />
          <circle cx={x + 5} cy={y + 4} r="5" fill="var(--s-cloth-shade)" />
          <circle cx={x - 2} cy={y + 2} r="2" fill="var(--s-straw)" />
        </g>
      ))}
      <path d="M798 312 Q802 340 830 341 L862 341 Q890 340 894 312 Q846 324 798 312 Z" fill="var(--s-straw)" />
      <path d="M801 322 Q846 334 891 322" fill="none" stroke="var(--s-berry)" strokeWidth="5" strokeDasharray="10 7" />
    </g>
  );
}

function Incense() {
  return (
    <g aria-hidden="true">
      <g className="cup-smoke" fill="none" stroke="var(--s-cloth)" strokeLinecap="round">
        <path d="M940 296 q-16 -26 0 -52 t0 -52 t0 -52 t0 -52" strokeWidth="6" />
        <path d="M946 298 q14 -22 0 -44 t2 -44 t-2 -44" strokeWidth="4" />
      </g>
      <path d="M916 298 H968 Q966 320 950 324 L956 338 H928 L934 324 Q918 320 916 298 Z" fill="var(--s-clay)" />
      <path d="M920 306 H964" stroke="var(--s-berry)" strokeWidth="4" />
      <ellipse cx="942" cy="298" rx="22" ry="5" fill="var(--s-ember)" />
    </g>
  );
}

/** The pot, drawn around the tip of its spout, which is at 0,0. */
function Pot() {
  return (
    <>
      <path d="M78 -24 Q122 -24 98 40" fill="none" stroke="var(--s-clay)" strokeWidth="10" strokeLinecap="round" />
      <path d="M0 0 L36 40" stroke="var(--s-clay)" strokeWidth="12" strokeLinecap="round" />
      <path d="M52 20 L56 -44 L78 -44 L82 20 Z" fill="var(--s-clay)" />
      <path d="M48 -52 L86 -52 L78 -38 L56 -38 Z" fill="var(--s-clay)" />
      <path d="M58 -52 Q67 -72 76 -52 Z" fill="var(--s-straw)" />
      <path d="M67 8 C108 8 118 44 108 66 Q102 84 88 88 L46 88 Q32 84 26 66 C16 44 26 8 67 8 Z" fill="var(--s-clay)" />
      <path d="M40 34 Q34 50 40 66" fill="none" stroke="var(--s-clay-light)" strokeWidth="5" strokeLinecap="round" />
      <path d="M61 -32 L59 4" stroke="var(--s-clay-light)" strokeWidth="4" strokeLinecap="round" />
      <path d="M29 40 Q67 56 106 40" fill="none" stroke="var(--s-berry)" strokeWidth="4" />
    </>
  );
}

function Cup({ x, full, now, pouring }: { x: number; full: boolean; now: boolean; pouring: boolean }) {
  return (
    <g aria-hidden="true">
      {now ? <ellipse className="cup-now" cx={x} cy="336" rx="35" ry="9" fill="none" stroke="var(--s-straw)" strokeWidth="4" /> : null}
      <ellipse cx={x} cy="335" rx="27" ry="6" fill="var(--s-cloth-shade)" />
      <path d={`M${x - 23} 297 Q${x - 21} 326 ${x - 9} 334 L${x + 9} 334 Q${x + 21} 326 ${x + 23} 297 Z`} fill="var(--s-cloth)" stroke="var(--s-cup-edge)" strokeWidth="4" />
      <path d={`M${x + 10} 297 L${x + 23} 297 Q${x + 21} 326 ${x + 9} 334 L${x + 2} 334 Q${x + 13} 322 ${x + 10} 297 Z`} fill="var(--s-cloth-shade)" />
      <path d={`M${x - 21} 312 Q${x} 320 ${x + 21} 312`} fill="none" stroke="var(--s-berry)" strokeWidth="4" />
      <ellipse cx={x} cy="297" rx="23" ry="7.5" fill="var(--s-cloth)" stroke="var(--s-cup-edge)" strokeWidth="2" />
      <ellipse
        className={pouring ? "cup-fill cup-fill-poured" : "cup-fill"}
        cx={x}
        cy="298"
        rx="19"
        ry="5.5"
        fill="var(--s-coffee)"
        style={{ transform: `scale(${full ? 1 : 0})` }}
      />
      {full ? (
        <g className={pouring ? "cup-steam cup-steam-poured" : "cup-steam"} fill="none" stroke="var(--s-cloth)" strokeWidth="4" strokeLinecap="round">
          <path d={`M${x - 7} 284 q-9 -13 0 -25 t0 -25`} />
          <path d={`M${x + 8} 284 q-9 -13 0 -25`} />
        </g>
      ) : null}
    </g>
  );
}

/**
 * The guest, the pot, and three cups. The colors are the scene's own and stay
 * the same in every theme except High contrast.
 * `lift` is how far the face is toward the one this cup needs, from 0 to 1.
 * The pot rises with it. `pouring` plays the pour for the current cup.
 * `shows` makes the guest act out a face to copy. `cloth` is what has been woven.
 */
export function CupScene({
  story,
  mood,
  lift = 0,
  pouring = false,
  shows = null,
  cloth = [],
}: {
  story: Story;
  mood: Mood;
  lift?: number;
  pouring?: boolean;
  shows?: FaceSaid | null;
  cloth?: Panel[];
}) {
  const rise = Math.min(1, Math.max(0, lift));
  const pourX = cupX(story.index);
  const served = story.served.filter(Boolean).length;
  const label = `Drawing. Your guest ${shows ? `shows a ${FACE_NAME[shows]}` : MOOD_WORDS[mood]}. ${served} of 3 cups served.`;
  const potStyle = {
    "--pour-x": `${pourX}px`,
    transform: `translate(262px, ${248 - rise * 30}px) rotate(${-rise * 12}deg) scale(1)`,
  } as CSSProperties;
  return (
    <svg viewBox={story.over ? "-340 0 1680 400" : "0 0 1000 400"} preserveAspectRatio="xMidYMax slice" role="img" aria-label={label} className={`cup-scene cup-time-${story.index}`}>
      <rect x="-400" y="-300" width="1800" height="700" fill="var(--s-wall)" />
      <path d="M-400 -300 L330 -300 L700 400 L-400 400 Z" fill="var(--s-wall-light)" />
      <circle className="cup-glow" cx="500" cy="190" r="230" fill="var(--s-glow)" />
      <circle className="cup-glow" cx="500" cy="190" r="165" fill="var(--s-glow)" />
      <Basket x={742} y={92} r={54} />
      <Basket x={872} y={138} r={74} />
      <Guest mood={mood} shows={shows} />
      <Incense />
      <rect x="-400" y="336" width="1800" height="90" fill="var(--s-wood)" />
      <rect x="-400" y="336" width="1800" height="7" fill="var(--s-wood-light)" />
      <rect x="-400" y="394" width="1800" height="30" fill="var(--s-wood-deep)" />
      <rect x="24" y="345" width="956" height="55" fill="var(--s-wood-deep)" />
      <rect x="20" y="341" width="960" height="55" fill="var(--s-cloth)" />
      <path d="M20 396 H980" stroke="var(--s-cloth)" strokeWidth="9" strokeDasharray="2.5 5" />
      <g transform="translate(50 344.5) scale(5 2.85)">
        {CUPS.map((cup, at) => (
          <ClothPanel key={cup.id} panel={cloth[at] ?? BARE} at={at} />
        ))}
      </g>
      <path d="M548 340 L556 331 H742 L750 340 Z" fill="var(--s-wood-light)" />
      <Popcorn />
      <ellipse cx="332" cy="339" rx="56" ry="6" fill="var(--s-wood-deep)" />
      {story.served[1] ? (
        <g aria-hidden="true">
          <path d="M424 304 Q418 338 440 338 L468 338 Q490 338 484 304 Z" fill="var(--s-straw)" />
          <path d="M423 314 Q454 324 485 314" fill="none" stroke="var(--s-berry)" strokeWidth="5" />
          <ellipse cx="454" cy="303" rx="30" ry="8" fill="var(--s-cloth)" stroke="var(--s-straw-dark)" strokeWidth="3" />
        </g>
      ) : null}
      {CUPS.map((cup, at) => {
        const now = !story.over && at === story.index;
        return <Cup key={cup.id} x={cupX(at)} full={story.served[at]} now={now} pouring={pouring && now} />;
      })}
      {pouring ? (
        <path className="cup-stream" aria-hidden="true" d={`M${pourX} 252 L${pourX} 298`} stroke="var(--s-coffee)" strokeWidth="6" strokeLinecap="round" />
      ) : null}
      <g aria-hidden="true" className={pouring ? "cup-pot cup-pot-pours" : "cup-pot"} style={potStyle}>
        <Pot />
      </g>
    </svg>
  );
}

const ARROW = { fill: "none", stroke: "var(--s-straw)", strokeWidth: 7, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** The guest alone, showing one face. */
export function FacePortrait({ face, className = "" }: { face: FaceSaid; className?: string }) {
  return (
    <svg viewBox="385 14 230 256" role="img" aria-label={`Drawing of a ${FACE_NAME[face]}.`} className={`cup-colors face-portrait ${className}`}>
      <rect x="385" y="14" width="230" height="256" fill="var(--s-wall)" />
      <path d="M385 14 H475 L590 270 H385 Z" fill="var(--s-wall-light)" />
      <Guest mood="waiting" shows={face} />
      {face === "shake" ? <path d="M412 250 H588 M426 238 L412 250 L426 262 M574 238 L588 250 L574 262" {...ARROW} /> : null}
      {face === "nod" ? <path d="M594 90 V190 M582 104 L594 90 L606 104 M582 176 L594 190 L606 176" {...ARROW} /> : null}
    </svg>
  );
}

/** A small face for each choice, so the button shows the brows and not only the word. */
export function FaceIcon({ face }: { face: FaceSaid }) {
  const brow = face === "up" ? "M5 7Q9 2.5 13 6M19 6Q23 2.5 27 7" : face === "lowered" ? "M5 9L13 13M19 13L27 9" : "M5 10.5Q9 8 13 10M19 10Q23 8 27 10.5";
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d={brow} />
      <path d="M9 16.5v.5M23 16.5v.5" strokeWidth="3.6" />
      {face === "shake" ? <path d="M12 25H4l3-3M4 25l3 3M20 25h8l-3-3M28 25l-3 3" /> : null}
      {face === "nod" ? <path d="M16 20v9M13 22.5l3-3 3 3M13 27l3 3 3-3" /> : null}
      {face !== "shake" && face !== "nod" ? <path d={face === "lowered" ? "M12 25Q16 23 20 25" : "M12 24.5Q16 26.5 20 24.5"} /> : null}
    </svg>
  );
}

/** `brief` leaves out the setup line while the line is being signed. */
export function CupHeading({ story, brief = false }: { story: Story; brief?: boolean }) {
  const cup = CUPS[story.index];
  return (
    <div>
      <p className="text-sm text-accent">
        {cup.order}: {cup.name}{" "}
        <span lang="am" style={{ fontFamily: ETHIOPIC_FONT }}>
          {cup.amharic}
        </span>
      </p>
      {brief ? null : <p className="mt-1 text-sm leading-snug text-muted">{cup.opening}</p>}
      <p className="mt-2 text-lg font-semibold leading-snug text-ink">{cup.goal}</p>
      <p className="cup-line">
        <span className="sr-only">Sign: </span>
        {cup.line}
      </p>
    </div>
  );
}

/** The last line says in words what the pour, the clink and the two low notes say in sound. */
export function GuestReply({ story, reaction }: { story: Story; reaction: Reaction }) {
  return (
    <div>
      <p className="cup-quote">“{reaction.guest}”</p>
      <p className="mt-2 text-sm leading-snug text-muted">
        Your guest understood: <span className="font-semibold text-ink">{reaction.heard}</span>
      </p>
      <p className="mt-1 text-sm font-semibold text-accent">{cupCue(story)}</p>
    </div>
  );
}

/** The point of the scene in two rows: the signs stayed the same and the meaning did not. */
export function SameSigns({ story }: { story: Story }) {
  const pair = sameSigns(story);
  if (!pair) return null;
  return (
    <div className="mt-3 border-t border-line-subtle pt-2 text-sm">
      <p className="text-muted">
        Same line, <span className="font-semibold text-ink">{pair.line}</span>, two faces:
      </p>
      <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-base">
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
      <h2 className="cup-quote">{endingLine(story)}</h2>
      <ul className="mt-3 grid gap-2 text-sm leading-snug text-muted">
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
