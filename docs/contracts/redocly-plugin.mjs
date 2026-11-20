// Planloom 契约自定义规则（ticket 47 探针定稿，ticket 20 迁入正式契约目录）
const SUCCESS = /^2\d\d$/;
const snake = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();

function mcpSecurity() {
  return {
    Operation: {
      enter(op, ctx) {
        const tool = op['x-mcp-tool'];
        const hasBearer = (op.security ?? []).some((req) => 'mcpBearer' in req);
        if (tool !== undefined && !hasBearer) {
          ctx.report({ message: `x-mcp-tool "${tool}" requires a security requirement with mcpBearer.`, location: ctx.location.child('security') });
        }
        if (tool === undefined && hasBearer) {
          ctx.report({ message: 'Operations without x-mcp-tool must not accept mcpBearer.', location: ctx.location.child('security') });
        }
        if (tool !== undefined && tool !== snake(op.operationId ?? '')) {
          ctx.report({ message: `x-mcp-tool must be snake_case of operationId (${snake(op.operationId ?? '')}).`, location: ctx.location.child('x-mcp-tool') });
        }
      },
    },
  };
}

// 任何请求都可能带无效 Bearer（401），也都经过 Host、Origin 等请求防护（403），每个 operation 都须声明（ticket 48 Q10）
function securityResponses() {
  return {
    Operation: {
      enter(op, ctx) {
        for (const status of ['401', '403']) {
          if (!op.responses?.[status]) ctx.report({ message: `Every operation must declare a ${status} response.`, location: ctx.location.child('responses') });
        }
      },
    },
  };
}

function resultWrapper() {
  return {
    Response: {
      enter(response, ctx) {
        const status = ctx.key;
        if (!SUCCESS.test(String(status))) return;
        const schema = ctx.rawNode?.content?.['application/json']?.schema ?? response.content?.['application/json']?.schema;
        const ref = ctx.rawNode?.content?.['application/json']?.schema?.$ref;
        if (!schema || !ref || !/^#\/components\/schemas\/[A-Za-z0-9]+Result$/.test(ref)) {
          ctx.report({ message: `${status} response must use application/json with a $ref to a *Result schema.`, location: ctx.location.child('content') });
        }
      },
    },
  };
}

// anyOf 只允许可空引用写法 [{$ref}, {type: 'null'}]，且不得带同级关键字（Orval 会丢掉 null 分支）
function nullableRefIdiom() {
  return {
    Schema: {
      enter(schema, ctx) {
        for (const kw of ['oneOf', 'not']) if (schema[kw]) ctx.report({ message: `${kw} is outside the contract subset.`, location: ctx.location.child(kw) });
        if (!schema.anyOf) return;
        const [a, b, ...rest] = schema.anyOf;
        const ok = rest.length === 0 && a?.$ref && Object.keys(a).length === 1 && b?.type === 'null' && Object.keys(b).length === 1;
        const siblings = Object.keys(schema).filter((k) => k !== 'anyOf');
        if (!ok || siblings.length) ctx.report({ message: 'anyOf is only allowed as [{$ref}, {type: null}] without sibling keywords.', location: ctx.location.child('anyOf') });
      },
    },
  };
}

export default function planloomPlugin() {
  return {
    id: 'planloom',
    rules: {
      oas3: {
        'mcp-security': mcpSecurity,
        'security-responses': securityResponses,
        'result-wrapper': resultWrapper,
        'nullable-ref-idiom': nullableRefIdiom,
      },
    },
  };
}
