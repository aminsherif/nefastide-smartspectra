import { FACES, FACE_NAME, type FaceSaid } from "@/cups/story.mjs";
import { FacePortrait } from "./cup-scene";

const MEANS: Record<FaceSaid, string> = {
  neutral: "makes a statement",
  up: "asks a yes or no question",
  lowered: "goes with where and what",
  shake: "says no",
  nod: "says yes",
};

/** The five faces, acted out, so a screen that waits for the camera already teaches something. */
export function FaceGuide({ title, note, lines }: { title: string; note: string; lines?: Record<FaceSaid, string> }) {
  return (
    <section>
      <h2 className="cup-quote">{title}</h2>
      <p className="mt-1 text-base text-muted">{note}</p>
      <ul className="face-guide">
        {FACES.map((face) => (
          <li key={face}>
            <FacePortrait face={face} />
            <p className="mt-2 text-base font-semibold leading-tight text-ink">
              {FACE_NAME[face][0].toUpperCase() + FACE_NAME[face].slice(1)}
            </p>
            <p className="text-sm leading-snug text-muted">{MEANS[face]}</p>
            {lines ? <p className="face-side-line">{lines[face]}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
