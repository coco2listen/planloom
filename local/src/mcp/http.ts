import { access, readFile, stat } from "node:fs/promises";
import { constants } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { z } from "zod/v4";

const localConfig = z.object({ port: z.int().min(1).max(65535), workspace: z.string().nullish() });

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
    detail: "请运行 planloom start 启动本地服务后重试。",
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
    detail: "与 Planloom 服务的连接中断或超时，请检查服务状态。服务已停止时可运行 planloom start。",
  });
}

function errorCode(error: unknown): unknown {
  return error && typeof error === "object" && "code" in error ? error.code : undefined;
}

async function connection() {
  const override = process.env.PLANLOOM_HOME;
  const home = override ?? join(homedir(), "Library", "Application Support", "Planloom");
  if (override !== undefined) {
    try {
      if (!isAbsolute(home) || !(await stat(home)).isDirectory()) {
        throw new Error();
      }
      await access(home, constants.R_OK | constants.X_OK);
    } catch {
      throw configurationError("PLANLOOM_HOME 必须为可访问且已存在的绝对目录。");
    }
  }

  let port: number;
  let workspace: string | undefined | null;
  try {
    const config = localConfig.parse(JSON.parse(await readFile(join(home, "config.json"), "utf8")));
    port = config.port;
    workspace = config.workspace;
  } catch (error) {
    if (override !== undefined || errorCode(error) !== "ENOENT") {
      throw configurationError("无法读取有效的 Planloom config.json。");
    }
    port = 18080;
  }

  let token: string;
  try {
    token = (await readFile(join(home, "mcp-token"), "utf8")).trim();
  } catch (error) {
    if (errorCode(error) === "ENOENT") {
      throw unavailable();
    }
    throw configurationError("无法读取 Planloom MCP 令牌。");
  }
  if (!/^[\w-]+$/.test(token)) {
    throw configurationError("Planloom MCP 令牌文件无效。");
  }
  return { origin: `http://127.0.0.1:${port}`, token, workspace: workspace ?? null };
}

export type PlanloomRequest<Schemas extends Readonly<Record<number, z.ZodType>>> = {
  path: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Readonly<Record<string, string>>;
  signal?: AbortSignal;
  responses: Schemas;
  readOnly?: boolean;
};

async function sendPlanloom<Schemas extends Readonly<Record<number, z.ZodType>>>(
  request: PlanloomRequest<Schemas>,
  body: string | undefined,
  { origin, token }: Awaited<ReturnType<typeof connection>>,
): Promise<{ status: number; data: z.output<Schemas[keyof Schemas]>; headers: Headers }> {
  request.signal?.throwIfAborted();
  const url = new URL(request.path, origin);
  if (url.origin !== new URL(origin).origin || !url.pathname.startsWith("/api/")) {
    throw new Error("Planloom 请求必须使用本机 API 路径。");
  }

  const headers = new Headers(request.headers);
  headers.set("Authorization", `Bearer ${token}`);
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

  const schema = request.responses[response.status];
  const code = response.status === 202 ? "PENDING_CHANGE_CREATED" : "SUCCESS";
  const result = schema && z.object({ code: z.literal(code), message: z.string(), data: schema }).safeParse(payload);
  if (!result || !result.success) {
    throw invalidResponse(response.status);
  }
  return { status: response.status, data: result.data.data as z.output<Schemas[keyof Schemas]>, headers: response.headers };
}


export async function requestPlanloom<Schemas extends Readonly<Record<number, z.ZodType>>>(
  request: PlanloomRequest<Schemas>,
): Promise<{ status: number; data: z.output<Schemas[keyof Schemas]>; headers: Headers }> {
  request.signal?.throwIfAborted();
  const target = await connection();
  const body = request.body === undefined ? undefined : JSON.stringify(request.body);
  try {
    return await sendPlanloom(request, body, target);
  } catch (error) {
    if (!request.readOnly || !(error instanceof PlanloomError) || error.kind !== "uncertain") throw error;
    request.signal?.throwIfAborted();
    const current = await connection();
    if (!sameConnection(target, current)) throw error;
    const result = await sendPlanloom(request, body, target);
    if (!sameConnection(target, await connection())) throw error;
    return result;
  }
}

type Connection = Awaited<ReturnType<typeof connection>>;

function sameConnection(first: Connection, second: Connection) {
  return first.origin === second.origin && first.token === second.token && first.workspace === second.workspace;
}

export type WriteReadBack = (read: typeof requestPlanloom) => Promise<{
  goalReached: boolean;
  fields: Record<string, unknown>;
  version?: number;
} | undefined>;

function writeOutcome(error: PlanloomError, outcome: "NOT_EXECUTED" | "REJECTED") {
  return new PlanloomError(error.kind, { ...error.problem, writeOutcome: outcome });
}

export function unverifiedWrite(cause: PlanloomError, readBack?: Awaited<ReturnType<WriteReadBack>>) {
  return new PlanloomError("uncertain", {
    type: "urn:planloom:problem:result-unverified",
    title: "写入结果待核实",
    status: 503,
    code: "RESULT_UNVERIFIED",
    causeCode: cause.problem.code,
    ...(readBack ? { readBack } : {}),
    detail: readBack?.goalReached
      ? "当前字段已符合本次修改。仅凭当前值无法确认原请求。请停止写入。"
      : "原请求可能已执行。请读取当前业务事实并说明重复或覆盖后续修改的风险。只有用户明确授权时，才按最新状态发起一次独立写入。",
  });
}

export async function requestPlanloomWrite<Schemas extends Readonly<Record<number, z.ZodType>>>(
  request: PlanloomRequest<Schemas>,
  readBack?: WriteReadBack,
): Promise<{ status: number; data: z.output<Schemas[keyof Schemas]>; headers: Headers }> {
  request.signal?.throwIfAborted();
  const initial = await connection().catch(error => {
    if (error instanceof PlanloomError) throw writeOutcome(error, "NOT_EXECUTED");
    throw error;
  });
  const body = request.body === undefined ? undefined : JSON.stringify(request.body);
  try {
    return await sendPlanloom(request, body, initial);
  } catch (error) {
    if (!(error instanceof PlanloomError)) throw error;
    if (error.kind === "unavailable" || (error.kind === "business"
      && ["SERVICE_PROCESS_CHANGED", "MCP_TOKEN_INVALID", "REQUEST_REJECTED"].includes(error.problem.code))) {
      throw writeOutcome(error, "NOT_EXECUTED");
    }
    const status = error.problem.status;
    if (error.kind === "business" && status >= 400 && status < 500 && status !== 408 && status !== 429) {
      throw writeOutcome(error, "REJECTED");
    }
    let seen: Awaited<ReturnType<WriteReadBack>> = undefined;
    if (readBack && !request.signal?.aborted) {
      try {
        const current = await connection();
        // 规划空间可能在服务重启后切换，只在原连接身份下读回。
        if (sameConnection(initial, current)) {
          const read: typeof requestPlanloom = query => sendPlanloom({
            ...query, method: "GET", signal: request.signal,
          }, undefined, initial);
          const candidate = await readBack(read);
          if (sameConnection(initial, await connection())) seen = candidate;
        }
      } catch {
        // 无法读回时保留原错误及写入结果待核实。
      }
    }
    throw unverifiedWrite(error, seen);
  }
}
