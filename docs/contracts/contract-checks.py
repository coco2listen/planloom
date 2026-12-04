"""契约一致性检查（ticket 48 起，ticket 20 迁入正式契约目录）。用法：python3 contract-checks.py <openapi.yaml>；依赖见 requirements.txt

检查项：
1. 请求体 schema 以 DTO 结尾；2xx 的 data 引用以 VO 结尾或为 Result<Void>。
2. 每个 operation 的 x-problem-codes 只用 ProblemCode 中的错误码，且状态码与 ProblemCode.x-status 一致。
3. x-problem-codes 的状态码都在 responses 中声明，responses 中的 4xx/5xx 都有 x-problem-codes。
4. 写入契约不能重新声明已退役的请求键和回执；只接受 mcpBearer 的 operation 必须有 x-mcp-tool。
5. 组件 schema 中没有既无 type、也无 $ref/anyOf/enum 的 schema，也没有无属性的对象（会生成 Object）；描述中写明「Completed by ticket N」的占位只列为 PENDING。
6. 渠道错误码（ticket 20 Q9）：Web 与 MCP 共用的 operation 不得声明 CHANNEL_FORBIDDEN，单渠道 operation 的 403 必须声明。
"""
import sys
import yaml

if len(sys.argv) != 2:
    sys.exit(f"用法：{sys.argv[0]} <openapi.yaml>")
with open(sys.argv[1], encoding='utf-8') as source:
    spec = yaml.safe_load(source)
HTTP_METHODS = {'get', 'head', 'post', 'put', 'patch', 'delete', 'options', 'trace'}
schemas = spec['components']['schemas']
responses = spec['components']['responses']
pc = schemas['ProblemCode']
codes, status_of = set(pc['enum']), pc.get('x-status', {})
errors = []
pending = []
def old_header(parameter):
    return (parameter.get('name', '').lower() == 'idempotency-key'
            or ref_name(parameter) in {'IdempotencyKey', 'OptionalIdempotencyKey'})

def ref_name(node):
    return node['$ref'].split('/')[-1] if isinstance(node, dict) and '$ref' in node else None

def success_result(response):
    shared = ref_name(response)
    if shared:
        response = responses.get(shared)
    schema = (response or {}).get('content', {}).get('application/json', {}).get('schema', {})
    return ref_name(schema)

if any(old_header({'$ref': name}) or old_header(parameter)
       for name, parameter in spec['components'].get('parameters', {}).items()):
    errors.append('components: retired Idempotency-Key parameter')

for path, methods in spec['paths'].items():
    for method, op in methods.items():
        if method not in HTTP_METHODS:
            continue
        if not isinstance(op, dict) or not {'operationId', 'responses'} <= op.keys():
            errors.append(f"#/paths/{path.replace('~', '~0').replace('/', '~1')}/{method}: operationId and responses required")
            continue
        oid = op['operationId']
        body = op.get('requestBody', {}).get('content', {}).get('application/json', {}).get('schema')
        if body is not None and not (ref_name(body) or '').endswith('DTO'):
            errors.append(f'{oid}: request body must be a *DTO schema')
        for st, resp in op['responses'].items():
            if not str(st).startswith('2'):
                continue
            result = success_result(resp)
            if result not in schemas or not result.endswith('Result'):
                errors.append(f'{oid}: {st} response must reference a Result schema')
                continue
            data = schemas[result].get('properties', {}).get('data')
            if not isinstance(data, dict):
                errors.append(f'{oid}: {st} {result} must declare data')
                continue
            for choice in data.get('oneOf', data.get('anyOf', [data])):
                target = ref_name(choice)
                if target is None and choice.get('type') != 'null':
                    errors.append(f'{oid}: {st} data has no type')
                if target is not None and not target.endswith('VO'):
                    errors.append(f'{oid}: {st} data {target} must end with VO')
        pcs = op.get('x-problem-codes')
        declared = {str(k) for k in op['responses'] if not str(k).startswith('2')}
        if pcs is None:
            if path not in ('/api/health', '/api/app-shell', '/api/goals/{goalId}'):
                errors.append(f'{oid}: missing x-problem-codes')
        else:
            if set(map(str, pcs)) != declared:
                errors.append(f'{oid}: x-problem-codes statuses {sorted(pcs)} differ from responses {sorted(declared)}')
            for st, cs in pcs.items():
                for c in cs:
                    if c not in codes:
                        errors.append(f'{oid}: unknown code {c}')
                    elif status_of.get(c) != int(st):
                        errors.append(f'{oid}: {c} used with {st}, ProblemCode.x-status says {status_of.get(c)}')
        if path.endswith('/result') and method == 'post':
            errors.append(f'{oid}: retired write receipt')
        if any(old_header(p) for p in op.get('parameters', []) + methods.get('parameters', [])):
            errors.append(f'{oid}: retired Idempotency-Key header')
        sec = op.get('security', [])
        if sec == [{'mcpBearer': []}] and 'x-mcp-tool' not in op:
            errors.append(f'{oid}: MCP-only security without x-mcp-tool')
        shared = any('mcpBearer' in r for r in sec) and len(sec) > 1
        channel_codes = {str(k): v for k, v in (pcs or {}).items()}.get('403', [])
        if shared and 'CHANNEL_FORBIDDEN' in channel_codes:
            errors.append(f'{oid}: shared Web/MCP operation declares unreachable CHANNEL_FORBIDDEN')
        if not shared and 'CHANNEL_FORBIDDEN' not in channel_codes:
            errors.append(f'{oid}: single-channel operation must declare 403 CHANNEL_FORBIDDEN')

for name, sch in schemas.items():
    if isinstance(sch, dict) and not ({'type', '$ref', 'anyOf', 'enum'} & set(sch)):
        errors.append(f'schema {name}: untyped')
    if isinstance(sch, dict) and sch.get('type') == 'object' and not sch.get('properties'):
        if 'Completed by ticket' in sch.get('description', ''):
            pending.append(f'schema {name}: placeholder ({sch["description"].split("Completed by ")[-1].rstrip(".")})')
        else:
            errors.append(f'schema {name}: object without properties (generates Object)')

operations = [op for methods in spec['paths'].values() for method, op in methods.items()
              if method in HTTP_METHODS and isinstance(op, dict)]
ops = len(operations)
tools = sorted(op['x-mcp-tool'] for op in operations if 'x-mcp-tool' in op)
print(f'operations={ops} schemas={len(schemas)} mcp_tools={len(tools)}: {", ".join(tools)}')
for p in pending:
    print('PENDING', p)
for e in errors:
    print('ERROR', e)
sys.exit(1 if errors else 0)
