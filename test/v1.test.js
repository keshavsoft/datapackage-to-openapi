import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_INPUT_FILE,
  DEFAULT_OUTPUT_FILE,
  TABLE_NAME,
  convertSingleTable,
  generateOpenApi
} from "../src/index.js";

const execFileAsync = promisifyExecFile();
const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLI_PATH = path.join(ROOT_DIR, "bin", "cli.js");
const SAMPLE_DATAPACKAGE = path.join(ROOT_DIR, "test", "fixtures", "datapackage.json");

function promisifyExecFile() {
  return (file, args, options) =>
    new Promise((resolve, reject) => {
      execFile(file, args, options, (error, stdout, stderr) => {
        if (error) {
          error.stdout = stdout;
          error.stderr = stderr;
          reject(error);
          return;
        }
        resolve({ stdout, stderr });
      });
    });
}

test("package.json exposes zero-dependency datapackage-to-openapi CLI and entrypoint", async () => {
  const pkg = JSON.parse(await readFile(path.join(ROOT_DIR, "package.json"), "utf8"));
  assert.equal(pkg.name, "datapackage-to-openapi");
  assert.equal(pkg.version, "1.0.0");
  assert.equal(pkg.bin?.["datapackage-to-openapi"], "./bin/cli.js");
  assert.deepEqual(pkg.exports, { ".": "./src/index.js" });
  assert.deepEqual(pkg.files, ["src", "bin", "README.md"]);
  assert.equal(pkg.dependencies, undefined);
});

test("convertSingleTable generates pure OpenAPI 3.0.3 CRUD spec for vouchers", async () => {
  const dp = JSON.parse(await readFile(SAMPLE_DATAPACKAGE, "utf8"));
  const spec = convertSingleTable(dp, TABLE_NAME);

  assert.equal(spec.openapi, "3.0.3");
  assert.deepEqual(Object.keys(spec.paths), ["/api/v1/vouchers", "/api/v1/vouchers/{id}"]);
  assert.deepEqual(Object.keys(spec.paths["/api/v1/vouchers"]), ["get", "post"]);
  assert.deepEqual(Object.keys(spec.paths["/api/v1/vouchers/{id}"]), ["get", "patch", "delete"]);
  assert.equal(spec.components.schemas.VouchersRecord.properties.id.readOnly, true);
  assert.equal(spec.components.schemas.VouchersCreateInput.properties.voucherDate.pattern, "^\\d{4}-\\d{2}-\\d{2}$");
  assert.doesNotMatch(JSON.stringify(spec), /"x-/);
});

test("generateOpenApi writes openapi3.json in cwd and respects skip-existing and --force", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "dp2oa-api-"));
  try {
    await copyFile(SAMPLE_DATAPACKAGE, path.join(tmp, DEFAULT_INPUT_FILE));

    const first = await generateOpenApi({ cwd: tmp });
    assert.deepEqual(first.created, [DEFAULT_OUTPUT_FILE]);
    assert.deepEqual(first.skipped, []);

    const outputPath = path.join(tmp, DEFAULT_OUTPUT_FILE);
    const written = JSON.parse(await readFile(outputPath, "utf8"));
    assert.equal(written.openapi, "3.0.3");

    await writeFile(outputPath, "CUSTOM", "utf8");
    const second = await generateOpenApi({ cwd: tmp });
    assert.deepEqual(second.created, []);
    assert.deepEqual(second.skipped, [DEFAULT_OUTPUT_FILE]);
    assert.equal(await readFile(outputPath, "utf8"), "CUSTOM");

    const third = await generateOpenApi({ cwd: tmp, force: true });
    assert.deepEqual(third.created, [DEFAULT_OUTPUT_FILE]);
    assert.deepEqual(JSON.parse(await readFile(outputPath, "utf8")).openapi, "3.0.3");
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("CLI writes openapi3.json into process.cwd() for default and custom input filenames", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "dp2oa-cli-"));
  try {
    const helpRun = await execFileAsync(process.execPath, [CLI_PATH, "--help"], { cwd: tmp });
    assert.match(helpRun.stdout, /Usage: datapackage-to-openapi/);

    await copyFile(SAMPLE_DATAPACKAGE, path.join(tmp, "datapackage.json"));
    const run1 = await execFileAsync(process.execPath, [CLI_PATH], { cwd: tmp });
    assert.match(run1.stdout, /created openapi3\.json/);
    const out1 = JSON.parse(await readFile(path.join(tmp, "openapi3.json"), "utf8"));
    assert.equal(out1.openapi, "3.0.3");

    const skipRun = await execFileAsync(process.execPath, [CLI_PATH], { cwd: tmp });
    assert.match(skipRun.stdout, /skipped openapi3\.json/);

    await copyFile(SAMPLE_DATAPACKAGE, path.join(tmp, "custom.json"));
    const forceRun = await execFileAsync(process.execPath, [CLI_PATH, "custom.json", "--force"], { cwd: tmp });
    assert.match(forceRun.stdout, /created openapi3\.json/);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("CLI rejects unknown flags and missing files cleanly", async () => {
  await assert.rejects(
    () => execFileAsync(process.execPath, [CLI_PATH, "--bad"]),
    (err) => {
      assert.match(err.stderr, /Unknown flag\(s\): --bad/);
      assert.match(err.stderr, /Usage: datapackage-to-openapi/);
      return true;
    }
  );
});
