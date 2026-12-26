import { useState, type CSSProperties, type ReactNode } from "react";
import { CHEEK, CHIN, COLLAR, CURLS, EARS, FACE_SHADE, FACE_SHAPE, HAIR, HAIR_SHAPE, NECK, NOSE, REST_MOUTH } from "./guest-shape";
import type { Panel } from "@/cups/weave.mjs";
import { ClothPanel, Tibeb, TibebRing } from "./cloth";
import { CEREMONY_LINE, CUPS, CUPS_NOTE, ROUNDS_TITLE, CUP_FACES, FACE_NAME, endingLine, everyAnswer, startStory, twoMeanings, cupCue, type Cup, type FaceSaid, type Mood, type Reaction, type Story } from "@/cups/story.mjs";

const ANSWERS = everyAnswer();

const ETHIOPIC_FONT =
  '"Noto Sans Ethiopic", "Ebrima", "Nyala", "Abyssinica SIL", "Kefa", sans-serif';

const MOOD_WORDS: Record<Mood, string> = {
  waiting: "is waiting",
  asking: "is asking with raised brows",
  pleased: "is smiling",
  puzzled: "looks puzzled",
  leaving: "is getting up to leave",
};

/**
 * How each mood is held by the whole upper body, so it reads as a silhouette:
 * the lift of each shoulder, and the lean of the head on the neck.
 */
const POSTURE: Record<Mood, { left: number; right: number; head: string }> = {
  waiting: { left: 0, right: 0, head: "rotate(0deg)" },
  asking: { left: -16, right: -12, head: "translate(3px, 1px) rotate(4deg) scale(1.06)" },
  pleased: { left: 10, right: 8, head: "translate(-2px, 1px) rotate(-5deg)" },
  puzzled: { left: 12, right: -24, head: "translate(6px, 3px) rotate(12deg)" },
  leaving: { left: -4, right: 12, head: "translate(6px, 0px) rotate(7deg)" },
};
const STILL = POSTURE.waiting;

const MOUTH = {
  rest: REST_MOUTH,
  ask: "M487 196 Q493 190 500 192 Q507 190 513 196 Q510 210 500 210 Q490 210 487 196 Z",
  smile: "M470 189 Q485 195 500 195 Q515 195 530 189 Q524 214 500 215 Q476 214 470 189 Z",
  twist: "M480 203 Q489 194 500 198 Q511 202 522 193 Q513 207 500 204 Q489 201 480 203 Z",
  press: "M481 201 Q490 196 500 197 Q510 196 519 201 Q510 200 500 201 Q490 200 481 201 Z",
  warm: "M475 194 Q488 200 500 200 Q512 200 525 194 Q514 208 500 208 Q486 208 475 194 Z",
} as const;

/** One brow, heavy at the nose and thin at the temple. The other side is its mirror. */
const BROW = {
  rest: "M452 134 Q462 119 478 118 Q488 118 494 123 Q496 129 492 132 Q480 127 470 128 Q460 129 452 134 Z",
  high: "M450 134 Q459 112 477 109 Q489 109 495 119 Q497 126 492 127 Q481 119 470 120 Q459 123 450 134 Z",
  low: "M451 124 Q464 118 477 121 Q488 124 496 132 Q497 139 491 139 Q479 131 468 129 Q459 127 451 124 Z",
};

type Look = { brows: [string, string]; move: [string, string]; mouth: keyof typeof MOUTH; eyes: "" | "wide" | "narrow" };
const same = (brow: string, move: string): Pick<Look, "brows" | "move"> => ({ brows: [brow, brow], move: [move, move] });

const LOOKS: Record<Mood, Look> = {
  waiting: { ...same(BROW.rest, "none"), mouth: "rest", eyes: "" },
  asking: { ...same(BROW.high, "translateY(-13px)"), mouth: "ask", eyes: "wide" },
  pleased: { ...same(BROW.high, "translateY(-3px)"), mouth: "smile", eyes: "narrow" },
  puzzled: { brows: [BROW.low, BROW.high], move: ["translateY(3px)", "translateY(-15px)"], mouth: "twist", eyes: "" },
  leaving: { ...same(BROW.rest, "rotate(-10deg)"), mouth: "warm", eyes: "" },
};

