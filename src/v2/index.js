import { access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const DEFAULT_INPUT_FILE = "datapackage.json";
export const DEFAULT_OUTPUT_FILE = "openapi3.json";

export const HELP_TEXT = `Usage: datapackage-to-openapi <name>

Reads ./datapackage.json, finds the resource matching <name>,
and writes standard OpenAPI 3.0.3 output to ./openapi3.json.

Checks performed:
  1. Stops if ./openapi3.json already exists (delete it first).
  2. Stops if ./datapackage.json is missing or invalid JSON.
  3. Finds the single resource matching <name> in resources[].
  4. Writes ./openapi3.json.

Examples:
  npx datapackage-to-openapi vouchers
  npx datapackage-to-openapi voucherLines`;

function mapFieldToSchema(field) {
  if (!field || typeof field !== "object" || typeof field.name !== "string" || !field.name.trim()) {
    throw new Error("Every field in schema.fields must have a non-empty string name.");
  }

  const schema = {};

  switch (field.type) {
    case "string":
      schema.type = "string";
      break;
    case "date":
      schema.type = "string";
      schema.format = "date";
      schema.pattern = "^\\d{4}-\\d{2}-\\d{2}$";
      break;
    case "number":
      schema.type = "number";
      break;
    case "integer":
      schema.type = "integer";
      break;
    case "boolean":
      schema.type = "boolean";
      break;
    default:
      throw new Error(`Unsupported Table Schema field type "${field.type}" on "${field.name}".`);
  }

  if (field.description) schema.description = field.description;
  if (field.constraints?.minLength !== undefined) {
    schema.minLength = field.constraints.minLength;
  }

  return schema;
}

function buildResourceSchemas(resource) {
  const fields = resource?.schema?.fields;
  if (!Array.isArray(fields) || fields.length === 0) {
    throw new Error(`Resource "${resource.name}" must define a non-empty schema.fields array.`);
  }

  const pkFields = new Set(
    Array.isArray(resource.schema.primaryKey)
      ? resource.schema.primaryKey
      : resource.schema.primaryKey
        ? [resource.schema.primaryKey]
        : []
  );

  const recordProperties = {};
  const recordRequired = [];
  const createProperties = {};
  const createRequired = [];
  const updateProperties = {};

  for (const field of fields) {
    const prop = mapFieldToSchema(field);
    const isPk = pkFields.has(field.name);
    const isRequired = Boolean(field.constraints?.required);

    recordProperties[field.name] = isPk ? { ...prop, readOnly: true } : prop;
    if (isRequired || isPk) recordRequired.push(field.name);

    if (!isPk) {
      createProperties[field.name] = prop;
      if (isRequired) createRequired.push(field.name);
      updateProperties[field.name] = prop;
    }
  }

  return {
    record: {
      type: "object",
      ...(recordRequired.length > 0 ? { required: recordRequired } : {}),
      properties: recordProperties,
      additionalProperties: false
    },
    createInput: {
      type: "object",
      ...(createRequired.length > 0 ? { required: createRequired } : {}),
      properties: createProperties,
      additionalProperties: false
    },
    updateInput: {
      type: "object",
      minProperties: 1,
      properties: updateProperties,
      additionalProperties: false
    }
  };
}

export function convertResource(datapackage, resourceName) {
  if (typeof resourceName !== "string" || !resourceName.trim()) {
    throw new Error("Missing resource <name>.");
  }

  if (!datapackage || typeof datapackage !== "object" || Array.isArray(datapackage)) {
    throw new Error("datapackage.json must be a JSON object.");
  }

  if (!Array.isArray(datapackage.resources) || datapackage.resources.length === 0) {
    throw new Error("datapackage.json must define a non-empty resources array.");
  }

  const name = resourceName.trim();
  const resource = datapackage.resources.find((item) => item?.name === name);
  if (!resource) {
    const available = datapackage.resources.map((item) => item?.name).filter(Boolean);
    const hint = available.length > 0 ? ` Available: ${available.join(", ")}.` : "";
    throw new Error(`Resource "${name}" not found in datapackage.json.${hint}`);
  }

  const baseName = `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  const recordRef = `#/components/schemas/${baseName}Record`;
  const createRef = `#/components/schemas/${baseName}CreateInput`;
  const updateRef = `#/components/schemas/${baseName}UpdateInput`;
  const errorRef = "#/components/schemas/ErrorResponse";

  const schemas = buildResourceSchemas(resource);
  const collectionPath = `/api/v1/${name}`;
  const itemPath = `/api/v1/${name}/{id}`;

  const idParam = {
    name: "id",
    in: "path",
    required: true,
    description: `Primary key value for ${name}`,
    schema: { type: "string", minLength: 1 }
  };

  return {
    openapi: "3.0.3",
    info: {
      title: `${datapackage.title || datapackage.name || "API"} — ${name}`,
      version: "1.0.0",
      description: `Generated from datapackage.json for single table "${name}".`
    },
    servers: [{ url: "/" }],
    tags: [
      {
        name,
        description: resource.description || `${name} records (${resource.path}).`
      }
    ],
    paths: {
      [collectionPath]: {
        get: {
          operationId: `list_${name}`,
          tags: [name],
          summary: `List ${name}`,
          responses: {
            "200": {
              description: `Array of ${name} records`,
              content: {
                "application/json": {
                  schema: { type: "array", items: { $ref: recordRef } }
                }
              }
            }
          }
        },
        post: {
          operationId: `create_${name}`,
          tags: [name],
          summary: `Create ${name} record`,
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: createRef }
              }
            }
          },
          responses: {
            "201": {
              description: "Created record",
              content: {
                "application/json": {
                  schema: { $ref: recordRef }
                }
              }
            },
            "400": {
              description: "Validation failed",
              content: {
                "application/json": {
                  schema: { $ref: errorRef }
                }
              }
            }
          }
        }
      },
      [itemPath]: {
        get: {
          operationId: `get_${name}`,
          tags: [name],
          summary: `Get one ${name} record by id`,
          parameters: [idParam],
          responses: {
            "200": {
              description: "Matching record",
              content: {
                "application/json": {
                  schema: { $ref: recordRef }
                }
              }
            },
            "404": {
              description: "Record not found",
              content: {
                "application/json": {
                  schema: { $ref: errorRef }
                }
              }
            }
          }
        },
        patch: {
          operationId: `update_${name}`,
          tags: [name],
          summary: `Update one ${name} record by id`,
          parameters: [idParam],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: updateRef }
              }
            }
          },
          responses: {
            "200": {
              description: "Updated record",
              content: {
                "application/json": {
                  schema: { $ref: recordRef }
                }
              }
            },
            "400": {
              description: "Validation failed",
              content: {
                "application/json": {
                  schema: { $ref: errorRef }
                }
              }
            },
            "404": {
              description: "Record not found",
              content: {
                "application/json": {
                  schema: { $ref: errorRef }
                }
              }
            }
          }
        },
        delete: {
          operationId: `delete_${name}`,
          tags: [name],
          summary: `Delete one ${name} record by id`,
          parameters: [idParam],
          responses: {
            "204": {
              description: "Record deleted"
            },
            "404": {
              description: "Record not found",
              content: {
                "application/json": {
                  schema: { $ref: errorRef }
                }
              }
            }
          }
        }
      }
    },
    components: {
      schemas: {
        [`${baseName}Record`]: schemas.record,
        [`${baseName}CreateInput`]: schemas.createInput,
        [`${baseName}UpdateInput`]: schemas.updateInput,
        ErrorResponse: {
          type: "object",
          required: ["error"],
          properties: {
            error: { type: "string" }
          },
          additionalProperties: false
        }
      }
    }
  };
}

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function generateOpenApi({
  resourceName,
  cwd = process.cwd()
} = {}) {
  if (typeof resourceName !== "string" || !resourceName.trim()) {
    throw new Error("Missing resource <name>.");
  }

  const name = resourceName.trim();
  const inputPath = path.resolve(cwd, DEFAULT_INPUT_FILE);
  const outputPath = path.resolve(cwd, DEFAULT_OUTPUT_FILE);

  if (await fileExists(outputPath)) {
    return { created: [], skipped: [DEFAULT_OUTPUT_FILE], outputPath, resourceName: name };
  }

  let raw;
  try {
    raw = await readFile(inputPath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw new Error(`${DEFAULT_INPUT_FILE} not found in this folder.`);
    }
    throw error;
  }

  let datapackage;
  try {
    datapackage = JSON.parse(raw);
  } catch (error) {
    throw new Error(`${DEFAULT_INPUT_FILE} is not valid JSON: ${error.message}`);
  }

  const openapi = convertResource(datapackage, name);
  await writeFile(outputPath, `${JSON.stringify(openapi, null, 2)}\n`, "utf8");

  return { created: [DEFAULT_OUTPUT_FILE], skipped: [], outputPath, resourceName: name };
}

export default {
  DEFAULT_INPUT_FILE,
  DEFAULT_OUTPUT_FILE,
  HELP_TEXT,
  convertResource,
  generateOpenApi
};
