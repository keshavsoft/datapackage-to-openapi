import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp as createOpenApiApp } from "../openapi-simple/src/v7/index.js";
import { createRequestHandler } from "./server/createRequestHandler.js";

const PORT = Number(process.env.PORT) || 3002;
const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const DATA_DIR = path.join(ROOT_DIR, "data");
const OPENAPI_PATH = path.join(ROOT_DIR, "openapi3.generated.json");

const openApiApp = await createOpenApiApp({
  openapiPath: OPENAPI_PATH,
  dataRoot: DATA_DIR,
  strict: true
});

const httpServer = createServer(createRequestHandler({ openApiApp, publicDir: PUBLIC_DIR }));

httpServer.listen(PORT, "127.0.0.1", () => {
  console.log(`Vouchers test1 server listening on http://127.0.0.1:${PORT}`);
  console.log(`OpenAPI 3 spec: /openapi3.json (from ${path.basename(OPENAPI_PATH)})`);
  for (const route of openApiApp.routes) {
    console.log(`OpenAPI 3 route: ${route.method} ${route.path} -> data/${route.resourceName}.json`);
  }
});
