import { access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const TABLE_NAME = "vouchers";
export const DEFAULT_INPUT_FILE = "datapackage.json";
export const DEFAULT_OUTPUT_FILE = "openapi3.json";

export const HELP_TEXT = `Usage: datapackage-to-openapi [inputFile] [--force]

Reads a Frictionless Data Package JSON file (default: datapackage.json)
and writes standard OpenAPI 3.0.3 output to openapi3.json in process.cwd().

v1 scope: generates CRUD paths for the "${TABLE_NAME}" table.

Flags:
  --force       Overwrite existing openapi3.json
  -h, --help    Show this help message

Examples:
  npx datapackage-to-openapi
  npx datapackage-to-openapi datapackage.json
  npx datapackage-to-openapi my-package.json --force`;

function mapFieldToSchema(field) {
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
      throw new Error(`Unsupported Table Schema field type "${field.type}" on "${field.name}"`);
  }

  if (field.description) schema.description = field.description;
  if (field.constraints?.minLength !== undefined) {
    schema.minLength = field.constraints.minLength;
  }

  return schema;
}

function buildResourceSchemas(resource) {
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

  for (const field of resource.schema.fields) {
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

export function convertSingleTable(datapackage, tableName = TABLE_NAME) {
  const resource = datapackage?.resources?.find((item) => item.name === tableName);
  if (!resource) {
    throw new Error(`Resource "${tableName}" not found in datapackage.json`);
  }

  const baseName = `${tableName.charAt(0).toUpperCase()}${tableName.slice(1)}`;
  const recordRef = `#/components/schemas/${baseName}Record`;
  const createRef = `#/components/schemas/${baseName}CreateInput`;
  const updateRef = `#/components/schemas/${baseName}UpdateInput`;
  const errorRef = "#/components/schemas/ErrorResponse";

  const schemas = buildResourceSchemas(resource);
  const collectionPath = `/api/v1/${tableName}`;
  const itemPath = `/api/v1/${tableName}/{id}`;

  const idParam = {
    name: "id",
    in: "path",
    required: true,
    description: `Primary key value for ${tableName}`,
    schema: { type: "string", minLength: 1 }
  };

  return {
    openapi: "3.0.3",
    info: {
      title: `${datapackage.title || datapackage.name} — ${tableName}`,
      version: "1.0.0",
      description: `Generated from datapackage.json for single table "${tableName}".`
    },
    servers: [{ url: "/" }],
    tags: [
      {
        name: tableName,
        description: resource.description || `${tableName} records (${resource.path}).`
      }
    ],
    paths: {
      [collectionPath]: {
        get: {
          operationId: `list_${tableName}`,
          tags: [tableName],
          summary: `List ${tableName}`,
          responses: {
            "200": {
              description: `Array of ${tableName} records`,
              content: {
                "application/json": {
                  schema: { type: "array", items: { $ref: recordRef } }
                }
              }
            }
          }
        },
        post: {
          operationId: `create_${tableName}`,
          tags: [tableName],
          summary: `Create ${tableName} record`,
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
          operationId: `get_${tableName}`,
          tags: [tableName],
          summary: `Get one ${tableName} record by id`,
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
          operationId: `update_${tableName}`,
          tags: [tableName],
          summary: `Update one ${tableName} record by id`,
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
          operationId: `delete_${tableName}`,
          tags: [tableName],
          summary: `Delete one ${tableName} record by id`,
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
  inputFile = DEFAULT_INPUT_FILE,
  outputFile = DEFAULT_OUTPUT_FILE,
  cwd = process.cwd(),
  tableName = TABLE_NAME,
  force = false
} = {}) {
  const inputPath = path.resolve(cwd, inputFile);
  const outputPath = path.resolve(cwd, outputFile);
  const outputLabel = path.basename(outputPath);

  if (!force && await fileExists(outputPath)) {
    return { created: [], skipped: [outputLabel], outputPath, tableName };
  }

  const datapackage = JSON.parse(await readFile(inputPath, "utf8"));
  const openapi = convertSingleTable(datapackage, tableName);
  await writeFile(outputPath, `${JSON.stringify(openapi, null, 2)}\n`, "utf8");

  return { created: [outputLabel], skipped: [], outputPath, tableName };
}

export default {
  TABLE_NAME,
  DEFAULT_INPUT_FILE,
  DEFAULT_OUTPUT_FILE,
  HELP_TEXT,
  convertSingleTable,
  generateOpenApi
};
