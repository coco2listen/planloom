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
base = yaml.safe_load(open(sys.argv[1], encoding='utf-8'))


def op(spec, oid):
    for methods in spec['paths'].values():
        for o in methods.values():
            if o['operationId'] == oid:
                return o
    raise KeyError(oid)


def body_not_dto(s):
    op(s, 'createGoal')['requestBody']['content']['application/json']['schema'] = {'$ref': '#/components/schemas/GoalDetailVO'}


def write_without_idempotency(s):
    o = op(s, 'updateGoal')
    o['parameters'] = [p for p in o['parameters'] if p.get('$ref', '').split('/')[-1] != 'IdempotencyKey']


def code_status_mismatch(s):
    op(s, 'replaceDraft')['x-problem-codes']['409'].append('VALIDATION_FAILED')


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


MUTATIONS = [body_not_dto, write_without_idempotency, code_status_mismatch, untyped_schema,
             object_without_properties, shared_declares_channel_forbidden,
             single_channel_missing_channel_forbidden, mcp_only_without_tool]

for mutate in MUTATIONS:
    spec = copy.deepcopy(base)
    mutate(spec)
    with tempfile.NamedTemporaryFile('w', suffix='.yaml', delete=False, encoding='utf-8') as f:
        yaml.safe_dump(spec, f, allow_unicode=True, sort_keys=False)
    r = subprocess.run([sys.executable, os.path.join(HERE, 'contract-checks.py'), f.name], capture_output=True, text=True)
    os.unlink(f.name)
    print(f'== {mutate.__name__} (exit {r.returncode})')
    for line in r.stdout.splitlines():
        if line.startswith('ERROR'):
            print(line)
