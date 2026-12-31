# datapackage-to-openapi

Zero-dependency CLI and library that reads `./datapackage.json`, finds a single named resource in `resources[]`, and writes a pure standard **OpenAPI 3.0.3** `./openapi3.json` file.

[![version](https://img.shields.io/badge/version-1.2.1-0969da)](./package.json) [![npm version](https://img.shields.io/npm/v/datapackage-to-openapi)](https://www.npmjs.com/package/datapackage-to-openapi) [![Node >=20](https://img.shields.io/badge/node-%3E%3D20-339933)](https://nodejs.org) [![GitHub Pages Docs](https://img.shields.io/badge/docs-GitHub%20Pages-0969da)](https://keshavsoft.github.io/datapackage-to-openapi/) [![Zero Dependencies](https://img.shields.io/badge/dependencies-0-198754)](./package.json) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](./package.json)

**[Docs (GitHub Pages)](https://keshavsoft.github.io/datapackage-to-openapi/)** · **[npm](https://www.npmjs.com/package/datapackage-to-openapi)** · **[GitHub](https://github.com/keshavsoft/datapackage-to-openapi)** · **[Issues](https://github.com/keshavsoft/datapackage-to-openapi/issues)**

---

## The KeshavSoft Data-to-App Pipeline

Start with one `datapackage.json` and run two tiny zero-flag commands, then mount the generated contract with `openapi-simple`:

```text
datapackage.json  (single source of truth)
  ├── npx datapackage-to-openapi <name>  →  ./openapi3.json
  └── npx html-create <name>             →  ./public/
                                              └── served with openapi-simple
```

| Package | Role | Docs | npm | GitHub |
| :--- | :--- | :--- | :--- | :--- |
| **`datapackage-to-openapi`** *(this repo)* | `datapackage.json` + `<name>` → `openapi3.json` | [GitHub Pages](https://keshavsoft.github.io/datapackage-to-openapi/) | [npm](https://www.npmjs.com/package/datapackage-to-openapi) | [Repo](https://github.com/keshavsoft/datapackage-to-openapi) |
| **`html-create`** | `datapackage.json` + `<name>` → `public/` CRUD UI | [GitHub Pages](https://keshavsoft.github.io/html-create/) | [npm](https://www.npmjs.com/package/html-create) | [Repo](https://github.com/keshavsoft/html-create) |
| **`openapi-simple`** | Serves `openapi3.json` as validated JSON-file CRUD API | [GitHub Pages](https://keshavsoft.github.io/openapi-simple/) | [npm](https://www.npmjs.com/package/openapi-simple) | [Repo](https://github.com/keshavsoft/openapi-simple) |
| **`json-to-html-zero`** | Zero-dependency HTML-as-JSON compiler used by `html-create` | [GitHub Pages](https://keshavsoft.github.io/json-to-html-zero/) | [npm](https://www.npmjs.com/package/json-to-html-zero) | [Repo](https://github.com/keshavsoft/json-to-html-zero) |

---

## `npx` Usage

No flags — pass a single resource `<name>`:

```bash
# Show usage and checks
npx datapackage-to-openapi

# Read ./datapackage.json, find resource "vouchers", write ./openapi3.json
npx datapackage-to-openapi vouchers

# Works for any resource name in resources[]
npx datapackage-to-openapi voucherLines
```

### Checks Performed (in order)

1. **Output check first:** if `./openapi3.json` already exists, stops and asks you to delete it first (`exit 1`).
2. **Input check:** if `./datapackage.json` is missing or invalid JSON, prints a clear one-line error.
3. **Single-resource lookup:** uses `resources.find(item => item?.name === name)` — if not found, lists the available resource names.
4. **Schema generation:** validates non-empty `schema.fields`, generates pure OpenAPI 3.0.3 (zero `x-*` extensions), and writes `./openapi3.json`.

---

## Generated Routes & Field Mapping

For any resource `<name>`, `datapackage-to-openapi` emits:

- `GET /api/v1/<name>` (`list_<name>`) — list records (`200`)
- `POST /api/v1/<name>` (`create_<name>`) — create record (`201`, `400`)
- `GET /api/v1/<name>/{id}` (`get_<name>`) — read one record (`200`, `404`)
- `PATCH /api/v1/<name>/{id}` (`update_<name>`) — partial update (`200`, `400`, `404`)
- `DELETE /api/v1/<name>/{id}` (`delete_<name>`) — delete one record (`204`, `404`)

| Table Schema `type` | OpenAPI 3.0.3 schema |
| :--- | :--- |
| `string` | `{ "type": "string" }` *(+ `minLength` if set)* |
| `date` | `{ "type": "string", "format": "date", "pattern": "^\\d{4}-\\d{2}-\\d{2}$" }` |
| `number` | `{ "type": "number" }` |
| `integer` | `{ "type": "integer" }` |
| `boolean` | `{ "type": "boolean" }` |

Primary-key fields are marked `readOnly: true` on `<Name>Record` and excluded from `<Name>CreateInput` and `<Name>UpdateInput`.

---

## Programmatic API

Requires Node.js `>=20` and ESM (`"type": "module"`). `package.json` exports `"."`, and `src/index.js` re-exports `./v2/index.js`:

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

---

## Package Layout

```text
datapackage-to-openapi/
├── bin/
│   └── cli.js                  # npx datapackage-to-openapi <name>
├── docs/
│   └── index.html              # GitHub Pages documentation site
├── src/
│   ├── index.js                # Re-exports highest version (./v2/index.js)
│   ├── v1/                     # Previous version (kept untouched)
│   └── v2/
│       └── index.js            # Public API (convertResource, generateOpenApi, HELP_TEXT)
└── test/
    ├── fixtures/
    │   └── datapackage.json
    ├── v1.test.js              # Previous version tests
    └── v2.test.js              # v2 checks for package, validation, API, and CLI
```

Only `src`, `bin`, and `README.md` are included in the published npm tarball (`package.json` `"files"`).

---

## Tests

```bash
npm test
```

## License

MIT — [KeshavSoft](https://github.com/keshavsoft)