/** The guest shows a face to copy. The head stays straight, so only the face speaks. */
const SHOWN: Record<FaceSaid, Look> = {
  neutral: LOOKS.waiting,
  up: { ...same(BROW.high, "translateY(-17px)"), mouth: "ask", eyes: "wide" },
  lowered: { ...same(BROW.low, "translateY(7px) rotate(6deg)"), mouth: "press", eyes: "narrow" },
  shake: { ...same(BROW.low, "none"), mouth: "press", eyes: "" },
  nod: { ...same(BROW.rest, "translateY(-4px)"), mouth: "warm", eyes: "" },
};

/** Where each cup stands, from left to right. */
const cupX = (at: number) => 584 + at * 60;

/**
 * Every object is drawn twice: once as a thick line, then filled on top of it.
 * What shows is one ink line of the same weight around everything on the table.
 */
function Inked({ children, weight = 6 }: { children: ReactNode; weight?: number }) {
  return (
    <>
      <g className="ink-edge" strokeWidth={weight}>
        {children}
      </g>
      {children}
    </>
  );
}

/** A flat woven basket on the wall. It frames the head, so the guest reads as a shape first. */
function Basket() {
  return (
    <g aria-hidden="true" transform="translate(500 150)">
      <Inked>
        <circle r="136" fill="var(--s-basket)" />
      </Inked>
      <g fill="none" stroke="var(--s-basket-line)" strokeWidth="2.5">
        {[128, 98, 90, 82].map((r) => (
          <circle key={r} r={r} />
        ))}
      </g>
      <circle r="113" fill="none" stroke="var(--s-berry)" strokeWidth="24" />
      <TibebRing r={113} count={44} size={17} color="var(--s-basket)" />
    </g>
  );
}

const SASH = "M434 264 C456 312 520 340 604 356 L640 368";

function Eye() {
  return (
    <>
      <path d="M459 150 Q472 137 489 150 Q474 159 459 150 Z" fill="var(--s-cloth)" />
      <g className="cup-look">
        <circle cx="474.5" cy="148.5" r="6.2" fill="var(--s-hair)" />
      </g>
      <path d="M455 151 Q471 134 491 150" fill="none" stroke="var(--s-skin-line)" strokeWidth="5" />
      <path d="M463 156 Q474 161 486 154" fill="none" stroke="var(--s-skin-line)" strokeWidth="2.5" />
    </>
  );
}

