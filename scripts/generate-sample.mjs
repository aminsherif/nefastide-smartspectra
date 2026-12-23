import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SAMPLE_SEED, generateSample } from "../src/judge/generate.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const sample = generateSample(SAMPLE_SEED);
const file = join(root, "src/judge/sample-data.json");
writeFileSync(file, `${JSON.stringify(sample)}\n`);
console.log(`wrote ${file} (${sample.frames.length} frames, ${sample.sections.at(-1)?.endMs ?? 0} ms)`);
