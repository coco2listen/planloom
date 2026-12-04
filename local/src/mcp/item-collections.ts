import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import {
  collectionItem, itemCollection, itemCollectionDetail, itemCollectionList, itemProcessingHistory, itemProcessingRecord,
} from "../protocol/item-collections.js";
import { date, id, queryPath, text } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

const label = text.min(1).max(200).regex(/\S/);
const longText = text.max(4000).nullable().optional();
const path = "/api/item-collections";
const collectionPath = (collectionId: string) => `${path}/${collectionId}`;
const itemPath = (collectionId: string, itemId: string) => `${collectionPath(collectionId)}/items/${itemId}`;
const processingPath = (collectionId: string, itemId: string) => `${itemPath(collectionId, itemId)}/processing-records`;
const scope = { collectionId: id, itemId: id };

// 同名或同内容可以重复追加，读回的候选仅供核对。
function appendCandidates<Input>(submitted: Input, candidates: unknown[]) {
  return { goalReached: false, fields: { submitted, candidates } };
}

export function registerItemCollectionTools(server: McpServer) {
  registerReadTool(server, "list_item_collections", {
    description: "List collection names and IDs. With taskId, return only collections linked to that task.",
    inputSchema: z.strictObject({ taskId: id.optional() }),
    request: args => ({ path: queryPath(path, args), responses: { 200: itemCollectionList } }),
  });

  registerWriteTool(server, "create_item_collection", {
    legacyIdempotency: false,
    description: "Create a collection and link it to the named task in the same transaction.",
    inputSchema: z.strictObject({ taskId: id, name: label }),
    request: body => ({ path, method: "POST", body, responses: { 201: itemCollection } }),
    readBack: async (input, read) => {
      const { taskId, name } = input;
      const { data } = await read({ path: queryPath(path, { taskId }), responses: { 200: itemCollectionList } });
      return appendCandidates(input, data.items.filter(item => item.name === name));
    },
  });

  registerReadTool(server, "get_item_collection", {
    description: "Read the current shared content of a collection. Processing records are available separately per item.",
    inputSchema: z.strictObject({ collectionId: id }),
    request: ({ collectionId }) => ({ path: collectionPath(collectionId), responses: { 200: itemCollectionDetail } }),
  });

  registerWriteTool(server, "link_task_item_collection", {
    legacyIdempotency: false,
    description: "Link an existing collection to a task. Repeating the same association leaves one link and does not add processing records.",
    inputSchema: z.strictObject({ taskId: id, collectionId: id }),
    request: ({ taskId, collectionId }) => ({
      path: `/api/tasks/${taskId}/item-collections/${collectionId}`, method: "PUT", responses: { 200: z.null() },
    }),
    readBack: async ({ taskId, collectionId }, read) => {
      const { data } = await read({ path: queryPath(path, { taskId }), responses: { 200: itemCollectionList } });
      const collection = data.items.find(item => BigInt(item.collectionId) === BigInt(collectionId));
      return { goalReached: collection !== undefined, fields: { taskId, collection: collection ?? null } };
    },
  });

  registerWriteTool(server, "create_collection_item", {
    legacyIdempotency: false,
    description: "Add a trackable item to the shared collection.",
    inputSchema: z.strictObject({ collectionId: id, title: label, content: longText }),
    request: ({ collectionId, ...body }) => ({
      path: `${collectionPath(collectionId)}/items`, method: "POST", body, responses: { 201: collectionItem },
    }),
    readBack: async (input, read) => {
      const { collectionId, title, content } = input;
      const { data } = await read({ path: collectionPath(collectionId), responses: { 200: itemCollectionDetail } });
      return appendCandidates(input, data.items.filter(item => item.title === title && item.content === (content ?? null)));
    },
  });

  registerWriteTool(server, "update_collection_item", {
    legacyIdempotency: false,
    description: "Update only supplied shared fields. Null clears content. The item ID and existing processing records are retained.",
    inputSchema: z.strictObject({ ...scope, title: label.optional(), content: longText })
      .refine(({ title, content }) => title !== undefined || content !== undefined, "Supply a field to update.")
      .meta({ minProperties: 3 }),
    request: ({ collectionId, itemId, ...body }) => ({
      path: itemPath(collectionId, itemId), method: "PATCH", body, responses: { 200: collectionItem },
    }),
    readBack: async ({ collectionId, itemId, title, content }, read) => {
      const { data } = await read({ path: collectionPath(collectionId), responses: { 200: itemCollectionDetail } });
      const item = data.items.find(candidate => BigInt(candidate.itemId) === BigInt(itemId));
      if (!item) return;
      return {
        goalReached: (title === undefined || title === item.title) && (content === undefined || content === item.content),
        fields: { title: item.title, content: item.content },
        version: item.version,
      };
    },
  });

  registerReadTool(server, "list_item_processing_records", {
    description: "Read records across source tasks or for one source task, newest recorded first. Total counts the selected scope.",
    inputSchema: z.strictObject({ ...scope, taskId: id.optional(), before: text.max(128).optional() }),
    request: ({ collectionId, itemId, ...query }) => ({
      path: queryPath(processingPath(collectionId, itemId), query), responses: { 200: itemProcessingHistory },
    }),
  });

  registerWriteTool(server, "record_item_processing", {
    legacyIdempotency: false,
    description: "Record one confirmed occurrence, with its source task and actual business date. The task must already be linked to the collection.",
    inputSchema: z.strictObject({ ...scope, taskId: id, businessDate: date, result: longText }),
    request: ({ collectionId, itemId, ...body }) => ({
      path: processingPath(collectionId, itemId), method: "POST", body, responses: { 201: itemProcessingRecord },
    }),
    readBack: async (input, read) => {
      const { collectionId, itemId, taskId, businessDate, result } = input;
      const { data } = await read({
        path: queryPath(processingPath(collectionId, itemId), { taskId }), responses: { 200: itemProcessingHistory },
      });
      const candidates = data.items.filter(record => record.businessDate === businessDate && record.result === (result ?? null));
      const observation = appendCandidates(input, candidates);
      return { ...observation, fields: { ...observation.fields, total: data.total, nextCursor: data.nextCursor } };
    },
  });
}
