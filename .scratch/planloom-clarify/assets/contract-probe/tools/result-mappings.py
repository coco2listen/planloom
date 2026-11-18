"""由契约推导 *Result → com.planloom.common.result.Result<T> 的 schemaMappings，--check 时与 pom.xml 比对。"""
import re, sys, yaml

spec = yaml.safe_load(open(sys.argv[1]))
lines = []
for name, sch in spec['components']['schemas'].items():
    if not name.endswith('Result'):
        continue
    data = sch['properties']['data']
    refs = [data] + data.get('anyOf', [])
    ref = next((d['$ref'] for d in refs if '$ref' in d), None)
    t = 'java.lang.Void' if ref is None else 'com.planloom.generated.model.' + ref.split('/')[-1]
    lines.append(f'<schemaMapping>{name}=com.planloom.common.result.Result&lt;{t}&gt;</schemaMapping>')
lines.append('<schemaMapping>ResultCode=com.planloom.common.result.ResultCode</schemaMapping>')
if len(sys.argv) > 2 and sys.argv[2] == '--check':
    pom = open(sys.argv[3]).read()
    actual = re.findall(r'<schemaMapping>.*?</schemaMapping>', pom)
    missing, extra = set(lines) - set(actual), set(actual) - set(lines)
    for m in sorted(missing): print('MISSING', m)
    for e in sorted(extra): print('EXTRA', e)
    sys.exit(1 if missing or extra else 0)
print('\n'.join(lines))
