import assert from "node:assert/strict";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "../openapi-simple/src/index.js";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const OPENAPI_PATH = path.join(DIR, "openapi3.generated.json");
const SEED_FILE = path.join(DIR, "vouchers.json");

async function request(baseUrl, method, urlPath, body) {
  const headers = {};
  let payload;
  if (body !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, { method, headers, body: payload });
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  return { status: res.status, data };
}

const tmpDir = await mkdtemp(path.join(os.tmpdir(), "vouchers-bridge-"));
let server;

try {
  const dataFile = path.join(tmpDir, "vouchers.json");
  await copyFile(SEED_FILE, dataFile);

  const { handleRequest, routes } = await createApp({
    dataRoot: tmpDir,
    openapiPath: OPENAPI_PATH,
    strict: true
  });

  console.log("Registered routes:");
  for (const r of routes) {
    console.log(`  ${r.method.padEnd(6)} ${r.path} -> ${r.operationId} (resource: ${r.resourceName})`);
  }

  server = http.createServer(handleRequest);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  // 1. Served OpenAPI spec
  const specRes = await request(baseUrl, "GET", "/openapi3.json");
  assert.equal(specRes.status, 200);
  assert.equal(specRes.data.openapi, "3.0.3");
  console.log("PASS GET /openapi3.json -> 200");

  // 2. Read all (seeded)
  const list1 = await request(baseUrl, "GET", "/api/v1/vouchers");
  assert.equal(list1.status, 200);
  assert.equal(list1.data.length, 1);
  assert.equal(list1.data[0].id, "vch_1");
  console.log("PASS GET /api/v1/vouchers -> 200", list1.data);

  // 3. Read one (seeded)
  const get1 = await request(baseUrl, "GET", "/api/v1/vouchers/vch_1");
  assert.equal(get1.status, 200);
  assert.equal(get1.data.voucherNumber, "VCH-001");
  console.log("PASS GET /api/v1/vouchers/vch_1 -> 200");

  // 4. Read missing
  const getMissing = await request(baseUrl, "GET", "/api/v1/vouchers/missing-id");
  assert.equal(getMissing.status, 404);
  console.log("PASS GET /api/v1/vouchers/missing-id -> 404");

  // 5. Create validation errors
  const badMissing = await request(baseUrl, "POST", "/api/v1/vouchers", { voucherDate: "2026-12-31" });
  assert.equal(badMissing.status, 400);
  console.log("PASS POST missing required field -> 400");

  const badDate = await request(baseUrl, "POST", "/api/v1/vouchers", {
    voucherNumber: "VCH-BAD",
    voucherDate: "31-12-2026"
  });
  assert.equal(badDate.status, 400);
  console.log("PASS POST invalid voucherDate format -> 400");

  const badExtra = await request(baseUrl, "POST", "/api/v1/vouchers", {
    voucherNumber: "VCH-EXTRA",
    voucherDate: "2026-12-31",
    unknownField: "nope"
  });
  assert.equal(badExtra.status, 400);
  console.log("PASS POST unknown property -> 400");

  // 6. Create valid record
  const created = await request(baseUrl, "POST", "/api/v1/vouchers", {
    voucherNumber: "VCH-002",
    voucherDate: "2026-12-31",
    reference: "INV-202"
  });
  assert.equal(created.status, 201);
  assert.ok(created.data.id !== undefined, "created record should include id");
  assert.equal(created.data.voucherNumber, "VCH-002");
  const newId = created.data.id;
  console.log(`PASS POST /api/v1/vouchers -> 201 (id: ${JSON.stringify(newId)}, type: ${typeof newId})`, created.data);

  // 7. Read newly created record
  const getCreated = await request(baseUrl, "GET", `/api/v1/vouchers/${encodeURIComponent(String(newId))}`);
  assert.equal(getCreated.status, 200);
  assert.equal(getCreated.data.reference, "INV-202");
  console.log(`PASS GET /api/v1/vouchers/${newId} -> 200`);

  // 8. Update (PATCH) validation errors
  const badPatchEmpty = await request(baseUrl, "PATCH", `/api/v1/vouchers/${encodeURIComponent(String(newId))}`, {});
  assert.equal(badPatchEmpty.status, 400);
  console.log("PASS PATCH empty body -> 400");

  const badPatchMissing = await request(baseUrl, "PATCH", "/api/v1/vouchers/missing-id", { reference: "INV-999" });
  assert.equal(badPatchMissing.status, 404);
  console.log("PASS PATCH missing id -> 404");

  // 9. Update (PATCH) valid partial update
  const updated = await request(baseUrl, "PATCH", `/api/v1/vouchers/${encodeURIComponent(String(newId))}`, {
    reference: "INV-202-REV"
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.voucherNumber, "VCH-002");
  assert.equal(updated.data.voucherDate, "2026-12-31");
  assert.equal(updated.data.reference, "INV-202-REV");
  console.log(`PASS PATCH /api/v1/vouchers/${newId} -> 200`, updated.data);

  // 10. Delete created record
  const deleted = await request(baseUrl, "DELETE", `/api/v1/vouchers/${encodeURIComponent(String(newId))}`);
  assert.equal(deleted.status, 204);
  console.log(`PASS DELETE /api/v1/vouchers/${newId} -> 204`);

  // 11. Confirm deletion
  const getAfterDelete = await request(baseUrl, "GET", `/api/v1/vouchers/${encodeURIComponent(String(newId))}`);
  assert.equal(getAfterDelete.status, 404);
  console.log(`PASS GET deleted /api/v1/vouchers/${newId} -> 404`);

  const deleteAgain = await request(baseUrl, "DELETE", `/api/v1/vouchers/${encodeURIComponent(String(newId))}`);
  assert.equal(deleteAgain.status, 404);
  console.log(`PASS DELETE deleted /api/v1/vouchers/${newId} -> 404`);

  // 12. Confirm persisted file is back to only vch_1
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.equal(persisted.length, 1);
  assert.equal(persisted[0].id, "vch_1");
  console.log("PASS persisted vouchers.json restored to seeded record");

  console.log("\nALL CHECKS PASSED");
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  await rm(tmpDir, { recursive: true, force: true });
}