function Guest({ mood, shows }: { mood: Mood; shows?: FaceSaid | null }) {
  const look = shows ? SHOWN[shows] : LOOKS[mood];
  const { left, right, head } = shows ? STILL : POSTURE[mood];
  const smile = look.mouth === "smile";
  const turn = shows === "shake" || shows === "nod" ? ` cup-head-${shows}` : smile ? " cup-head-glad" : "";
  const mirror = "translate(1000 0) scale(-1 1)";
  const body = `M340 440 C342 ${340 + left} 366 ${292 + left} 456 260 L544 260 C634 ${292 + right} 658 ${340 + right} 660 440 Z`;
  return (
    <g className={`cup-guest cup-guest-${mood}`} strokeLinecap="round" strokeLinejoin="round">
      <Inked>
        <path className="cup-body" d={body} fill="var(--s-cloth)" />
      </Inked>
      <path
        className="cup-body"
        d={`M566 268 C634 ${292 + right} 658 ${340 + right} 660 440 L612 440 C616 366 604 304 566 268 Z`}
        fill="var(--s-cloth-shade)"
      />
      <g fill="none" stroke="var(--s-cloth-fold)" strokeWidth="2.5">
        <path className="cup-body" d={`M414 ${284 + left / 2} C396 304 386 330 388 350`} />
        <path className="cup-body" d={`M384 ${306 + left} C374 322 368 336 368 350`} />
        <path className="cup-body" d={`M590 ${290 + right / 2} C606 308 614 330 614 350`} />
      </g>
      <path d={NECK} fill="var(--s-skin-shade)" />
      <path d="M473 226 Q500 262 527 226 L527 208 L473 208 Z" fill="var(--s-skin-line)" opacity="0.45" />
      <path d={SASH} fill="none" stroke="var(--s-berry)" strokeWidth="24" strokeLinecap="butt" />
      <Tibeb d={SASH} size={15} color="var(--s-cloth)" />
      <path d={COLLAR} fill="var(--s-cloth)" />
      <path d="M450 258 Q504 318 548 257" fill="none" stroke="var(--s-cloth-fold)" strokeWidth="2.5" />
      <g className={`cup-head${turn}`}>
        <g className="cup-tilt" style={{ transform: head }}>
          <Inked>
            <path d={HAIR_SHAPE} fill="var(--s-hair)" />
            {HAIR.map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="12" fill="var(--s-hair)" />
            ))}
          </Inked>
          <path d={CURLS} fill="none" stroke="var(--s-hair-light)" strokeWidth="2.5" />
          <path d={EARS} fill="var(--s-skin-shade)" />
          <path
            d={FACE_SHAPE}
            fill="var(--s-skin)"
          />
          <path d={FACE_SHADE} fill="var(--s-skin-shade)" />
          <path d={CHEEK} fill="none" stroke="var(--s-skin-light)" strokeWidth="5" />
          {look.eyes === "wide" ? (
            <path d="M472 92 Q500 86 528 92 M480 100 Q500 95 520 100" fill="none" stroke="var(--s-skin-line)" strokeWidth="2.5" />
          ) : null}
          {look.mouth === "press" ? (
            <path d="M495 120 Q492 127 494 134 M505 120 Q508 127 506 134" fill="none" stroke="var(--s-skin-line)" strokeWidth="2.5" />
          ) : null}
          {smile || look.mouth === "warm" ? (
            <path d="M464 184 Q460 192 464 200 M536 184 Q540 192 536 200" fill="none" stroke="var(--s-skin-line)" strokeWidth="2.5" />
          ) : null}
          <g className={look.eyes ? `cup-gaze cup-gaze-${look.eyes}` : "cup-gaze"}>
            <g className="cup-eyes">
              <Eye />
              <g transform={mirror}>
                <Eye />
              </g>
            </g>
          </g>
          <path className="cup-brow" style={{ transform: look.move[0] }} d={look.brows[0]} fill="var(--s-hair)" />
          <g transform={mirror}>
            <path className="cup-brow" style={{ transform: look.move[1] }} d={look.brows[1]} fill="var(--s-hair)" />
          </g>
          <path d={NOSE} fill="none" stroke="var(--s-skin-line)" strokeWidth="2.5" />
          <path d={MOUTH[look.mouth]} fill={smile ? "var(--s-cloth)" : "var(--s-skin-line)"} stroke="var(--s-skin-line)" strokeWidth="2.5" />
          <path d={CHIN} fill="none" stroke="var(--s-skin-shade)" strokeWidth="2.5" />
        </g>
      </g>
      {mood === "leaving" ? null : <Hands />}
      {/* Arrows say in a still picture what the head does when it moves. */}
      {shows === "shake" ? <Arrow d="M424 252 H576 M437 241 L424 252 L437 263 M563 241 L576 252 L563 263" /> : null}
      {shows === "nod" ? <Arrow d="M595 96 V196 M584 109 L595 96 L606 109 M584 183 L595 196 L606 183" /> : null}
    </g>
  );
}

function Arrow({ d }: { d: string }) {
  return (
    <g fill="none">
      <path d={d} stroke="var(--s-hair)" strokeWidth="13" />
      <path d={d} stroke="var(--s-cloth)" strokeWidth="6" />
    </g>
  );
}

/** Resting on the table, one over the other. They say nothing: this app is about the face. */
function Hands() {
  return (
    <g>
      <path d="M420 348 C424 326 444 316 470 318 C490 319 504 326 506 336 L504 348 Z" fill="var(--s-skin-shade)" />
      <path d="M580 348 C578 326 556 312 526 312 C502 312 484 321 480 332 C478 340 482 346 490 348 Z" fill="var(--s-skin)" />
      <path d="M502 320 Q490 326 490 338 M518 318 Q506 324 505 338 M534 318 Q522 325 521 338" fill="none" stroke="var(--s-skin-line)" strokeWidth="2.5" />
      <path d="M414 350 C412 330 420 318 438 312 L448 324 C440 330 438 340 440 350 Z M590 350 C592 326 580 312 556 306 L548 318 C560 324 566 336 564 350 Z" fill="var(--s-cloth)" stroke="var(--s-cloth-fold)" strokeWidth="2.5" />
    </g>
  );
}

