import {readFile,writeFile} from "node:fs/promises";
import {createFixedPitchRange} from "../src/fixed-pitch-range.mjs";
const dest=new URL("../src/fixed-pitch-preset.mjs",import.meta.url);
const result="// Generated from fixed-pitch-range.mjs by node scripts/fixed-pitch-preset.mjs.\nexport const windowThreshold = 64;\nconst overscan = 7;\nexport "+createFixedPitchRange(64,7).toString()+"\n";
if(process.argv.includes("--check")){if(await readFile(dest,"utf8")!==result)throw Error("Stale generated default geometry");}
else await writeFile(dest,result);
