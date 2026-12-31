# datapackage-to-openapi

Zero-dependency CLI and library that converts a Frictionless Data Package (`datapackage.json`) into a pure standard OpenAPI 3.0.3 file (`openapi3.json`) in `process.cwd()`.

`v1` intentionally covers the single **`vouchers`** table to keep the contract small and clear.

## `npx` Usage

```bash
# Reads ./datapackage.json and writes ./openapi3.json
npx datapackage-to-openapi

# Reads a custom filename and writes ./openapi3.json
npx datapackage-to-openapi my-package.json

# Overwrite an existing openapi3.json
npx datapackage-to-openapi --force

# Show help
npx datapackage-to-openapi --help
```

Existing `openapi3.json` files are **skipped** by default unless `--force` is passed.

## Programmatic API

`package.json` exports `"."`, and `src/index.js` re-exports the highest version (`./v1/index.js`):

```js
import { convertSingleTable, generateOpenApi } from "datapackage-to-openapi";

// Pure conversion in memory
const openapi = convertSingleTable(datapackage);

// Read datapackage.json and write openapi3.json into cwd
const result = await generateOpenApi({
  inputFile: "datapackage.json",
  outputFile: "openapi3.json",
  cwd: process.cwd(),
  force: false
});
console.log(result.created, result.skipped);
```

## Package Layout

```text
├── bin/
│   └── cli.js          # npx datapackage-to-openapi entrypoint
├── src/
│   ├── index.js        # Re-exports highest version (./v1/index.js)
│   └── v1/
│       └── index.js    # Public API (convertSingleTable, generateOpenApi, HELP_TEXT)
└── test/
    └── v1.test.js      # node:test checks for package, API, and CLI
```

Only `src`, `bin`, and `README.md` are included in the published package (`package.json` `"files"`).

## Tests

```bash
npm test
```

## License

MIT — KeshavSoft
# datapackage-to-openapi