const BARE: Panel = [];

/** Popcorn is served with the coffee. */
function Popcorn() {
  return (
    <g aria-hidden="true">
      <Inked>
        <path d="M806 316 q-6 -12 6 -14 q0 -12 13 -10 q5 -11 16 -5 q9 -8 17 1 q12 -3 13 8 q12 1 8 13 q4 8 -4 10 L812 322 Z" fill="var(--s-cloth)" />
        <path d="M800 314 Q804 340 830 341 H862 Q888 340 892 314 Q846 325 800 314 Z" fill="var(--s-basket)" />
      </Inked>
      <path d="M820 306 q5 -6 11 -1 M838 297 q6 -5 11 1 M856 306 q5 -6 11 0 M838 312 q5 -5 10 0" fill="none" stroke="var(--s-cloth-fold)" strokeWidth="2.5" strokeLinecap="round" />
      <Tibeb d="M806 327 Q846 337 886 327" size={9} period={11} color="var(--s-berry)" />
    </g>
  );
}

function Incense() {
  return (
    <g aria-hidden="true">
      <g className="cup-smoke-height">
        <path
          className="cup-smoke"
          d="M941 296 C926 268 958 246 943 212 C930 182 960 160 946 118 C966 158 942 184 955 210 C972 246 940 268 947 296 Z"
          fill="var(--s-steam)"
        />
      </g>
      <Inked>
        <path d="M918 300 H968 Q968 320 952 325 L958 341 H928 L934 325 Q918 320 918 300 Z" fill="var(--s-clay)" />
      </Inked>
      <path d="M922 300 Q943 290 964 300 Q943 306 922 300 Z" fill="var(--s-ember)" />
      <Tibeb d="M924 312 H963" size={7} period={10} color="var(--s-clay-light)" />
    </g>
  );
}

/** The jebena, drawn around the tip of its spout, which is at 0,0. */
function Pot() {
  const handle = "M80 -34 C112 -44 134 -10 108 30";
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d={handle} fill="none" stroke="var(--s-contour)" strokeWidth="15" />
      <Inked>
        <path d="M-3 3 L7 -5 Q26 16 50 28 L36 52 Q18 28 -3 3 Z" fill="var(--s-clay)" />
        <path d="M61 -50 Q68 -72 75 -50 Z" fill="var(--s-basket)" />
        <path
          d="M50 -52 H86 Q80 -40 78 -26 Q76 -6 82 14 C106 20 117 38 114 58 C111 80 94 91 67 91 C40 91 23 80 20 58 C17 38 28 20 52 14 Q59 -6 57 -26 Q56 -40 50 -52 Z"
          fill="var(--s-clay)"
        />
      </Inked>
      <path d={handle} fill="none" stroke="var(--s-clay)" strokeWidth="9" />
      <path d="M58 -30 H77 M57 -22 H77" stroke="var(--s-clay-light)" strokeWidth="2.5" />
      <path d="M33 46 Q28 60 35 73" fill="none" stroke="var(--s-clay-light)" strokeWidth="5" />
      <Tibeb d="M27 40 Q67 52 107 40" size={9} period={11} color="var(--s-clay-light)" />
    </g>
  );
}

