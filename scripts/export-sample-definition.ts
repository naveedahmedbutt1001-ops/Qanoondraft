/** Prints the Special POA sample as builder JSON (used by database tests). */
import { specialPoaSample } from "../src/lib/engine/samples/power-of-attorney";
process.stdout.write(JSON.stringify({ ...specialPoaSample, isPlaceholder: false }));
