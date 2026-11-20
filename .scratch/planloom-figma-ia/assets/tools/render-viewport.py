"""从仓库根目录运行：python3 render-viewport.py formal|candidate [--wide] [Page ...]。"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import re
import shutil
import subprocess
import sys

root = Path.cwd()
assets = Path(__file__).resolve().parents[1]
source = Path('.scratch/planloom-clarify/assets/goal-detail-build')
cli = root / 'docs/design/frontend/tools/openpencil.sh'
mode, *selected = sys.argv[1:]
if mode not in ('formal', 'candidate'):
    raise SystemExit('请选择 formal 或 candidate')
wide = '--wide' in selected
selected = [page for page in selected if page != '--wide']
size = (1440, 900) if wide else (1366, 768)
variant_folder = ('wide-' if wide else 'narrow-') + mode
baseline = '51a08888885e78beb175146d8a2b90f1b48fcf96'
destination = assets / 'review' / variant_folder
destination.mkdir(exist_ok=True)
logs = assets / 'gates' / variant_folder
logs.mkdir(exist_ok=True)
placement = (assets / 'tools/place-narrow.js').read_text()


def execute(*arguments):
    result = subprocess.run(arguments, capture_output=True, text=True)
    if result.returncode or re.search(r'^✗', result.stdout, re.MULTILINE):
        raise RuntimeError(result.stdout[-3000:] + result.stderr[-3000:])
    return result.stdout


with TemporaryDirectory(prefix='planloom-narrow-') as temporary:
    work = Path(temporary)
    for original in source.iterdir():
        target = work / original.name
        if mode == 'formal':
            target.write_bytes(subprocess.check_output(['git', 'show', f'{baseline}:{original}']))
        else:
            shutil.copyfile(original, target)
        if target.suffix == '.mjs':
            text = re.sub(r'(jsx: \(\) => \w+\(\{ )width: (?:1440|W|w), (?:height: [^,]+, )?(?=name)',
                          rf'\g<1>width: {size[0]}, height: {size[1]}, ', target.read_text())
            if not wide and mode == 'formal' and target.name == 'day-versions.mjs':
                text = text.replace('scroll: 616', 'scroll: 484')
            target.write_text(text)
    execute('node', work / 'build.mjs', '--snapshot', work / 'all.json')
    original = json.loads((assets / ('baseline/formal.json' if mode == 'formal' else 'gates/candidate.json')).read_text())['boards']
    boards = json.loads((work / 'all.json').read_text())['boards']
    seed = work / 'seed.fig'
    # 三套 JSX 的组件 Body 相同。复用含所有组件和插槽的 57 票局部构建，以免重新造一套组件。
    shutil.copyfile(assets / 'baseline/ticket57-settings.fig', seed)
    execute(cli, 'eval', seed, '-c', '''(()=>{const p=figma.createPage();p.name="Narrow Review";
      figma.root.children.find(n=>n.name==="settings").remove();return p.name})()''', '-w')
    page_id = next(p['id'] for p in json.loads(execute(cli, 'pages', seed, '--json')) if p['name'] == 'Narrow Review')

    def render(page):
        if mode == 'candidate' and page == 'settings':
            return  # 设置的全部状态已有原生双视口，由整站门禁覆盖。
        items = {n: b['jsx'] for n, b in boards.items() if b['page'] == page and ' / 变体 / ' in n
                 and re.search(rf'^<Frame [^>]*w=\{{{size[0]}\}} h=\{{{size[1]}\}}', b['jsx'])
                 and (not wide or not re.search(r'^<Frame [^>]*w=\{1440\} h=\{900\}', original[n]['jsx']))}
        if not items:
            return
        file = work / (page + '.fig')
        shutil.copyfile(seed, file)
        args = work / (page + '.json')
        args.write_text(json.dumps(dict(parent_id=page_id, x=0, y=0,
            jsx='<Frame name="Batch narrow" w={1} h={1}>' + ''.join(items.values()) + '</Frame>')))
        execute(cli, 'tool', 'call', 'render', file, '--args-file', args, '--json', '-w')
        code = placement.replace('EXPECTED_COUNT', str(len(items))).replace('1506', str(size[0] + 140)).replace('* 900', f'* {size[1] + 132}')
        execute(cli, 'eval', file, '-c', code, '-w')
        with (logs / (page + '.log')).open('w') as log:
            subprocess.run(['node', root / 'docs/design/frontend/tools/check-text.mjs', file, destination,
                            '--boards', *items], stdout=log, stderr=subprocess.STDOUT, check=True)
        execute(cli, '--script', assets / 'tools/layout.mjs', file, logs / (page + '.json'), 'Narrow Review')
        print(page, len(items), flush=True)

    with ThreadPoolExecutor(2) as pool:
        list(pool.map(render, selected or dict.fromkeys(b['page'] for b in boards.values())))