function CupOnTable({ x, full, now, pouring }: { x: number; full: boolean; now: boolean; pouring: boolean }) {
  return (
    <g aria-hidden="true" transform={`translate(${x} 0)`}>
      {full ? (
        <g className={pouring ? "cup-steam-poured" : undefined} fill="var(--s-steam)">
          <path className="cup-steam" d="M-3 290 C-14 274 8 262 -4 240 C12 260 -2 274 4 290 Z" />
          <path className="cup-steam cup-steam-late" d="M9 288 C4 278 16 270 9 256 C20 270 10 278 13 288 Z" />
        </g>
      ) : null}
      <Inked>
        {now ? <ellipse cy="337" rx="34" ry="7" fill="var(--s-basket)" /> : null}
        <ellipse cy="335" rx="26" ry="5" fill="var(--s-cloth-shade)" />
        <path d="M-23 298 Q-21 325 -9 334 H9 Q21 325 23 298 A23 7 0 0 0 -23 298 Z" fill="var(--s-cloth)" />
      </Inked>
      <path d="M-23 298 Q-21 325 -9 334 H9 Q21 325 23 298 A23 7 0 0 0 -23 298 Z" fill="none" stroke="var(--s-hem)" strokeWidth="2.5" />
      <path d="M11 304 Q19 303 22 300 Q20 325 9 334 H1 Q12 323 11 304 Z" fill="var(--s-cloth-shade)" />
      <Tibeb d="M-20 313 Q0 321 20 313" size={8} period={10} color="var(--s-berry)" />
      <ellipse cy="298" rx="22" ry="6.5" fill="var(--s-cloth-shade)" />
      <ellipse
        className={pouring ? "cup-fill cup-fill-poured" : "cup-fill"}
        cy="299"
        rx="19"
        ry="5"
        fill="var(--s-coffee)"
        style={{ transform: `scale(${full ? 1 : 0})` }}
      />
    </g>
  );
}

/** Light from a window on the wall. It sinks and stretches over the afternoon, and by the third cup it is gone. */
const LIGHT = [
  "M700 34 H756 L772 104 H716 Z M768 34 H824 L840 104 H784 Z M719 116 H775 L791 186 H735 Z M787 116 H843 L859 186 H803 Z",
  "M690 96 H752 L790 172 H728 Z M768 96 H830 L868 172 H806 Z M735 186 H797 L835 262 H773 Z M813 186 H875 L913 262 H851 Z",
  "M690 200 H752 L790 262 H728 Z M768 200 H830 L868 262 H806 Z M735 262 H797 L835 262 H773 Z M813 262 H875 L913 262 H851 Z",
];

