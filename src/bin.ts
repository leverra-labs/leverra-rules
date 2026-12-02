#!/usr/bin/env node
import { run } from "./cli.js";

try {
  process.stdout.write(`${run(process.argv.slice(2))}\n`);
} catch (e) {
  process.stderr.write(`leverra-rules: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
}
