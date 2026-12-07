import { z } from "zod/v4";

const defaultPort = 18080;

const problemSchema = z.looseObject({
  type: z.url(),
  title: z.string(),
  status: z.int(),
  code: z.string().min(1),
  detail: z.string().optional(),
});

type Problem = z.infer<typeof problemSchema>;
type Failure = "configuration" | "unavailable" | "uncertain" | "response" | "business";

export class PlanloomError extends Error {
  constructor(readonly kind: Failure, readonly problem: Problem) {
    super(problem.detail ?? problem.title);
    this.name = "PlanloomError";
  }
}

function configurationError(detail: string): PlanloomError {
  return new PlanloomError("configuration", {
    type: "urn:planloom:problem:invalid-local-configuration",
    title: "Planloom 本地配置无效",
    status: 500,
    code: "INVALID_LOCAL_CONFIGURATION",
    detail,
  });
}

function unavailable(): PlanloomError {
  return new PlanloomError("unavailable", {
    type: "urn:planloom:problem:service-unavailable",
    title: "Planloom 服务不可用",
    status: 503,
    code: "SERVICE_UNAVAILABLE",
    detail: "请从源码启动 Planloom 后重试。",
  });
}

export function invalidResponse(status: number): PlanloomError {
  return new PlanloomError(status >= 200 && status < 300 ? "uncertain" : "response", {
    type: "urn:planloom:problem:invalid-service-response",
    title: "Planloom 服务响应无效",
    status: 502,
    code: "INVALID_SERVICE_RESPONSE",
    detail: `服务返回 HTTP ${status}，响应不符合 Planloom API 约定。`,
  });
}

function uncertain(): PlanloomError {
  return new PlanloomError("uncertain", {
    type: "urn:planloom:problem:service-unavailable",
    title: "Planloom 服务不可用",
    status: 503,
    code: "SERVICE_UNAVAILABLE",
    detail: "与 Planloom 服务的连接中断或超时，请检查服务状态。服务已停止时请从源码启动 Planloom。",
  });
}

function errorCode(error: unknown): unknown {
  return error && typeof error === "object" && "code" in error ? error.code : undefined;
}

function localOrigin(): URL {
  const port = process.env.SERVER_PORT ?? String(defaultPort);
  if (!/^[0-9]+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw configurationError("SERVER_PORT 必须是 1 到 65535 之间的端口号。");
  }
  return new URL(`http://127.0.0.1:${port}`);
}

export type PlanloomRequest<Schemas extends Readonly<Record<number, z.ZodType>> = Readonly<Record<number, z.ZodType>>> = {
  path: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  responses?: Schemas;
  status?: number | number[];
  readOnly?: boolean;
};

const envelope = z.object({ code: z.literal("SUCCESS"), message: z.string(), data: z.unknown() });

async function sendPlanloom<Schemas extends Readonly<Record<number, z.ZodType>>>(
  request: PlanloomRequest<Schemas>,
  body: string | undefined,
  origin: URL,
): Promise<{ status: number; data: unknown; headers: Headers }> {
  request.signal?.throwIfAborted();
  const url = new URL(request.path, origin);
  if (url.origin !== origin.origin || !url.pathname.startsWith("/api/")) {
    throw new Error("Planloom 请求必须使用本机 API 路径。");
  }

  const headers = new Headers();
  headers.set("X-Planloom-Request", "1");
  headers.set("Accept", "application/json, application/problem+json");
  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  const timeout = AbortSignal.timeout(10_000);
  const signal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout;

  const reading = request.readOnly || request.method === undefined || request.method === "GET";
  let response: Response;
  try {
    response = await fetch(url, { method: request.method ?? "GET", body, headers, signal, redirect: "manual" });
  } catch (error) {
    if (reading && signal.aborted && Object.is(signal.reason, request.signal?.reason)) request.signal?.throwIfAborted();
    const cause = error instanceof Error ? error.cause : undefined;
    throw errorCode(cause) === "ECONNREFUSED" ? unavailable() : uncertain();
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    if (reading && signal.aborted && Object.is(signal.reason, request.signal?.reason)) request.signal?.throwIfAborted();
    throw response.ok && !(error instanceof SyntaxError) ? uncertain() : invalidResponse(response.status);
  }

  if (!response.ok) {
    const result = problemSchema.safeParse(payload);
    if (!response.headers.get("content-type")?.startsWith("application/problem+json")
      || !result.success || result.data.status !== response.status) {
      throw invalidResponse(response.status);
    }
    throw new PlanloomError("business", result.data);
  }

  const schema = request.responses?.[response.status];
  const expected = request.status ?? 200;
  const statusOk = request.responses ? Boolean(schema) : Array.isArray(expected) ? expected.includes(response.status) : response.status === expected;
  const result = statusOk && (schema
    ? z.object({ code: z.literal("SUCCESS"), message: z.string(), data: schema }).safeParse(payload)
    : envelope.safeParse(payload));
  if (!result || !result.success) {
    throw invalidResponse(response.status);
  }
  return { status: response.status, data: result.data.data, headers: response.headers };
}

export async function requestPlanloom<Schemas extends Readonly<Record<number, z.ZodType>>>(
  request: PlanloomRequest<Schemas>,
): Promise<{ status: number; data: unknown; headers: Headers }> {
  request.signal?.throwIfAborted();
  const origin = localOrigin();
  const body = request.body === undefined ? undefined : JSON.stringify(request.body);
  try {
    return await sendPlanloom(request, body, origin);
  } catch (error) {
    if (!request.readOnly || !(error instanceof PlanloomError) || error.kind !== "uncertain") throw error;
    return sendPlanloom(request, body, origin);
  }
}