/**
 * The guest, the pot, and three cups. `cup-time-…` on the section around it
 * sets the hour, and the theme sets the room.
 * `lift` is how far the face is toward the one this cup needs, from 0 to 1.
 * The pot rises with it. `pouring` starts the pour for the current cup. A pour
 * that has started runs to its end, even when the story has already gone on.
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
  const [asked, setAsked] = useState(false);
  const [pour, setPour] = useState({ at: -1, id: 0 });
  if (pouring !== asked) {
    setAsked(pouring);
    if (pouring) setPour({ at: story.index, id: pour.id + 1 });
  }
  // Starting over empties the cups, and that ends the pour too.
  const pourAt = story.served[pour.at] ? pour.at : -1;
  const pourX = cupX(pourAt < 0 ? story.index : pourAt);
  const served = story.served.filter(Boolean).length;
  const label = `Drawing. Your guest ${shows ? `shows a ${FACE_NAME[shows]}` : MOOD_WORDS[mood]}. ${served} of 3 cups served.`;
  const potStyle = {
    "--pour-x": `${pourX}px`,
    transform: `translate(280px, ${248 - rise * 30}px) rotate(${-rise * 12}deg) scale(1)`,
  } as CSSProperties;
  return (
    <svg viewBox="-500 0 2000 400" preserveAspectRatio="xMidYMax slice" role="img" aria-label={label} className={pourAt < 0 ? "cup-scene" : "cup-scene cup-scene-pours"}>
      <defs>
        <radialGradient id="cup-fire">
          <stop offset="0" stopColor="var(--s-fire)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--s-fire)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect className="cup-air" x="-600" y="-300" width="2200" height="700" fill="var(--s-wall)" />
      <path className="cup-air cup-window" d={LIGHT[story.index]} fill="var(--s-light)" />
      <rect className="cup-air" x="-600" y="262" width="2200" height="80" fill="var(--s-wall-low)" />
      <ellipse className="cup-air cup-firelight" cx="720" cy="320" rx="520" ry="250" fill="url(#cup-fire)" />
      <Basket />
      <Guest mood={mood} shows={shows} />
      <rect x="-600" y="337" width="2200" height="100" fill="var(--s-wood)" />
      <path d="M-600 337 H1600" stroke="var(--s-contour)" strokeWidth="3" />
      <Tibeb d="M-600 370 H1600" size={14} period={20} color="var(--s-wood-light)" />
      <rect x="20" y="342" width="960" height="54" fill="var(--s-cloth)" />
      <path d="M22.5 396 H980" stroke="var(--s-cloth)" strokeWidth="9" strokeDasharray="2.5 5" />
      <path d="M33 346 V392 M39 346 V392 M961 346 V392 M967 346 V392" stroke="var(--s-cloth-fold)" strokeWidth="2.5" strokeDasharray="4 3" />
      <g transform="translate(50 344.5) scale(5 2.85)">
        {CUPS.map((cup, at) => (
          <ClothPanel key={cup.id} panel={cloth[at] ?? BARE} at={at} />
        ))}
      </g>
      <Incense />
      <Popcorn />
      <Inked>
        <path d="M542 336 H746 L740 343 H548 Z" fill="var(--s-wood-light)" />
        <ellipse cx="347" cy="339" rx="42" ry="5" fill="var(--s-basket)" />
      </Inked>
      {story.served[1] ? (
        <g aria-hidden="true">
          <Inked>
            <path d="M398 308 Q394 340 414 341 H440 Q460 340 456 308 Z" fill="var(--s-basket)" />
            <ellipse cx="427" cy="307" rx="29" ry="7" fill="var(--s-cloth)" />
          </Inked>
          <Tibeb d="M401 326 Q427 333 453 326" size={9} period={11} color="var(--s-berry)" />
        </g>
      ) : null}
      {CUPS.map((cup, at) => {
        const now = !story.over && at === story.index;
        return <CupOnTable key={cup.id} x={cupX(at)} full={story.served[at]} now={now} pouring={at === pourAt} />;
      })}
      {pourAt >= 0 ? (
        <path
          key={`stream-${pour.id}`}
          className="cup-stream"
          aria-hidden="true"
          d={`M${pourX - 3.5} 238 Q${pourX + 1} 268 ${pourX - 2} 299 H${pourX + 2} Q${pourX + 4} 268 ${pourX + 3.5} 238 Z`}
          fill="var(--s-coffee)"
        />
      ) : null}
      <g
        key={`pot-${pourAt < 0 ? 0 : pour.id}`}
        aria-hidden="true"
        className={pourAt < 0 ? "cup-pot" : "cup-pot cup-pot-pours"}
        style={potStyle}
        onAnimationEnd={() => setPour({ at: -1, id: pour.id })}
      >
        <Pot />
      </g>
    </svg>
  );
}

/** The guest alone, showing one face. */
export function FacePortrait({ face, className = "" }: { face: FaceSaid; className?: string }) {
  return (
    <svg viewBox="385 14 230 256" role="img" aria-label={`Drawing of a face: ${FACE_NAME[face]}.`} className={`cup-colors face-portrait ${className}`}>
      <rect x="385" y="14" width="230" height="256" fill="var(--s-wall)" />
      <Basket />
      <Guest mood="waiting" shows={face} />
    </svg>
  );
}

