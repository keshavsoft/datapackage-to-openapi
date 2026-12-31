#!/usr/bin/env node
import { DEFAULT_INPUT_FILE, HELP_TEXT, generateOpenApi } from "../src/index.js";

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "help" || args.includes("-h") || args.includes("--help")) {
    console.log(HELP_TEXT);
    return;
  }

  const force = args.includes("--force");
  const unknownFlags = args.filter((arg) => arg.startsWith("-") && arg !== "--force");
  if (unknownFlags.length > 0) {
    throw new Error(`Unknown flag(s): ${unknownFlags.join(", ")}`);
  }

  const positional = args.filter((arg) => !arg.startsWith("-"));
  if (positional.length > 1) {
    throw new Error(`Too many arguments: ${positional.join(", ")}`);
  }

  const inputFile = positional[0] || DEFAULT_INPUT_FILE;
  const result = await generateOpenApi({ inputFile, cwd: process.cwd(), force });

  for (const file of result.created) console.log(`created ${file}`);
  for (const file of result.skipped) console.log(`skipped ${file} (use --force to overwrite)`);
}

main().catch((error) => {
  console.error(`Error: ${error.message}\n`);
  console.error(HELP_TEXT);
  process.exitCode = 1;
});
