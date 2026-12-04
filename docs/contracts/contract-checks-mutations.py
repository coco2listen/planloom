"""contract-checks.py 的反向测试：每次向契约副本注入一处缺陷，输出检出的 ERROR，与 contract-checks-mutations.expected.txt 比对。

用法：python3 contract-checks-mutations.py openapi.yaml > contract-checks-mutations.actual.txt
"""
import copy
import os
import subprocess
import sys
import tempfile
import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
if len(sys.argv) != 2:
    sys.exit(f"用法：{sys.argv[0]} <openapi.yaml>")
with open(sys.argv[1], encoding='utf-8') as source:
    base = yaml.safe_load(source)
HTTP_METHODS = {'get', 'head', 'post', 'put', 'patch', 'delete', 'options', 'trace'}


def op(spec, oid):
    for methods in spec['paths'].values():
        for method, o in methods.items():
            if method in HTTP_METHODS and o.get('operationId') == oid:
                return o
    raise KeyError(oid)


def body_not_dto(s):
    op(s, 'createGoal')['requestBody']['content']['application/json']['schema'] = {'$ref': '#/components/schemas/GoalDetailVO'}


def write_without_idempotency(s):
    o = op(s, 'updateGoal')
    o['parameters'] = [p for p in o['parameters'] if p.get('$ref', '').split('/')[-1] not in {'IdempotencyKey', 'OptionalIdempotencyKey'}]


def legacy_receipt_with_optional_idempotency(s):
    receipt = op(s, 'getArchiveGoalResult')
    for p in receipt['parameters']:
        if p.get('$ref', '').endswith('/IdempotencyKey'):
            p['$ref'] = '#/components/parameters/OptionalIdempotencyKey'


def code_status_mismatch(s):
    op(s, 'createDayPlan')['x-problem-codes']['409'].append('VALIDATION_FAILED')


def untyped_schema(s):
    s['components']['schemas']['BrokenVO'] = {'description': 'no type'}


def object_without_properties(s):
    s['components']['schemas']['EmptyVO'] = {'type': 'object'}


def shared_declares_channel_forbidden(s):
    op(s, 'getDayPlan')['x-problem-codes']['403'].insert(0, 'CHANNEL_FORBIDDEN')


def single_channel_missing_channel_forbidden(s):
    codes = op(s, 'deleteGoal')['x-problem-codes']['403']
    codes.remove('CHANNEL_FORBIDDEN')


def mcp_only_without_tool(s):
    op(s, 'archiveGoal')['security'] = [{'mcpBearer': []}]


MUTATIONS = [body_not_dto, write_without_idempotency, legacy_receipt_with_optional_idempotency,
             code_status_mismatch, untyped_schema,
             object_without_properties, shared_declares_channel_forbidden,
             single_channel_missing_channel_forbidden, mcp_only_without_tool]

for mutate in MUTATIONS:
    spec = copy.deepcopy(base)
    mutate(spec)
    with tempfile.TemporaryDirectory() as directory:
        path = os.path.join(directory, 'openapi.yaml')
        with open(path, 'w', encoding='utf-8') as output:
            yaml.safe_dump(spec, output, allow_unicode=True, sort_keys=False)
        try:
            r = subprocess.run([sys.executable, os.path.join(HERE, 'contract-checks.py'), path],
                               capture_output=True, text=True, timeout=30)
        except subprocess.TimeoutExpired as error:
            diagnostic = (error.stderr or b'').decode(errors='replace')
            sys.exit(f'{mutate.__name__}: contract checker timed out: {error}: {diagnostic}')
        except OSError as error:
            sys.exit(f'{mutate.__name__}: contract checker failed: {error}')
        if r.returncode != 1 or r.stderr.strip() or not any(line.startswith('ERROR ') for line in r.stdout.splitlines()):
            sys.exit(f'{mutate.__name__}: expected contract rejection, exit {r.returncode}: {r.stderr or r.stdout}')
    print(f'== {mutate.__name__} (exit {r.returncode})')
    for line in r.stdout.splitlines():
        if line.startswith('ERROR'):
            print(line)
