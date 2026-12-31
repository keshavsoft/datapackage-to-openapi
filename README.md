# datapackage-to-openapi

Zero-dependency CLI and library that converts a single named resource from `./datapackage.json` into a standard OpenAPI 3.0.3 `./openapi3.json` file.

## `npx` Usage

No flags — pass a single resource `<name>`:

```bash
# Show usage
npx datapackage-to-openapi

# Reads ./datapackage.json, finds resource "vouchers", writes ./openapi3.json
npx datapackage-to-openapi vouchers

# Works for any resource name in resources[]
npx datapackage-to-openapi voucherLines
```

Checks performed in order:
1. If `./openapi3.json` already exists, stops and asks you to delete it first.
2. If `./datapackage.json` is missing or invalid JSON, prints a clear error.
3. Uses `resources.find(item => item.name === name)` — if not found, lists the available resource names.
4. Validates `schema.fields` and writes `./openapi3.json`.

## Programmatic API

`package.json` exports `"."`, and `src/index.js` re-exports the highest version (`./v2/index.js`):

```js
import { convertResource, generateOpenApi } from "datapackage-to-openapi";

// Pure conversion in memory
const openapi = convertResource(datapackage, "vouchers");

// Read ./datapackage.json and write ./openapi3.json in cwd
const result = await generateOpenApi({
  resourceName: "vouchers",
  cwd: process.cwd()
});
console.log(result.created, result.skipped);
```

## Layout

```text
├── bin/
│   └── cli.js          # npx datapackage-to-openapi <name>
├── src/
│   ├── index.js        # Re-exports highest version (./v2/index.js)
│   ├── v1/             # Previous version (kept untouched)
│   └── v2/
│       └── index.js    # Public API (convertResource, generateOpenApi, HELP_TEXT)
└── test/
    ├── fixtures/
    │   └── datapackage.json
    ├── v1.test.js      # Previous version tests
    └── v2.test.js      # v2 checks for package, validation, API, and CLI
```

Only `src`, `bin`, and `README.md` are included in the published package (`package.json` `"files"`).

## Tests

```bash
npm test
```

## License

MIT — KeshavSoft
