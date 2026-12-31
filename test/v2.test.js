import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  DEFAULT_INPUT_FILE,
  DEFAULT_OUTPUT_FILE,
  HELP_TEXT,
  convertResource,
  generateOpenApi
} from "../src/index.js";

const execFileAsync = promisify(execFile);
const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLI_PATH = path.join(ROOT_DIR, "bin", "cli.js");
const SAMPLE_DATAPACKAGE = path.join(ROOT_DIR, "test", "fixtures", "datapackage.json");

test("package.json exposes zero-dependency v2 CLI and entrypoint", async () => {
  const pkg = JSON.parse(await readFile(path.join(ROOT_DIR, "package.json"), "utf8"));
  assert.equal(pkg.name, "datapackage-to-openapi");
  assert.equal(pkg.version, "1.2.1");
  assert.equal(pkg.bin?.["datapackage-to-openapi"], "./bin/cli.js");
  assert.deepEqual(pkg.exports, { ".": "./src/index.js" });
  assert.deepEqual(pkg.files, ["src", "bin", "README.md"]);
  assert.equal(pkg.dependencies, undefined);
});

test("convertResource builds pure OpenAPI 3.0.3 for any named resource", async () => {
  const dp = JSON.parse(await readFile(SAMPLE_DATAPACKAGE, "utf8"));

  const vouchers = convertResource(dp, "vouchers");
  assert.equal(vouchers.openapi, "3.0.3");
  assert.deepEqual(Object.keys(vouchers.paths), ["/api/v1/vouchers", "/api/v1/vouchers/{id}"]);
  assert.equal(vouchers.components.schemas.VouchersRecord.properties.id.readOnly, true);
  assert.equal(vouchers.components.schemas.VouchersCreateInput.properties.voucherDate.pattern, "^\\d{4}-\\d{2}-\\d{2}$");
  assert.doesNotMatch(JSON.stringify(vouchers), /"x-/);

  const lines = convertResource(dp, "voucherLines");
  assert.equal(lines.openapi, "3.0.3");
  assert.deepEqual(Object.keys(lines.paths), ["/api/v1/voucherLines", "/api/v1/voucherLines/{id}"]);
  assert.equal(lines.components.schemas.VoucherLinesCreateInput.properties.amount.type, "number");
  assert.doesNotMatch(JSON.stringify(lines), /"x-/);
});

test("convertResource validates datapackage structure and lists available names", async () => {
  const dp = JSON.parse(await readFile(SAMPLE_DATAPACKAGE, "utf8"));

  assert.throws(() => convertResource(dp, ""), /Missing resource <name>/);
  assert.throws(() => convertResource([], "vouchers"), /must be a JSON object/);
  assert.throws(() => convertResource({ resources: [] }, "vouchers"), /non-empty resources array/);
  assert.throws(
    () => convertResource(dp, "missing"),
    /Resource "missing" not found.*Available: vouchers, voucherLines/
  );
  assert.throws(
    () => convertResource({ resources: [{ name: "empty", schema: { fields: [] } }] }, "empty"),
    /non-empty schema\.fields array/
  );
  assert.throws(
    () => convertResource({ resources: [{ name: "bad", schema: { fields: [{ name: "x", type: "object" }] } }] }, "bad"),
    /Unsupported Table Schema field type "object" on "x"/
  );
});

test("generateOpenApi checks output first, then missing file, then invalid JSON, then writes", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "dp2oa-v2-api-"));
  try {
    await assert.rejects(
      () => generateOpenApi({ resourceName: "vouchers", cwd: tmp }),
      /datapackage\.json not found in this folder/
    );

    const outputPath = path.join(tmp, DEFAULT_OUTPUT_FILE);
    await writeFile(outputPath, "EXISTING", "utf8");
    const skipped = await generateOpenApi({ resourceName: "vouchers", cwd: tmp });
    assert.deepEqual(skipped.created, []);
    assert.deepEqual(skipped.skipped, [DEFAULT_OUTPUT_FILE]);
    assert.equal(await readFile(outputPath, "utf8"), "EXISTING");

    await rm(outputPath);
    await writeFile(path.join(tmp, DEFAULT_INPUT_FILE), "{bad json", "utf8");
    await assert.rejects(
      () => generateOpenApi({ resourceName: "vouchers", cwd: tmp }),
      /datapackage\.json is not valid JSON/
    );

    await copyFile(SAMPLE_DATAPACKAGE, path.join(tmp, DEFAULT_INPUT_FILE));
    const created = await generateOpenApi({ resourceName: "voucherLines", cwd: tmp });
    assert.deepEqual(created.created, [DEFAULT_OUTPUT_FILE]);
    assert.deepEqual(created.skipped, []);
    const spec = JSON.parse(await readFile(outputPath, "utf8"));
    assert.deepEqual(Object.keys(spec.paths), ["/api/v1/voucherLines", "/api/v1/voucherLines/{id}"]);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("CLI accepts zero flags and a single <name> argument", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "dp2oa-v2-cli-"));
  try {
    const noArgs = await execFileAsync(process.execPath, [CLI_PATH], { cwd: tmp });
    assert.equal(noArgs.stdout.trim(), HELP_TEXT);

    await assert.rejects(
      () => execFileAsync(process.execPath, [CLI_PATH, "a", "b"], { cwd: tmp }),
      (err) => {
        assert.match(err.stderr, /Expected exactly one argument: <name>/);
        return true;
      }
    );

    await assert.rejects(
      () => execFileAsync(process.execPath, [CLI_PATH, "--force"], { cwd: tmp }),
      (err) => {
        assert.match(err.stderr, /Flags are not supported/);
        return true;
      }
    );

    await assert.rejects(
      () => execFileAsync(process.execPath, [CLI_PATH, "vouchers"], { cwd: tmp }),
      (err) => {
        assert.match(err.stderr, /datapackage\.json not found in this folder/);
        return true;
      }
    );

    await copyFile(SAMPLE_DATAPACKAGE, path.join(tmp, DEFAULT_INPUT_FILE));
    await assert.rejects(
      () => execFileAsync(process.execPath, [CLI_PATH, "nope"], { cwd: tmp }),
      (err) => {
        assert.match(err.stderr, /Resource "nope" not found.*Available: vouchers, voucherLines/);
        return true;
      }
    );

    const run = await execFileAsync(process.execPath, [CLI_PATH, "vouchers"], { cwd: tmp });
    assert.match(run.stdout, /created openapi3\.json/);
    const written = JSON.parse(await readFile(path.join(tmp, DEFAULT_OUTPUT_FILE), "utf8"));
    assert.deepEqual(Object.keys(written.paths), ["/api/v1/vouchers", "/api/v1/vouchers/{id}"]);

    await assert.rejects(
      () => execFileAsync(process.execPath, [CLI_PATH, "voucherLines"], { cwd: tmp }),
      (err) => {
        assert.match(err.stderr, /openapi3\.json already exists\. Delete it first\./);
        return true;
      }
    );
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});