/** The guest's head, cropped close and quiet, for a button or a list that already names the face. */
export function FaceTile({ face }: { face: FaceSaid }) {
  return (
    <svg viewBox="388 26 226 240" aria-hidden="true" className="face-tile">
      <Guest mood="waiting" shows={face} />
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

/** "Baraka በረካ, third, the blessing": the name never stands without what it means. */
function CupName({ cup }: { cup: Cup }) {
  return (
    <>
      {cup.name}{" "}
      <span lang="am" style={{ fontFamily: ETHIOPIC_FONT }}>
        {cup.amharic}
      </span>
      , {cup.round}
    </>
  );
}

/**
 * What the three cups are and why they are here. It hangs on the empty wall
 * until a camera picture needs the place. A phone shows it under the buttons.
 */
export function CupRounds({ at, place }: { at?: number; place: "wall" | "below" }) {
  if (place === "below") return <RoundPanels at={at} />;
  return (
    <div className={`cup-rounds cup-rounds-${place}`}>
      <p className="cup-ceremony">{CEREMONY_LINE}</p>
      <p>{ROUNDS_TITLE}</p>
      <ol>
        {CUPS.map((cup, index) => (
          <li key={cup.id} aria-current={index === at ? "step" : undefined}>
            <FaceIcon face={cup.wants} />
            <span>
              <strong>
                <CupName cup={cup} />
              </strong>
              <span>{cup.rule}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The three rounds as three walls, each in the light of its own hour, with the guest showing the face it needs. */
function RoundPanels({ at }: { at?: number }) {
  return (
    <div className="cup-rounds-below">
      <p className="cup-ceremony">{CEREMONY_LINE}</p>
      <p className="cup-quote">{ROUNDS_TITLE}</p>
      <ol className="round-panels">
        {CUPS.map((cup, index) => (
          <li key={cup.id} className={`cup-colors cup-time-${index}`} aria-current={index === at ? "step" : undefined}>
            <FaceTile face={cup.wants} />
            <div>
              <p className="round-name">
                {cup.name}{" "}
                <span lang="am" style={{ fontFamily: ETHIOPIC_FONT }}>
                  {cup.amharic}
                </span>
              </p>
              <p className="round-order">{cup.round[0].toUpperCase() + cup.round.slice(1)}</p>
              <p className="round-rule">{cup.rule}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** `withLine` is false where the line to sign stands beside the camera picture. */
export function CupHeading({ story, withLine = true }: { story: Story; withLine?: boolean }) {
  const cup = CUPS[story.index];
  return (
    <div key={cup.id} className="cup-news">
      <h2 className="text-base text-accent">
        <CupName cup={cup} />
      </h2>
      <p className="cup-goal mt-2 text-lg font-semibold leading-snug text-ink">{cup.goal}</p>
      {withLine ? (
        <p className="cup-line">
          <span className="sr-only">Sign: </span>
          {cup.line}
        </p>
      ) : null}
    </div>
  );
}

/** The last line says in words what the pour, the clink and the two low notes say in sound. */
export function GuestReply({ story, reaction }: { story: Story; reaction: Reaction }) {
  return (
    <div key={reaction.guest} className="cup-news">
      <p className="cup-quote">“{reaction.guest}”</p>
      {twoMeanings(story) ? null : (
        <p className="mt-2 text-sm leading-snug text-muted">
          Your guest understood: <span className="inline-block font-semibold text-ink">{reaction.heard}</span>
        </p>
      )}
      <p className="mt-1 text-sm font-semibold text-accent">{cupCue(story)}</p>
    </div>
  );
}

/** The point of the scene in two rows: the signs stayed the same and the meaning did not. */
export function SameSigns({ story }: { story: Story }) {
  const pair = twoMeanings(story);
  if (!pair) return null;
  return (
    <div className="cup-pair">
      <p>
        Same line, <strong>{pair.line}</strong><span className="pair-faces">, two faces</span>:
      </p>
      <dl>
        {pair.rows.map((row) => (
          <div key={row.face}>
            <dt>{row.untried ? `With a ${FACE_NAME[row.face]}` : FACE_NAME[row.face][0].toUpperCase() + FACE_NAME[row.face].slice(1)}</dt>
            <dd>{row.heard}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Every task and every answer of all three cups, laid over each other and never
 * shown. They hold the height of the longest one, so no answer moves the buttons.
 */
export function AnswerRoom() {
  return (
    <>
      {CUPS.map((cup, index) => (
        <div key={cup.id} className="answer-room" aria-hidden="true">
          <CupHeading story={{ ...startStory(), index }} />
        </div>
      ))}
      {ANSWERS.map(({ story, reaction }) => (
        <div key={`${story.index} ${story.said[story.index].join(" ")}`} className="answer-room" aria-hidden="true">
          <GuestReply story={story} reaction={reaction} />
          <SameSigns story={story} />
        </div>
      ))}
    </>
  );
}

/** The same for the line under the table. */
export function WhyRoom() {
  return CUPS.flatMap((cup) =>
    CUP_FACES.map((face) => (
      <span key={`${cup.id} ${face}`} className="why-room" aria-hidden="true">
        {cup.reactions[face].why}
      </span>
    )),
  );
}

export function CupEnding({ story }: { story: Story }) {
  return <h2 className="cup-quote">{endingLine(story)}</h2>;
}

/** Everything the scene has to say about its limits, once. `children` is what only this version needs. */
export function CupNote({ children }: { children: ReactNode }) {
  return (
    <p className="mt-6 max-w-4xl text-sm leading-snug text-muted">
      {children} {CUPS_NOTE}
    </p>
  );
}
