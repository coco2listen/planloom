// Components 页：令牌说明与组件主件。每个 section 单独 render 一次，便于定位错误。
import { el, Frame, T, Icon, Svg, col, rad, dv, hex, textRef, visRef, raw } from './lib.mjs'

const props = (list) => raw(JSON.stringify(list))
const Set = (name, p, ...kids) =>
  el('ComponentSet', { name, flex: p.flex ?? 'row', wrap: p.flex ? undefined : true, gap: 16, rowGap: p.flex ? undefined : 16, p: 16, w: p.w ?? 'hug', h: 'hug', bg: '#FFFFFF', stroke: '#E6E8E8', rounded: 10, items: 'start', properties: p.properties ? props(p.properties) : undefined }, ...kids)
const Comp = (name, p, ...kids) => el('Component', { name, ...p }, ...kids)

function section(title, note, ...body) {
  return Frame(
    { name: `Section/${title}`, flex: 'col', gap: 12, w: 'hug', h: 'hug' },
    T(title, { size: 'xl', weight: 600 }),
    note ? T(note, { size: 'sm', color: 'muted-foreground', w: 1100 }) : null,
    // 组件集单独包一层，避免创建时被插到分区标题之前
    Frame({ name: 'Body', flex: 'col', gap: 16, w: 'hug', h: 'hug' }, ...body),
  )
}

// ---------- 令牌说明 ----------
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { HERE } from './lib.mjs'
const TOKENS = JSON.parse(readFileSync(join(HERE, 'tokens.tokens.json'), 'utf8'))

function colorTokens() {
  const names = Object.keys(TOKENS.color).filter((k) => !k.startsWith('$'))
  return section(
    'Tokens/Color',
    '颜色令牌（Planloom 集合，Light 模式）。色板填充绑定对应变量；前端经 openpencil tokens --format tailwind 导出为 --color-*。',
    Frame(
      { name: 'Swatches', grid: true, columns: 'repeat(6, 176px)', gap: 12, w: 'hug', h: 'hug' },
      names.map((n) =>
        Frame(
          { name: `Swatch/${n}`, flex: 'col', gap: 6, w: 176, h: 'hug' },
          Frame({ name: 'Chip', w: 'fill', h: 44, rounded: rad('md'), bg: col(n), stroke: col('border') }),
          T(`color/${n}`, { size: 'xs', weight: 500, w: 'fill' }),
          T(TOKENS.color[n].$value + (TOKENS.color[n].$description ? ` · ${TOKENS.color[n].$description}` : ''), { size: 'xs', color: 'muted-foreground', w: 'fill' }),
        ),
      ),
    ),
  )
}

function typeTokens() {
  const sizes = ['xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl']
  const usage = {
    xs: '徽标、辅助说明、进度标签',
    sm: '面包屑、元信息、时间与来源、属性标签',
    base: '正文、按钮、里程碑名称',
    md: '导航、待确认变更标题',
    lg: '分区标题',
    xl: '进度数值、弹窗标题',
    '2xl': '日期对照数值、品牌名',
    '3xl': '页面标题（目标名称）',
  }
  return section(
    'Tokens/Typography',
    '唯一字体族 PingFang SC；字重只用 400 / 500 / 600（font-weight/normal、medium、semibold）。字号与行高成对绑定 text/<名> 与 leading/<名>（导出为 --text-* 与 --leading-*，前端写 text-sm leading-sm）。数值与日期用 PingFang SC 默认比例数字，前端不加 tabular-nums（与设计 PNG 像素比对一致）；需要对齐的数字列用固定列宽右对齐。每行三种字重都实际导出核对。',
    Frame(
      { name: 'Type scale', flex: 'col', gap: 0, w: 'hug', h: 'hug', bg: col('card'), stroke: col('border'), rounded: rad('lg') },
      sizes.map((s) =>
        Frame(
          { name: `Type/${s}`, flex: 'row', items: 'center', gap: 24, px: 16, py: 10, w: 'hug', h: 'hug', strokeWeights: { top: 0, right: 0, bottom: 1, left: 0 }, stroke: col('divider') },
          Frame(
            { name: 'Meta', flex: 'col', gap: 0, w: 220, h: 'hug' },
            T(`text/${s} · ${TOKENS.text[s].$value.value}/${TOKENS.leading[s].$value.value}`, { size: 'sm', weight: 500 }),
            T(usage[s], { size: 'xs', color: 'muted-foreground' }),
          ),
          [400, 500, 600].map((w) => T(`${w} 目标详情 Java 46 小时 2027-03-31`, { size: s, weight: w, name: `Sample ${w}` })),
        ),
      ),
    ),
  )
}

function shapeTokens() {
  const radii = Object.entries(TOKENS.radius).filter(([k]) => !k.startsWith('$'))
  const spaces = Object.entries(TOKENS.spacing).filter(([k]) => !k.startsWith('$'))
  return section(
    'Tokens/Radius & Spacing',
    '圆角：卡片 radius/lg，按钮与内层区域 radius/md，胶囊与徽标 radius/full。间距按 4 的倍数；页面左右外边距 32、卡片内边距 16、卡片间距 16、主栏与信息栏间距 24、信息栏宽 spacing/aside。只有细边框，不用阴影。控制层半档为既成控制间距，随令牌导出：control-gap 6（控制内图标与文字）、control-x 14（文字控制左右）、control-pad 10（输入框与紧凑控制左右）、micro 2（行隙）。派生与光学例外保留原值：9px 为列表行内容左内边距 12 减 3px 选中条（两行行上下内边距同），58px 为悬停说明高 50 加 8，7px（待确认变更卡模块间距）与 18px（阶段路线左右内边距）为光学例外。',
    Frame(
      { name: 'Radius', flex: 'row', gap: 16, w: 'hug', h: 'hug' },
      radii.map(([k, t]) =>
        Frame(
          { name: `Radius/${k}`, flex: 'col', gap: 6, w: 120, h: 'hug' },
          Frame({ name: 'Box', w: 120, h: 64, bg: col('muted'), stroke: col('border-strong'), rounded: rad(k) }),
          T(`radius/${k} · ${t.$value.value}px`, { size: 'xs', w: 'fill' }),
        ),
      ),
    ),
    Frame(
      { name: 'Spacing', flex: 'col', gap: 6, w: 'hug', h: 'hug' },
      spaces.map(([k, t]) =>
        Frame(
          { name: `Spacing/${k}`, flex: 'row', items: 'center', gap: 12, w: 'hug', h: 'hug' },
          T(`spacing/${k}`, { size: 'xs', w: 120 }),
          Frame({ name: 'Bar', w: Math.min(t.$value.value, 440), h: 8, bg: col('primary'), rounded: rad('xs') }),
          T(`${t.$value.value}px`, { size: 'xs', color: 'muted-foreground' }),
        ),
      ),
    ),
  )
}

// ---------- 组件 ----------
const loader = (color) => Icon('loader-circle', 16, color)

function button() {
  const spec = {
    Primary: { states: ['Default', 'Hover', 'Pressed', 'Focus', 'Disabled', 'Loading'] },
    Secondary: { states: ['Default', 'Hover', 'Pressed', 'Focus', 'Disabled', 'Loading'] },
    Ghost: { states: ['Default', 'Hover', 'Pressed', 'Focus', 'Disabled'] },
    Danger: { states: ['Default', 'Hover', 'Pressed', 'Focus', 'Disabled'] },
    DangerSolid: { states: ['Default', 'Hover', 'Pressed', 'Focus', 'Disabled', 'Loading'] },
    Link: { states: ['Default', 'Hover', 'Focus', 'Disabled'] },
  }
  const look = (v, s) => {
    const dis = s === 'Disabled'
    const ring = s === 'Focus' ? { strokes: [{ color: hex('ring'), weight: 2, align: 'outside' }] } : {}
    switch (v) {
      case 'Primary':
        return { bg: dis ? col('disabled') : col(s === 'Hover' ? 'primary-hover' : s === 'Pressed' ? 'primary-pressed' : 'primary'), fg: dis ? 'subtle-foreground' : 'primary-foreground', weight: 500, ...ring }
      case 'DangerSolid':
        return { bg: dis ? col('disabled') : col(s === 'Hover' || s === 'Pressed' ? 'destructive-hover' : 'destructive'), fg: dis ? 'subtle-foreground' : 'primary-foreground', weight: 500, ...ring }
      case 'Secondary':
        return { bg: dis ? col('disabled') : col(s === 'Hover' ? 'secondary' : s === 'Pressed' ? 'secondary-pressed' : 'card'), stroke: dis ? undefined : col('border-strong'), fg: dis ? 'subtle-foreground' : 'foreground', weight: 400, ...ring }
      case 'Ghost':
        return { bg: s === 'Hover' ? col('secondary') : s === 'Pressed' ? col('secondary-pressed') : undefined, fg: dis ? 'subtle-foreground' : 'foreground-soft', weight: 400, ...ring }
      case 'Danger':
        return { bg: s === 'Hover' || s === 'Pressed' ? col('destructive-soft') : undefined, fg: dis ? 'subtle-foreground' : s === 'Hover' || s === 'Pressed' ? 'destructive-hover' : 'destructive', weight: 400, ...ring }
      case 'Link':
        return { fg: dis ? 'subtle-foreground' : s === 'Hover' ? 'primary-hover' : 'primary', weight: 400, underline: s === 'Hover', ...ring }
    }
  }
  const kids = []
  for (const [v, { states }] of Object.entries(spec))
    for (const s of states) {
      const l = look(v, s)
      const link = v === 'Link'
      kids.push(
        Comp(
          `Variant=${v}, State=${s}`,
          { flex: 'row', items: 'center', justify: 'center', gap: dv('spacing/control-gap'), h: link ? 24 : 32, w: 'hug', px: link ? 2 : dv('spacing/control-x'), rounded: rad('md'), bg: l.bg, stroke: l.stroke, strokes: l.strokes },
          s === 'Loading' ? loader(l.fg) : null,
          T(s === 'Loading' && v === 'Primary' ? '执行中…' : '按钮', { size: link ? 'sm' : 'base', weight: l.weight, color: l.fg, prop: 'label', name: 'Label', textDecoration: l.underline ? 'underline' : undefined }),
        ),
      )
    }
  return section(
    'Button',
    '高 32、圆角 radius/md、左右内边距 14；Link 为行内文字按钮。Primary 每个区域至多一个；Danger 为危险文字按钮，DangerSolid 只用于危险确认弹窗。禁用态无悬停；Loading 只禁用会重复提交的按钮。',
    Set('Button', { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '按钮' }], w: 1180 }, kids),
  )
}

function iconButton() {
  const icons = { More: 'ellipsis', Close: 'x', Pencil: 'pencil', ChevronLeft: 'chevron-left', ChevronRight: 'chevron-right', Calendar: 'calendar', CalendarDays: 'calendar-days', Trash: 'trash-2' }
  const kids = []
  for (const [k, icon] of Object.entries(icons))
    for (const v of ['Outline', 'Plain'])
      for (const s of ['Default', 'Hover', 'Focus', 'Disabled']) {
        const size = v === 'Outline' ? 32 : 28
        kids.push(
          Comp(
            `Icon=${k}, Variant=${v}, State=${s}`,
            {
              flex: 'row', items: 'center', justify: 'center', w: size, h: size, rounded: rad('md'),
              bg: s === 'Hover' ? col('secondary') : v === 'Outline' ? col('card') : undefined,
              stroke: v === 'Outline' ? col('border-strong') : undefined,
              strokes: s === 'Focus' ? [{ color: hex('ring'), weight: 2, align: 'outside' }] : undefined,
            },
            Icon(icon, 16, s === 'Disabled' ? 'subtle-foreground' : s === 'Hover' ? 'foreground' : 'foreground-soft'),
          ),
        )
      }
  return section('IconButton', '图标按钮：Outline 32×32 用于页头，Plain 28×28 用于行内（更多、编辑、关闭）。图标 16px、Lucide 线性。ChevronLeft / ChevronRight / CalendarDays 用于日计划的日期切换与日期选择（Hover 120ms、Pressed 80ms）。Pencil / Trash 用于草稿计划项的编辑与删除。', Set('IconButton', { w: 1180 }, kids))
}

function badge() {
  const tones = {
    Info: { soft: ['info-soft', 'info-foreground'], solid: ['info-foreground', 'primary-foreground'] },
    Success: { soft: ['success-soft', 'success-foreground'], solid: ['success-foreground', 'primary-foreground'] },
    Neutral: { soft: ['neutral-soft', 'neutral-foreground'], solid: ['neutral-foreground', 'primary-foreground'] },
    Warning: { soft: ['warning-soft', 'warning'], solid: ['warning', 'primary-foreground'] },
    Danger: { soft: ['destructive-soft', 'destructive-hover'], solid: ['destructive', 'primary-foreground'] },
  }
  const kids = []
  for (const [t, c] of Object.entries(tones))
    for (const st of ['Soft', 'Solid'])
      for (const sz of ['Sm', 'Md']) {
        const [bg, fg] = c[st.toLowerCase()]
        kids.push(
          Comp(
            `Tone=${t}, Style=${st}, Size=${sz}`,
            { flex: 'row', items: 'center', h: sz === 'Sm' ? 20 : 24, w: 'hug', px: sz === 'Sm' ? dv('spacing/2') : dv('spacing/control-pad'), rounded: rad('full'), bg: col(bg) },
            T('状态', { size: sz === 'Sm' ? 'xs' : 'sm', weight: 400, color: fg, prop: 'label', name: 'Label' }),
          ),
        )
      }
  return section('Badge', '状态徽标与提示标签。Sm 用于列表与卡片内，Md 用于页头；列表类页面用 Soft、对象详情页页头用 Solid（状态徽标规范）。语义：Info 进行中，Success 已完成/已达成，Neutral 未开始/未达成/已取消，Warning 待确认与提醒，Danger 失效与错误。Solid 的 Info 与 Success 底色用同族 foreground 令牌，保证白字对比度不低于 4.5:1；其余 Solid 底色本身已够深。', Set('Badge', { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '状态' }], w: 1180 }, kids))
}


function input() {
  const look = {
    Default: { stroke: col('border-strong') },
    Focus: { stroke: col('primary'), strokes: [{ color: hex('ring'), weight: 2, align: 'outside' }] },
    Error: { stroke: col('destructive') },
    Disabled: { bg: col('disabled') },
  }
  const field = (kind, st, l) =>
    Comp(
      `Kind=${kind}, State=${st}`,
      { flex: 'row', items: kind === 'Textarea' ? 'start' : 'center', gap: 8, w: 320, h: kind === 'Textarea' ? 80 : 32, px: dv('spacing/control-pad'), py: kind === 'Textarea' ? 6 : 0, rounded: rad('md'), bg: l.bg ?? col('card'), stroke: l.stroke, strokes: l.strokes },
      T('值', { size: 'base', color: st === 'Disabled' ? 'subtle-foreground' : 'foreground', prop: 'value', name: 'Value', w: 'fill' }),
      kind === 'Select' ? Icon('chevron-down', 16, 'muted-foreground') : kind === 'Date' ? Icon('calendar', 16, 'muted-foreground') : null,
    )
  const kids = []
  for (const kind of ['Input', 'Textarea', 'Select', 'Date']) for (const [st, l] of Object.entries(look)) kids.push(field(kind, st, l))
  return section(
    'Field/Input',
    '表单控件：文本框、多行文本、下拉选择、日期（日历弹层为 shadcn Calendar，中文、周一开始）。高 32，多行 80；Focus 为主色描边加外轮廓，Error 为危险色描边。占位文字用 subtle-foreground。',
    Set('Field/Input', { properties: [{ id: 'value', name: 'Value', type: 'TEXT', defaultValue: '值' }], w: 1400 }, kids),
  )
}

function choice() {
  return section(
    'Choice',
    '单选项：用于同字段冲突二选一等。Checked 为选中。',
    Set(
      'Choice',
      { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '选项' }, { id: 'meta', name: 'Meta', type: 'TEXT', defaultValue: '说明' }] },
      ['True', 'False'].map((c) =>
        Comp(
          `Checked=${c}`,
          { flex: 'row', items: 'start', gap: 10, w: 380, h: 'hug', p: 10, rounded: rad('md'), bg: c === 'True' ? col('accent') : col('card'), stroke: c === 'True' ? col('primary') : col('border') },
          Frame(
            { name: 'Radio wrap', flex: 'row', items: 'center', justify: 'center', w: 24, h: 24 },
            Frame({ name: 'Radio', flex: 'row', items: 'center', justify: 'center', w: 16, h: 16, rounded: rad('full'), stroke: c === 'True' ? col('primary') : col('border-strong'), strokeWidth: 1.5, bg: col('card') }, c === 'True' ? Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: col('primary') }) : null),
          ),
          Frame({ name: 'Body', flex: 'col', gap: 0, w: 'fill', h: 'hug' }, T('选项', { size: 'base', prop: 'label', name: 'Label', w: 'fill' }), T('说明', { size: 'xs', color: 'muted-foreground', prop: 'meta', name: 'Meta', w: 'fill' })),
        ),
      ),
    ),
  )
}

function menu() {
  const kids = []
  for (const tone of ['Default', 'Danger'])
    for (const st of ['Default', 'Hover', 'Disabled'])
      kids.push(
        Comp(
          `Tone=${tone}, State=${st}`,
          { flex: 'row', items: 'center', w: 150, h: 32, px: dv('spacing/control-pad'), rounded: rad('sm'), bg: st === 'Hover' ? col(tone === 'Danger' ? 'destructive-soft' : 'secondary') : undefined },
          T('菜单项', { size: 'base', color: st === 'Disabled' ? 'subtle-foreground' : tone === 'Danger' ? (st === 'Hover' ? 'destructive-hover' : 'destructive') : 'foreground', prop: 'label', name: 'Label', w: 'fill' }),
        ),
      )
  return section(
    'Menu/Item',
    '更多菜单项：菜单容器白底、radius/md、细边框、内边距 4；只列已定稿的操作，危险操作用 Danger 并放在最后。',
    Set('Menu/Item', { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '菜单项' }] }, kids),
  )
}

const ALERT = {
  Info: ['info-soft', 'info-foreground', 'info'],
  Success: ['success-soft', 'success-foreground', 'circle-check'],
  Warning: ['warning-soft', 'warning', 'triangle-alert'],
  Danger: ['destructive-soft', 'destructive-hover', 'circle-x'],
  Neutral: ['muted', 'foreground-soft', 'lock'],
}
function alert() {
  return section(
    'Alert',
    '提示条：页面级与卡片内的状态说明（已暂停、已取消只读、服务不可用、待确认变更可能已失效、保存失败、结果待核实等）。需要处理的错误不用一闪而过的 Toast。',
    Set(
      'Alert',
      { properties: [{ id: 'text', name: 'Text', type: 'TEXT', defaultValue: '提示' }] },
      Object.entries(ALERT).map(([k, [bg, fg, icon]]) =>
        Comp(
          `Tone=${k}`,
          { flex: 'row', items: 'start', gap: 8, w: 520, h: 'hug', px: 12, py: 8, rounded: rad('md'), bg: col(bg) },
          Frame({ name: 'Icon wrap', flex: 'row', items: 'center', w: 16, h: 20 }, Icon(icon, 16, fg)),
          T('提示', { size: 'sm', color: fg, prop: 'text', name: 'Text', w: 'fill' }),
        ),
      ),
    ),
  )
}

function toast() {
  return section(
    'Toast',
    '操作成功的轻量反馈，显示在页面顶部居中，约 160ms 淡入，可自动隐藏。',
    Set(
      'Toast',
      { properties: [{ id: 'text', name: 'Text', type: 'TEXT', defaultValue: '已完成' }] },
      Comp('Tone=Success', { flex: 'row', items: 'center', gap: 8, w: 'hug', h: 40, px: 14, rounded: rad('md'), bg: col('card'), stroke: col('border-strong') }, Icon('circle-check', 16, 'success-foreground'), T('已完成', { size: 'base', prop: 'text', name: 'Text' })),
    ),
  )
}

function skeleton() {
  return section(
    'Skeleton',
    '加载占位：浅灰块，不显示假数据；只替换正在加载的区域，不锁死整页。',
    Set(
      'Skeleton',
      {},
      Comp('Shape=Line', { w: 200, h: 12, rounded: rad('xs'), bg: col('muted') }),
      Comp('Shape=Block', { w: 200, h: 56, rounded: rad('md'), bg: col('muted') }),
    ),
  )
}


// 居中确认弹窗：Body 与 Actions 是插槽（实例内容由构建脚本移入）；普通、危险、仅告知由 Actions 中的按钮区分
function dialogConfirm() {
  const slot = (name, p) => Frame({ name, flex: p.flex, gap: p.gap, w: p.w, h: p.h ?? 'hug', items: p.items }, T('插槽', { size: 'sm', color: 'subtle-foreground', name: 'Placeholder' }))
  return section(
    'Dialog/Confirm',
    '居中确认弹窗（业务状态变化、取消与删除、需要确认操作后果的场景）：白底、radius/lg、1px 边框、内边距 24、模块间距 16；标题 16 Semibold，说明 13，辅助 12；高度随内容。先放需要确认的核心事实（Dialog/Fact），再放风险与关联影响（Dialog/Group 分组清单）。页脚左侧为可选说明（如「确认后可以撤销」「取消后不可恢复」），右侧 Actions 插槽：普通确认 = Secondary + Primary，危险确认 = Secondary + DangerSolid，仅告知 = Primary。遮罩 color/overlay（10%）。交互：打开 180ms 淡入并上移 4px，关闭 140ms 淡出；Esc 关闭；焦点锁定在弹窗内，初始焦点放在安全操作（取消/返回），关闭后回到触发元素；提交中主按钮为 Loading 并阻止重复提交，只有成功后才关闭，失败时保留内容并在 Body 内显示 Alert；内容超过视口时限制最大高度，只滚动 Body，标题与页脚保持可见。表单类弹窗（成果证明记录、编辑里程碑）不套用本结构。OpenPencil 0.16.0 的 Behaviours/Preview 未验证，以上交互为设计说明。',
    Set(
      'Dialog/Confirm',
      {
        properties: [
          { id: 'title', name: 'Title', type: 'TEXT', defaultValue: '标题' },
          { id: 'desc', name: 'Description', type: 'TEXT', defaultValue: '说明' },
          { id: 'showDesc', name: 'ShowDescription', type: 'BOOLEAN', defaultValue: 'true' },
          { id: 'note', name: 'FooterNote', type: 'TEXT', defaultValue: '页脚说明' },
          { id: 'showNote', name: 'ShowFooterNote', type: 'BOOLEAN', defaultValue: 'true' },
        ],
      },
      [['Default', 520], ['Compact', 440]].map(([k, w]) =>
        Comp(
          `Size=${k}`,
          { flex: 'col', gap: 16, w, h: 'hug', p: 24, bg: col('card'), stroke: col('border'), rounded: rad('lg') },
          Frame(
            { name: 'Header', flex: 'row', items: 'start', gap: 12, w: 'fill', h: 'hug' },
            Frame(
              { name: 'Heading', flex: 'col', gap: dv('spacing/micro'), w: 'fill', h: 'hug' },
              T('标题', { size: 'lg', weight: 600, prop: 'title', name: 'Title', w: 'fill' }),
              T('说明', { size: 'sm', color: 'foreground-soft', name: 'Description', w: 'fill', propertyRefs: raw('[{propertyId:"desc",field:"TEXT"},{propertyId:"showDesc",field:"VISIBLE"}]') }),
            ),
            el('Instance', { of: 'IconButton', Icon: 'Close', Variant: 'Plain', State: 'Default' }),
          ),
          slot('Slot/Body', { flex: 'col', gap: 16, w: 'fill' }),
          // 页脚整体靠右：隐藏页脚说明时 Actions 仍靠右，不依赖说明占位
          Frame(
            { name: 'Footer', flex: 'row', items: 'center', justify: 'end', gap: 12, w: 'fill', h: 'hug' },
            T('页脚说明', { size: 'xs', color: 'muted-foreground', name: 'Footer note', w: 'fill', propertyRefs: raw('[{propertyId:"note",field:"TEXT"},{propertyId:"showNote",field:"VISIBLE"}]') }),
            slot('Slot/Actions', { flex: 'row', gap: 8, w: 'hug', h: 32, items: 'center' }),
          ),
        ),
      ),
    ),
  )
}

function dialogParts() {
  return section(
    'Dialog/Parts',
    'Dialog/Fact：确认弹窗的首要事实（如完成标准、取消后的结果），浅灰底 radius/md。Dialog/Group：分组清单的一行，左侧组名与数量（13 Medium），右侧对象名称逐行列出（13 Regular），组间用 color/divider 细线；Toggle 用于折叠较长的组（「查看另外 N 个…」，箭头 160ms 旋转 180°，内容高度 200ms 展开）。',
    Set(
      'Dialog/Fact',
      { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '完成标准' }, { id: 'showLabel', name: 'ShowLabel', type: 'BOOLEAN', defaultValue: 'true' }, { id: 'text', name: 'Text', type: 'TEXT', defaultValue: '事实' }] },
      Comp('State=Default', { flex: 'col', gap: 2, w: 472, h: 'hug', px: 14, py: 10, bg: col('muted'), rounded: rad('md') }, T('完成标准', { size: 'xs', color: 'muted-foreground', name: 'Label', propertyRefs: raw('[{propertyId:"label",field:"TEXT"},{propertyId:"showLabel",field:"VISIBLE"}]') }), T('事实', { size: 'base', weight: 500, prop: 'text', name: 'Text', w: 'fill' })),
    ),
    Set(
      'Dialog/Group',
      {
        properties: [
          { id: 'label', name: 'Label', type: 'TEXT', defaultValue: '分组' },
          { id: 'count', name: 'Count', type: 'TEXT', defaultValue: '0' },
          { id: 'showCount', name: 'ShowCount', type: 'BOOLEAN', defaultValue: 'true' },
          { id: 'items', name: 'Items', type: 'TEXT', defaultValue: '对象' },
          { id: 'toggle', name: 'ToggleLabel', type: 'TEXT', defaultValue: '查看另外 0 个' },
        ],
      },
      ['None', 'Collapsed', 'Expanded'].map((tg) =>
        Comp(
          `Toggle=${tg}`,
          { flex: 'row', items: 'start', gap: 12, w: 472, h: 'hug', py: 4 },
          Frame({ name: 'Head', flex: 'row', items: 'center', gap: 6, w: 132, h: 'hug' }, T('分组', { size: 'sm', weight: 500, prop: 'label', name: 'Label' }), T('0', { size: 'sm', color: 'muted-foreground', name: 'Count', propertyRefs: raw('[{propertyId:"count",field:"TEXT"},{propertyId:"showCount",field:"VISIBLE"}]') })),
          Frame(
            { name: 'Values', flex: 'col', gap: 4, w: 'fill', h: 'hug' },
            T('对象', { size: 'sm', prop: 'items', name: 'Items', w: 'fill' }),
            tg === 'None' ? null : Frame({ name: 'Toggle', flex: 'row', items: 'center', gap: 4, w: 'hug', h: 20 }, T(tg === 'Expanded' ? '收起' : '查看另外 0 个', { size: 'sm', color: 'primary', prop: tg === 'Expanded' ? undefined : 'toggle', name: 'Toggle label' }), Icon(tg === 'Expanded' ? 'chevron-up' : 'chevron-down', 14, 'primary')),
          ),
        ),
      ),
    ),
  )
}

// 右侧浮层：变更历史「查看全部」等信息查看；无遮罩，宽 420，高度随内容
// 侧边浮层基础组件：查看、详情、轻量编辑都用它；无遮罩，宽 420（内容多时实例可放宽到 440），高度随内容
function popover() {
  const slot = (name, p) => Frame({ name, flex: p.flex, gap: p.gap, w: p.w, h: p.h ?? 'hug', items: p.items }, T('插槽', { size: 'sm', color: 'subtle-foreground', name: 'Placeholder' }))
  const kids = []
  for (const kind of ['View', 'Detail', 'Edit'])
    for (const st of ['Default', 'Loading'])
      kids.push(
        Comp(
          `Kind=${kind}, State=${st}`,
          { flex: 'col', gap: 16, w: 420, h: 'hug', p: 20, bg: col('card'), stroke: col('border'), rounded: rad('lg') },
          Frame(
            { name: 'Header', flex: 'row', items: 'center', gap: 8, w: 'fill', h: 'hug' },
            T('标题', { size: 'lg', weight: 600, prop: 'title', name: 'Title' }),
            kind === 'View' ? null : slot('Slot/Meta', { flex: 'row', gap: 6, w: 'hug', items: 'center' }),
            Frame({ name: 'Spacer', w: 'fill', h: 1 }),
            // 关闭按钮视觉 28×28，点击区域 36×36
            Frame({ name: 'Close hit area', flex: 'row', items: 'center', justify: 'center', w: 36, h: 36 }, el('Instance', { of: 'IconButton', Icon: 'Close', Variant: 'Plain', State: 'Default' })),
          ),
          st === 'Loading'
            ? Frame(
                { name: 'Loading', flex: 'col', gap: 12, w: 'fill', h: 'hug' },
                el('Instance', { of: 'Skeleton', Shape: 'Line', w: 'fill' }),
                el('Instance', { of: 'Skeleton', Shape: 'Line', w: 240 }),
                el('Instance', { of: 'Skeleton', Shape: 'Block', w: 'fill' }),
                el('Instance', { of: 'Skeleton', Shape: 'Block', w: 'fill' }),
              )
            : slot('Slot/Body', { flex: 'col', gap: 16, w: 'fill' }),
          kind === 'View' || st === 'Loading'
            ? null
            : Frame(
                // 与 Dialog/Confirm 相同：页脚整体靠右，Detail 没有页脚说明也不用占位
                { name: 'Footer', flex: 'row', items: 'center', justify: 'end', gap: 12, w: 'fill', h: 'hug' },
                kind === 'Edit' ? T('页脚说明', { size: 'xs', color: 'muted-foreground', prop: 'note', name: 'Footer note', w: 'fill' }) : null,
                slot('Slot/Actions', { flex: 'row', gap: 8, w: 'hug', h: 32, items: 'center' }),
              ),
        ),
      )
  return section(
    'Popover/Panel',
    '侧边浮层（查看、详情、轻量编辑）：宽 420，内容多时可放宽到 440；白底、radius/lg、1px 边框、内边距 20、模块间距 16，无遮罩与阴影；高度随内容，最大不超过视口可用高度，超过时只滚动 Body，标题与底部操作保持可见。结构：顶部标题 + 状态（Slot/Meta）+ 关闭（点击区域 36×36）；主体为业务信息与分组（Slot/Body）；底部只放业务需要的操作（Slot/Actions）。Kind=View 只读查看（如变更历史），Detail 对象详情（如阶段详情），Edit 轻量编辑（如阶段名称与说明）；State=Loading 用骨架占位。定位：靠页面右侧（右缘对齐信息栏），贴近触发元素，向视口有空间的方向展开，距视口边缘至少 16。交互：打开时向左移入约 12px 并淡入 200ms，关闭时右移约 8px 并淡出 160ms；Hover 120ms 浅底，Pressed 80ms，Focus 用 color/ring 外轮廓；Esc 与关闭按钮关闭，关闭后焦点回到触发元素；点击外部时查看型与详情型直接关闭；编辑型（以及表单弹窗）有未保存修改时，点击外部与 Esc 不关闭、保留输入，页脚说明改为「有未保存的修改」，点「取消」或关闭按钮则直接放弃修改、不二次确认；不锁定页面滚动。Behaviours/Preview 未验证，以上为设计说明。',
    Set(
      'Popover/Panel',
      { properties: [{ id: 'title', name: 'Title', type: 'TEXT', defaultValue: '标题' }, { id: 'note', name: 'FooterNote', type: 'TEXT', defaultValue: '页脚说明' }] },
      kids,
    ),
  )
}

export const NAV_WIDTH = 694
export const NAV = [
  { key: 'day', label: '日计划', icon: 'calendar-clock' },
  { key: 'goals', label: '目标', icon: 'flag-triangle-right', count: 'warning' },
  { key: 'tasks', label: '任务', icon: 'list', count: 'warning' },
  { key: 'schedule', label: '作息', icon: 'moon-star' },
  { key: 'rules', label: '规则与决策', icon: 'git-fork', count: 'warning' },
  { key: 'stats', label: '统计', icon: 'chart-spline' },
]

function navItem() {
  const kids = []
  for (const it of NAV)
    for (const s of ['Default', 'Hover', 'Selected']) {
      const sel = s === 'Selected'
      kids.push(
        Comp(
          `Item=${it.key}, State=${s}`,
          { flex: 'row', items: 'center', gap: dv('spacing/control-gap'), h: 36, w: 'hug', px: dv('spacing/control-x'), rounded: rad('full'), bg: sel ? col('accent') : s === 'Hover' ? col('nav-hover') : undefined },
          Icon(it.icon, 18, sel ? 'accent-foreground' : 'foreground-soft'),
          T(it.label, { size: 'md', weight: sel ? 500 : 400, color: sel ? 'accent-foreground' : 'foreground', name: 'Label' }),
          it.count
            ? Frame(
                { name: 'Count', flex: 'row', items: 'center', justify: 'center', w: 18, h: 18, rounded: rad('full'), bg: col(it.count), propertyRefs: visRef('showCount') },
                T('1', { size: 'xs', weight: 500, color: 'primary-foreground', prop: 'count', name: 'Count value' }),
              )
            : null,
        ),
      )
    }
  return section(
    'Nav/Item',
    '主导航项（顶部居中胶囊）。「目标」「任务」「规则与决策」带待确认数量徽标，数量为 0 时隐藏（ShowCount）。徽标同为待处理语义，统一 Warning Solid 底 + 白字（与页内待确认提醒同族，对比度约 5.6:1），不用成功绿或危险红。',
    Set('Nav/Item', { properties: [{ id: 'count', name: 'Count', type: 'TEXT', defaultValue: '1' }, { id: 'showCount', name: 'ShowCount', type: 'BOOLEAN', defaultValue: 'true' }], w: 1180 }, kids),
  )
}

const CONN = {
  Connected: ['online', '已连接'],
  Unavailable: ['destructive', '服务不可用'],
  Error: ['warning-dot', '服务异常'],
}

function connection() {
  return section(
    'Status/Connection',
    '全局连接状态三态（07 Q8）：只读，不是按钮。',
    Set(
      'Status/Connection',
      {},
      Object.entries(CONN).map(([k, [c, label]]) =>
        Comp(`State=${k}`, { flex: 'row', items: 'center', gap: 8, h: 32, w: 'hug' }, Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: col(c) }), T(label, { size: 'md', name: 'Label' })),
      ),
    ),
  )
}

// setup 页（没有主导航）复用同一品牌标志几何，见 setup.mjs
export function brandMark(size = 28) {
  // 几何化的圆角字母 P：主笔画为品牌色，内侧交织路径为浅色
  return Svg('Mark', size, size, [
    { d: 'M7 25V9a4 4 0 0 1 4-4h4.5a7 7 0 0 1 0 14H12', stroke: hex('brand'), width: 5 },
    { d: 'M12 12.5h3.4', stroke: hex('brand-soft'), width: 2.4 },
  ])
}

function topBar() {
  const kids = []
  // 设置页不在主导航里，但右侧「设置」入口在 settings 页面为选中态；其他页面保持原样（不加内边距，像素不变）
  // rc（RulesCount）只给 rules 页做 Hidden 变体（ticket 19 收口决定）：其余页面与全部既有变体保持 RulesCount 显示，名称与像素不变
  // tc（TaskCount）只给 tasks 页做 Shown 变体（ticket 54 G11）：既有变体的「任务」徽标隐藏，名称与像素不变
  const variant = (it, ck, gc, rc, tc = 'Hidden') => {
    const onSettings = it.key === 'settings'
    // 待确认数量为 0 时徽标隐藏，导航变窄（每枚徽标 18 + 间距 6）
    const navW = NAV_WIDTH - (gc === 'Hidden' ? 24 : 0) - (rc === 'Hidden' ? 24 : 0) + (tc === 'Shown' ? 24 : 0)
    return Comp(
      `Page=${it.key}, Connection=${ck}, GoalCount=${gc}${rc === 'Hidden' ? ', RulesCount=Hidden' : ''}${tc === 'Shown' ? ', TaskCount=Shown' : ''}`,
      { flex: 'row', items: 'center', w: 1440, h: dv('spacing/topbar'), px: 40 },
      Frame(
        { name: 'Brand', flex: 'row', items: 'center', gap: 10, w: 'hug', h: 'hug' },
        brandMark(),
        T('Planloom', { size: '2xl', weight: 600, name: 'Brand name' }),
      ),
      Frame({ name: 'Spacer', w: 'fill', h: 1 }),
      // 导航绝对定位并水平居中约束：实例缩放到 1366 等宽度时仍以页面中心为中心（NAV_WIDTH 由构建末尾实测校验）
      Frame(
        { name: 'Nav', position: 'absolute', x: (1440 - navW) / 2, y: 6, constraints: { horizontal: 'center', vertical: 'center' }, flex: 'row', items: 'center', gap: 16, h: 44, w: 'hug', px: 4, rounded: rad('full'), bg: col('nav'), stroke: col('border') },
        NAV.map((n) =>
          el('Instance', {
            of: 'Nav/Item', Item: n.key, State: n.key === it.key ? 'Selected' : 'Default',
            ...(n.count ? { ShowCount: n.key === 'goals' ? gc !== 'Hidden' : n.key === 'tasks' ? tc === 'Shown' : rc !== 'Hidden', Count: '1' } : {}),
          }),
        ),
      ),
      Frame(
        { name: 'Right', flex: 'row', items: 'center', justify: 'end', gap: 20, w: 'hug', h: 'hug' },
        el('Instance', { of: 'Status/Connection', State: ck }),
        Frame({ name: 'Divider', w: 1, h: 18, bg: col('border') }),
        Frame(
          { name: 'Settings', flex: 'row', items: 'center', gap: 8, h: 32, w: 'hug', ...(onSettings ? { px: 10, rounded: rad('full'), bg: col('accent'), stroke: col('primary') } : {}) },
          Icon('sliders-horizontal', 18, onSettings ? 'accent-foreground' : 'foreground-soft'),
          T('设置', { size: 'md', weight: onSettings ? 500 : 400, color: onSettings ? 'accent-foreground' : 'foreground' }),
        ),
      ),
    )
  }
  for (const it of [...NAV, { key: 'settings' }])
    for (const ck of Object.keys(CONN))
      for (const gc of ['Shown', 'Hidden']) kids.push(variant(it, ck, gc, 'Shown'))
  // 「规则与决策」待确认数量（pendingRuleChangeCount，含尚未创建规则的新规则提议）为 0 时徽标隐藏；只在 rules 页表达（其他页面沿用显示态，实现阶段按数量动态隐藏）
  for (const ck of Object.keys(CONN))
    for (const gc of ['Shown', 'Hidden']) kids.push(variant({ key: 'rules' }, ck, gc, 'Hidden'))
  // 「任务」待确认数量（pendingTaskChangeCount，历史归属更正）：只在 tasks 页已连接时表达显示态（其余页面沿用隐藏态，实现阶段按数量动态显示）
  kids.push(variant({ key: 'tasks' }, 'Connected', 'Shown', 'Shown', 'Shown'))
  return section('Shell/TopBar', '全局顶栏：左品牌、居中导航（绝对定位 + 水平居中约束，导航中心即页面中心）、右侧连接状态与设置。变体 = 当前页面 × 连接状态 × 「目标」待确认数量是否显示（GoalCount；嵌套实例的属性覆盖在 0.16.0 中不保存，只能做成变体）。「规则与决策」徽标在待确认数量为 0 时隐藏，数量含尚未创建规则的新规则提议，还没有任何规则时也照常显示（RulesCount=Hidden，只给 rules 页做变体；其余页面的既有变体均为显示态，实现阶段按数量动态隐藏，规则同 Nav/Item 的 ShowCount）。「任务」徽标为历史归属更正的待确认数量，为 0 时隐藏（TaskCount=Shown，只给 tasks 页做显示态变体；其余变体为隐藏态，实现阶段按数量动态显示）。settings 页没有主导航选中项，右侧「设置」以 accent 胶囊表示选中。', Set('Shell/TopBar', { flex: 'col' }, kids))
}

const PHASE_STATUS = {
  Completed: ['Success', 'Solid', '已完成'],
  InProgress: ['Info', 'Soft', '进行中'],
  NotStarted: ['Neutral', 'Soft', '未开始'],
  Cancelled: ['Neutral', 'Soft', '已取消'],
}
function phaseNode() {
  const kids = []
  for (const tone of ['Green', 'Blue', 'Purple', 'Gray'])
    for (const [st, [bt, bs, label]] of Object.entries(PHASE_STATUS))
    for (const ia of ['Default', 'Hover']) {
      const t = tone.toLowerCase()
      kids.push(
        Comp(
          `Tone=${tone}, Status=${st}, Interaction=${ia}`,
          { flex: 'col', justify: 'center', gap: 0, w: 230, h: 52, px: 16, rounded: rad('md'), bg: col(`phase-${t}-soft`), stroke: col(`phase-${t}`), strokeWidth: ia === 'Hover' ? 2 : undefined, opacity: st === 'Cancelled' ? 0.6 : undefined },
          Frame(
            { name: 'Head', flex: 'row', items: 'center', gap: 8, w: 'fill', h: 'hug' },
            T('阶段', { size: 'base', weight: 600, prop: 'name', name: 'Name' }),
            el('Instance', { of: 'Badge', Tone: bt, Style: bs, Size: 'Sm', Label: label }),
          ),
          T('退出条件 0/0 条已有证明', { size: 'xs', color: 'muted-foreground', prop: 'detail', name: 'Detail', propertyRefs: raw('[{propertyId:"detail",field:"TEXT"},{propertyId:"showDetail",field:"VISIBLE"}]') }),
        ),
      )
    }
  return section(
    'Phase/Node',
    '阶段路线节点：点击打开阶段详情抽屉（查看与记录退出条件的成果证明、编辑名称与说明，05 Q5、Q12），Hover 描边加粗；状态只读，只能经已确认的阶段切换改变。Tone 只区分并行分支，状态由 Status 决定。连接线为 color/connector 1.25px 细线箭头。',
    Set('Phase/Node', { properties: [{ id: 'name', name: 'Name', type: 'TEXT', defaultValue: '阶段' }, { id: 'detail', name: 'Detail', type: 'TEXT', defaultValue: '退出条件 0/0 条已有证明' }, { id: 'showDetail', name: 'ShowDetail', type: 'BOOLEAN', defaultValue: 'true' }], w: 1000 }, kids),
  )
}

function segment() {
  const tones = { Green: 'phase-green', Blue: 'phase-blue', Purple: 'phase-purple', Gray: 'phase-gray', Success: 'success', Track: 'track', Invalid: 'destructive' }
  return section(
    'Progress/Segment',
    '进度分段与任务单元：每段代表一个可计数对象（阶段、里程碑、成果条件、任务），不表示比例；高 10、圆角 radius/xs。只读。',
    Set('Progress/Segment', {}, Object.entries(tones).map(([k, c]) => Comp(`Tone=${k}`, { w: 40, h: 10, rounded: rad('xs'), bg: col(c) }))),
  )
}

function condition() {
  const st = {
    Proven: { mark: Frame({ name: 'Mark', flex: 'row', items: 'center', justify: 'center', w: 18, h: 18, rounded: rad('full'), bg: col('success') }, Icon('check', 12, 'primary-foreground')), sub: 'muted-foreground', trail: el('Instance', { of: 'IconButton', Icon: 'Pencil', Variant: 'Plain', State: 'Default' }) },
    Missing: { mark: Frame({ name: 'Mark', w: 18, h: 18, rounded: rad('full'), stroke: col('track'), strokeWidth: 1.5 }), sub: 'warning', trail: el('Instance', { of: 'Button', Variant: 'Link', State: 'Default', Label: '记录成果证明' }) },
    Invalid: { mark: Frame({ name: 'Mark', flex: 'row', items: 'center', justify: 'center', w: 18, h: 18, rounded: rad('full'), bg: col('destructive-soft') }, Icon('x', 12, 'destructive')), sub: 'destructive', trail: el('Instance', { of: 'Button', Variant: 'Link', State: 'Default', Label: '重新记录证明' }) },
    ReadOnly: { mark: Frame({ name: 'Mark', flex: 'row', items: 'center', justify: 'center', w: 18, h: 18, rounded: rad('full'), bg: col('success') }, Icon('check', 12, 'primary-foreground')), sub: 'muted-foreground', trail: null },
    MissingReadOnly: { mark: Frame({ name: 'Mark', w: 18, h: 18, rounded: rad('full'), stroke: col('track'), strokeWidth: 1.5 }), sub: 'warning', trail: null },
  }
  return section(
    'Milestone/Condition',
    '成果条件行：Proven 已有证明（可编辑）、Missing 缺少证明（记录入口）、Invalid 证明已失效、ReadOnly / MissingReadOnly 只读（已取消目标）。',
    Set(
      'Milestone/Condition',
      { properties: [{ id: 'text', name: 'Text', type: 'TEXT', defaultValue: '成果条件' }, { id: 'sub', name: 'Sub', type: 'TEXT', defaultValue: '说明' }], w: 900 },
      Object.entries(st).map(([k, s]) =>
        Comp(
          `State=${k}`,
          { flex: 'row', items: 'center', gap: 12, w: 860, h: 'hug', py: 2 },
          s.mark,
          Frame({ name: 'Body', flex: 'col', gap: 0, w: 'fill', h: 'hug' }, T('成果条件', { size: 'base', prop: 'text', name: 'Condition', w: 'fill' }), T('说明', { size: 'xs', color: s.sub, prop: 'sub', name: 'Sub', w: 'fill' })),
          s.trail,
        ),
      ),
    ),
  )
}

function dateValue() {
  return section(
    'Change/Value',
    '待确认变更的字段对照：Before 为当前有效值，After 为尚未生效的拟变更值。',
    Set(
      'Change/Value',
      { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '变更前' }, { id: 'value', name: 'Value', type: 'TEXT', defaultValue: '11月30日' }] },
      ['Before', 'After'].map((k) =>
        Comp(
          `Tone=${k}`,
          { flex: 'col', justify: 'center', gap: 0, w: 400, h: 58, px: 16, rounded: rad('md'), bg: col(k === 'Before' ? 'muted' : 'after') },
          T(k === 'Before' ? '变更前' : '变更后', { size: 'xs', color: 'muted-foreground', prop: 'label', name: 'Label' }),
          T(k === 'Before' ? '11月30日' : '12月15日', { size: '2xl', weight: 500, prop: 'value', name: 'Value' }),
        ),
      ),
    ),
  )
}

function fieldRow() {
  return section(
    'Field/Row',
    '目标属性行：标签列 100，值自然换行。悬停或键盘聚焦时出现铅笔（预留宽度，文字不跳动）。',
    Set(
      'Field/Row',
      { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '说明' }, { id: 'value', name: 'Value', type: 'TEXT', defaultValue: '值' }] },
      ['Default', 'Hover'].map((s) =>
        Comp(
          `State=${s}`,
          { flex: 'row', items: 'start', gap: 12, w: 408, h: 'hug', py: 4, px: 4, rounded: rad('sm'), bg: s === 'Hover' ? col('secondary') : undefined },
          T('说明', { size: 'sm', color: 'foreground-soft', prop: 'label', name: 'Label', w: 96 }),
          T('值', { size: 'sm', prop: 'value', name: 'Value', w: 'fill' }),
          Frame({ name: 'Edit', flex: 'row', items: 'center', justify: 'center', w: 20, h: 20 }, s === 'Hover' ? Icon('pencil', 14, 'muted-foreground') : null),
        ),
      ),
    ),
  )
}

function historyItem() {
  const tones = { Warning: 'warning-dot', Neutral: 'track', Success: 'success', Danger: 'destructive' }
  return section(
    'History/Item',
    '变更历史条目：时间 · 来源一行、内容一行；圆点表示待确认（Warning）、普通（Neutral）、确认（Success）、失败/失效（Danger）。不画贯穿时间轴。Size=Default 用于页面卡片（13/14px），Compact 用于变更历史浮层（12/13px，条目间距 16）。',
    Set(
      'History/Item',
      { properties: [{ id: 'meta', name: 'Meta', type: 'TEXT', defaultValue: '11月15日 21:40 · Web' }, { id: 'body', name: 'Body', type: 'TEXT', defaultValue: '内容' }] },
      Object.entries(tones).flatMap(([k, c]) =>
        ['Default', 'Compact'].map((size) =>
          Comp(
            `Tone=${k}, Size=${size}`,
            { flex: 'row', items: 'start', gap: size === 'Compact' ? 12 : 14, w: size === 'Compact' ? 380 : 408, h: 'hug', py: size === 'Compact' ? 0 : 6 },
            Frame({ name: 'Dot wrap', flex: 'row', items: 'center', justify: 'center', w: 8, h: 18 }, Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: col(c) })),
            Frame(
              { name: 'Body', flex: 'col', gap: dv('spacing/micro'), w: 'fill', h: 'hug' },
              T('11月15日 21:40 · Web', { size: size === 'Compact' ? 'xs' : 'sm', color: 'muted-foreground', prop: 'meta', name: 'Meta', w: 'fill' }),
              T('内容', { size: size === 'Compact' ? 'sm' : 'base', prop: 'body', name: 'Body', w: 'fill' }),
            ),
          ),
        ),
      ),
    ),
  )
}

function disclosure() {
  return section(
    'Disclosure',
    '折叠入口：「查看全部属性」与「收起」两态切换。',
    Set(
      'Disclosure',
      { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '查看全部属性' }] },
      ['Collapsed', 'Expanded'].map((s) =>
        Comp(
          `State=${s}`,
          { flex: 'row', items: 'center', justify: 'center', gap: 6, w: 408, h: 28, rounded: rad('sm') },
          T(s === 'Collapsed' ? '查看全部属性' : '收起', { size: 'base', color: 'foreground-soft', prop: 'label', name: 'Label' }),
          Icon(s === 'Collapsed' ? 'chevron-down' : 'chevron-up', 16, 'foreground-soft'),
        ),
      ),
    ),
  )
}

function stat() {
  return section(
    'Stat',
    '投入时间数值：只显示具体值，不显示比例。',
    Set(
      'Stat',
      { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '累计投入' }, { id: 'value', name: 'Value', type: 'TEXT', defaultValue: '0 小时' }] },
      Comp('State=Default', { flex: 'col', gap: dv('spacing/micro'), w: 180, h: 'hug' }, T('累计投入', { size: 'sm', color: 'foreground-soft', prop: 'label', name: 'Label' }), T('46 小时 30 分', { size: 'xl', weight: 600, prop: 'value', name: 'Value' })),
    ),
  )
}

// ---------- day-plan 新增 ----------
export const EXEC = {
  NotStarted: ['subtle-foreground', '未开始'],
  InProgress: ['info', '进行中'],
  Done: ['success', '已完成'],
  Undone: ['warning-dot', '未完成'],
}

function execStatus() {
  const kids = []
  for (const [k, [dot, label]] of Object.entries(EXEC))
    for (const s of ['Default', 'Hover', 'Disabled'])
      kids.push(
        Comp(
          `Status=${k}, State=${s}`,
          { flex: 'row', items: 'center', gap: dv('spacing/control-gap'), w: 96, h: 32, px: dv('spacing/control-pad'), rounded: rad('md'), bg: s === 'Disabled' ? col('disabled') : s === 'Hover' ? col('secondary') : col('card'), stroke: s === 'Disabled' ? undefined : col('border-strong') },
          Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: col(s === 'Disabled' ? 'subtle-foreground' : dot) }),
          T(label, { size: 'sm', color: s === 'Disabled' ? 'subtle-foreground' : 'foreground', name: 'Label', w: 'fill' }),
          Icon('chevron-down', 14, s === 'Disabled' ? 'subtle-foreground' : 'muted-foreground'),
        ),
      )
  return section(
    'Exec/Status',
    '计划项执行状态选择（04 Q1）：高 32；四态只由用户操作改变，用文字加圆点表达（未开始 subtle-foreground、进行中 info、已完成 success、未完成 warning-dot），与活动标签的类别色相互独立，不改变计划项整行底色。下拉为 Menu/Item 列表。Disabled 用于未来日期（只允许备注）与断连。',
    Set('Exec/Status', { w: 1180 }, kids),
  )
}

function timerButton() {
  const look = {
    Idle: { bg: col('card'), stroke: col('border-strong'), icon: ['play', 'foreground-soft'] },
    Running: { bg: col('accent'), stroke: col('primary'), icon: ['square', 'accent-foreground'] },
    Disabled: { bg: col('disabled'), icon: ['play', 'subtle-foreground'] },
  }
  return section(
    'Timer/Button',
    '计时按钮：视觉 32×32，点击区域 36×36。Idle 开始计时（播放图标），Running 停止计时（方块图标）；悬停提示文字为「开始计时」「停止计时」。开始计时可同时把「未开始」改为「进行中」（04 Q21.2）；已有运行中的计时时，开始另一个计时先询问「停止并开始」（04 Q16.2）。提交中禁用防止重复计时。「已完成」的计划项不显示计时按钮，从详情「执行状态」旁的「恢复执行并计时」再次计时；「未完成」的计划项点击开始时同样先确认恢复执行，开始后执行状态改回「进行中」（04 Q21.5、ticket 48 第二轮 Q23）。计划外活动的行操作也用本按钮（详情中另有「开始计时」「停止计时」），只在今天开放，开始计时不改变任何状态（04 Q5.2、Q9.1）。',
    Set(
      'Timer/Button',
      {},
      Object.entries(look).map(([k, l]) =>
        Comp(
          `State=${k}`,
          { flex: 'row', items: 'center', justify: 'center', w: 36, h: 36 },
          Frame({ name: 'Visual', flex: 'row', items: 'center', justify: 'center', w: 32, h: 32, rounded: rad('md'), bg: l.bg, stroke: l.stroke }, Icon(l.icon[0], 16, l.icon[1])),
        ),
      ),
    ),
  )
}

function chipToggle() {
  const kids = []
  for (const sel of ['True', 'False'])
    for (const s of ['Default', 'Hover', 'Disabled']) {
      const on = sel === 'True'
      const dis = s === 'Disabled'
      kids.push(
        Comp(
          `Selected=${sel}, State=${s}`,
          { flex: 'row', items: 'center', gap: 4, w: 'hug', h: 32, px: 12, rounded: rad('full'), bg: dis ? col('disabled') : on ? col('accent') : s === 'Hover' ? col('secondary') : col('card'), stroke: dis ? undefined : on ? col('primary') : col('border-strong') },
          on ? Icon('check', 14, dis ? 'subtle-foreground' : 'accent-foreground') : null,
          T('选项', { size: 'sm', color: dis ? 'subtle-foreground' : on ? 'accent-foreground' : 'foreground-soft', prop: 'label', name: 'Label' }),
        ),
      )
    }
  return section(
    'Chip/Toggle',
    '可切换标签：用于快捷反馈「时间不够」「时间太长」「暂时不想做」（04 Q23，可组合，「时间不够」与「时间太长」互斥，切换互斥项时提示会取消另一项）。选中为 accent 底加对勾。选中「时间太长」「暂时不想做」后，标签下方出现对应的选填附加信息：合理时长（分钟）、重新考虑日期；可修改，清空即清除（ideas F36）。取消勾选即作废该反馈，已作废的反馈列在标签下方，可撤销作废或永久删除（04 Q7）。',
    Set('Chip/Toggle', { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '选项' }] }, kids),
  )
}

const SAVE = {
  Saved: ['circle-check', 'success-foreground', 'muted-foreground', '已保存'],
  Saving: ['loader-circle', 'muted-foreground', 'muted-foreground', '保存中…'],
  Failed: ['circle-x', 'destructive', 'destructive', '保存失败'],
  Unverified: ['circle-alert', 'warning', 'warning', '结果待核实'],
}
function saveStatus() {
  return section(
    'Status/Save',
    '自动保存状态（F41、07 Q8.3）：字段修改后自动保存。保存失败与结果待核实只由用户手动重试（旁边放 Button Link「重试」），不自动重放；连接恢复后重新读取数据核实结果。Conflict：某字段存在未解决的同字段冲突（02 Q3）时，区分已持久化的其他修改与待解决的字段（Pending 为字段名 +「待解决」），不笼统显示「已保存」；保存与冲突处理机制不变。',
    Set(
      'Status/Save',
      { properties: [{ id: 'pending', name: 'Pending', type: 'TEXT', defaultValue: '字段待解决' }] },
      Object.entries(SAVE).map(([k, [icon, ic, fg, label]]) =>
        Comp(`State=${k}`, { flex: 'row', items: 'center', gap: 4, w: 'hug', h: 20 }, Icon(icon, 14, ic), T(label, { size: 'xs', color: fg, name: 'Label' })),
      ),
      Comp(
        'State=Conflict',
        { flex: 'row', items: 'center', gap: 4, w: 'hug', h: 20 },
        Icon('circle-check', 14, 'success-foreground'),
        // 「·」不单独成文字节点（笔画像素过少会被文字完整性检查判为缺失）
        T('其他修改已保存 ·', { size: 'xs', color: 'muted-foreground', name: 'Label' }),
        Icon('triangle-alert', 14, 'warning'),
        T('字段待解决', { size: 'xs', color: 'warning', prop: 'pending', name: 'Pending' }),
      ),
    ),
  )
}


// 行内警示：排程冲突、超出计划时长等；宽度随内容，不占满整行
const INLINE = { Warning: ['warning-soft', 'warning', 'triangle-alert'], Danger: ['destructive-soft', 'destructive-hover', 'circle-x'], Info: ['info-soft', 'info-foreground', 'info'] }
function alertInline() {
  return section(
    'Alert/Inline',
    '紧凑行内警示：放在对象行内（如计划项的排程冲突「占用固定活动（工作 16:00–17:00）」、不可排程），只写实际冲突对象与时段，不推算未定义的数值。底色独立于活动标签的类别色。',
    Set(
      'Alert/Inline',
      { properties: [{ id: 'text', name: 'Text', type: 'TEXT', defaultValue: '提示' }] },
      Object.entries(INLINE).map(([k, [bg, fg, icon]]) =>
        Comp(`Tone=${k}`, { flex: 'row', items: 'center', gap: dv('spacing/control-gap'), w: 'hug', h: 24, px: 8, rounded: rad('sm'), bg: col(bg) }, Icon(icon, 14, fg), T('提示', { size: 'sm', color: fg, prop: 'text', name: 'Text' })),
      ),
    ),
  )
}

function tooltip() {
  return section(
    'Tooltip',
    '悬停说明：白底、radius/md、1px border-strong，无阴影；标题 13 Medium，说明 12。悬停 300ms 后出现，120–160ms 淡入，移开即消失，不承载可点击内容。用法：① 缩略时间轴的计划项块与作息时段，内容为名称、时间区间与类型；过窄的块用透明命中区域扩大到至少 8px 高，命中区域不与相邻块重叠；定位放在时间轴卡片右侧（不压时间刻度、当前时刻线与被悬停的块），纵向停在被悬停块的上方，不遮住对应的列表行。② 时间轴固定占用块悬停，说明斜线纹理语义（「固定占用 · 来自作息，计划项不可占用」）；day-review 实际轨的计划外活动块悬停，说明「计划外活动 · 不改变正式计划」，放在块下缘之下 4px。③ task-list「不可排程」徽标悬停或键盘聚焦时显示后端给出的原因。④ 日计划右栏任务名称悬停显示「打开任务详情 / 整页打开，返回后恢复本日的选中项」，名称加下划线，点击整页进入任务详情；同一规则适用于 day-review 详情标题与计划外活动详情的「关联任务」名称（ticket 33，只以规则表达）。OpenPencil 0.16.0 的 Behaviours/Preview 未验证：悬停出现、同步高亮与命中区域只是设计说明，未做成可运行的原型交互。',
    Set(
      'Tooltip',
      { properties: [{ id: 'title', name: 'Title', type: 'TEXT', defaultValue: '标题' }, { id: 'meta', name: 'Meta', type: 'TEXT', defaultValue: '说明' }] },
      Comp('State=Default', { flex: 'col', gap: 0, w: 'hug', h: 'hug', px: dv('spacing/control-pad'), py: 6, rounded: rad('md'), bg: col('card'), stroke: col('border-strong') }, T('标题', { size: 'sm', weight: 500, prop: 'title', name: 'Title' }), T('说明', { size: 'xs', color: 'muted-foreground', prop: 'meta', name: 'Meta' })),
    ),
  )
}

// 活动标签：默认十类，用 color/label-<key> 底色与 color/label-<key>-accent 圆点；自定义标签未映射时用中性兜底，不冒充默认类别
export const CATEGORY = { 学习: 'study', 复习: 'review', 实践: 'practice', 工作: 'work', 规划: 'planning', 用餐: 'meal', 运动: 'exercise', 睡眠: 'sleep', 休息: 'rest', 自由: 'free' }
function categoryTag() {
  const kids = Object.entries(CATEGORY).map(([name, key]) =>
    Comp(`Category=${key}`, { flex: 'row', items: 'center', gap: dv('spacing/control-gap'), w: 'hug', h: 22, px: 8, rounded: rad('full'), bg: col(`label-${key}`) }, Frame({ name: 'Dot', w: 6, h: 6, rounded: rad('full'), bg: col(`label-${key}-accent`) }), T(name, { size: 'xs', color: 'foreground-soft', name: 'Label' })),
  )
  kids.push(Comp('Category=custom', { flex: 'row', items: 'center', gap: dv('spacing/control-gap'), w: 'hug', h: 22, px: 8, rounded: rad('full'), bg: col('neutral-soft') }, Frame({ name: 'Dot', w: 6, h: 6, rounded: rad('full'), bg: col('subtle-foreground') }), T('自定义', { size: 'xs', color: 'foreground-soft', prop: 'label', name: 'Label' })))
  return section(
    'Tag/Category',
    '活动标签的类别标识。类别色（color/label-*）只表示活动标签：计划项整行与作息色带用底色，缩略时间轴计划项块与本标识圆点用强调色（-accent）；执行状态、选中、警示各用自己的颜色，互不覆盖。任务类：学习、复习、实践、工作、规划；生活类：用餐、运动、睡眠、休息、自由。custom 为未映射的自定义标签的中性兜底（标签名为属性）。',
    Set('Tag/Category', { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '自定义' }], w: 1180 }, kids),
  )
}


// 日期工具栏的「今天」：浅蓝轻量胶囊；当前已是今天时为 Current（保持轻量选中，不再另加「今天」标签），点击返回当前业务日期
function todayPill() {
  const look = {
    Current: { bg: col('info-soft'), fg: 'info-foreground' },
    Default: { bg: col('card'), stroke: col('border-strong'), fg: 'foreground-soft' },
    Hover: { bg: col('secondary'), stroke: col('border-strong'), fg: 'foreground' },
  }
  return section(
    'Pill/Today',
    '日期工具栏的「今天」按钮：高 32、胶囊圆角、浅蓝轻量样式，不用青绿主按钮。Current 表示正在查看当前业务日期；查看其他日期时为 Default，点击返回当前业务日期。Hover 120ms、Pressed 80ms。',
    Set(
      'Pill/Today',
      {},
      Object.entries(look).map(([k, l]) => Comp(`State=${k}`, { flex: 'row', items: 'center', h: 32, w: 'hug', px: dv('spacing/control-x'), rounded: rad('full'), bg: l.bg, stroke: l.stroke }, T('今天', { size: 'sm', weight: k === 'Current' ? 500 : 400, color: l.fg, name: 'Label' }))),
    ),
  )
}

// ---------- day-draft 新增 ----------
// 开关：shadcn Switch 加右侧标签；草稿页「显示差异」、列表「包含已归档」、rules「显示已停用」等多处用法见组件说明
function toggleSwitch() {
  const kids = []
  for (const on of ['True', 'False'])
    for (const s of ['Default', 'Disabled']) {
      const dis = s === 'Disabled'
      kids.push(
        Comp(
          `Checked=${on}, State=${s}`,
          { flex: 'row', items: 'center', gap: 8, w: 'hug', h: 32 },
          Frame(
            { name: 'Track', flex: 'row', items: 'center', justify: on === 'True' ? 'end' : 'start', w: 32, h: 18, px: 2, rounded: rad('full'), bg: dis ? col('disabled') : on === 'True' ? col('primary') : col('muted-foreground') },
            Frame({ name: 'Thumb', w: 14, h: 14, rounded: rad('full'), bg: col('card') }),
          ),
          T('开关', { size: 'sm', color: dis ? 'subtle-foreground' : 'foreground-soft', prop: 'label', name: 'Label' }),
        ),
      )
    }
  return section(
    'Switch',
    '开关（shadcn Switch）：轨道 32×18，开为主色、关为 muted-foreground，滑块 14；右侧标签 13。对比度（WCAG 1.4.11 非文字 ≥ 3:1）：开轨道对页面背景 4.59:1、滑块对开轨道 4.84:1，关轨道对页面背景 5.47:1、滑块对关轨道 5.76:1；color/track（1.34:1）不满足，不用于可交互状态。Disabled 为非活动组件，按 WCAG 豁免。滑块 150ms 平移。用法：草稿页「显示差异」（默认打开，关闭时只隐藏差异标记、原值与删除项，不修改草稿数据）；task-list 与 goal-list 筛选栏「包含已归档」；rules「显示已停用」；settings 快照「包含备注与反馈」；schedule 时段「固定」、活动标签「纳入计划」与「允许 AI 参考研究建议」；记录计划外活动「标记为复习」（未关联任务时 Disabled）。开关只改变视图或单个布尔字段，不批量修改业务数据。',
    Set('Switch', { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '开关' }] }, kids),
  )
}

// 草稿修订差异标记：白底细边框胶囊 + 图标 + 「类型 · 来源」；不用颜色区分类型，与类别色、执行状态、选中、排程冲突（Alert/Inline）互不覆盖
export const DIFF = { Added: ['plus', '新增'], Removed: ['minus', '删除'], Moved: ['clock', '移动'], Changed: ['arrow-left-right', '字段变化'] }
function diffMarker() {
  return section(
    'Diff/Marker',
    '草稿修订差异（03 Q13）：新增、删除、移动、字段变化，标签写「类型 · 来源」（AI / Web）。比较基准为最近一次 AI 整份替换之前的修订，当前为最新内容。差异只用图标与文字表达，白底、1px border-strong、文字 foreground-soft，不占用类别色、执行状态色、选中色与警示色；排程冲突始终用 Alert/Inline（琥珀色三角），两者不混用。移动与字段变化在行内用删除线显示原值；删除的计划项以虚线边框、白底、删除线的不可编辑行留在原位置，只在「显示差异」打开时出现；它不计入当前计划项数，不参与当前排程与时间轴。',
    Set(
      'Diff/Marker',
      { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '新增 · AI' }] },
      Object.entries(DIFF).map(([k, [icon, label]]) =>
        Comp(`Kind=${k}`, { flex: 'row', items: 'center', gap: 4, w: 'hug', h: 22, px: 8, rounded: rad('full'), bg: col('card'), stroke: col('border-strong') }, Icon(icon, 12, 'foreground-soft'), T(`${label} · AI`, { size: 'xs', color: 'foreground-soft', prop: 'label', name: 'Label' })),
      ),
    ),
  )
}

// 列表筛选栏（ticket 34 task-list，goal-list 复用）：筛选按钮、已生效的筛选标签与排序
function filterButton() {
  const look = (kind, on, s) => {
    const ring = s === 'Focus' ? [{ color: hex('ring'), weight: 2, align: 'outside' }] : undefined
    if (s === 'Disabled') return { bg: kind === 'Sort' ? undefined : col('disabled'), fg: 'subtle-foreground' }
    if (kind === 'Sort') return { bg: s === 'Hover' ? col('secondary') : undefined, fg: 'foreground-soft', strokes: ring }
    if (on) return { bg: col('accent'), stroke: col('primary'), fg: 'accent-foreground', strokes: ring }
    return { bg: s === 'Hover' ? col('secondary') : col('card'), stroke: col('border-strong'), fg: 'foreground-soft', strokes: ring }
  }
  const kids = []
  for (const [kind, on] of [['Filter', 'False'], ['Filter', 'True'], ['Sort', 'False']])
    for (const s of ['Default', 'Hover', 'Focus', 'Disabled']) {
      const l = look(kind, on === 'True', s)
      kids.push(
        Comp(
          `Kind=${kind}, Active=${on}, State=${s}`,
          { flex: 'row', items: 'center', gap: dv('spacing/control-gap'), w: 'hug', h: 32, pl: kind === 'Sort' ? 10 : 12, pr: on === 'True' ? 4 : 10, rounded: rad('md'), bg: l.bg, stroke: l.stroke, strokes: l.strokes },
          T(kind === 'Sort' ? '排序：期限' : on === 'True' ? '状态：待办' : '筛选', { size: 'sm', weight: on === 'True' ? 500 : 400, color: l.fg, prop: 'label', name: 'Label' }),
          Icon('chevron-down', 14, s === 'Disabled' ? 'subtle-foreground' : on === 'True' ? 'accent-foreground' : 'muted-foreground'),
          on === 'True' ? Frame({ name: 'Separator', w: 1, h: 16, bg: col(s === 'Disabled' ? 'border-strong' : 'primary') }) : null,
          on === 'True' ? Frame({ name: 'Remove', flex: 'row', items: 'center', justify: 'center', w: 24, h: 24, rounded: rad('sm') }, Icon('x', 14, s === 'Disabled' ? 'subtle-foreground' : 'accent-foreground')) : null,
        ),
      )
    }
  return section(
    'Filter/Button',
    '列表筛选栏（F20）：Filter 未生效时为白底细边框的「维度名 + 下拉箭头」，点击打开该维度的选项浮层；生效后为 accent 底、主色边框，标签写「维度：所选值」（多个值用顿号，超过两个写「等 N 个」），右侧「×」单独移除该条件（键盘可聚焦，读作「移除筛选：维度」）。Sort 为无边框的「排序：方式」。Focus 同时表示键盘焦点与浮层打开；Disabled 用于服务不可用（07 Q8）。高 32，圆角 radius/md，文字 13；空间不足时整栏换行，不缩小字号。同一维度多选为 OR，不同维度为 AND；筛选只改变查询范围，不改变对象状态。',
    Set('Filter/Button', { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '筛选' }], w: 1180 }, kids),
  )
}

// 筛选与排序浮层的选项（ticket 34）：Multi 为复选框（同一维度多选，OR），Single 为单选对勾（期限、开始情况、排序）
function menuOption() {
  const kids = []
  for (const kind of ['Multi', 'Single'])
    for (const on of ['True', 'False'])
      for (const s of ['Default', 'Hover']) {
        const box = kind === 'Multi'
          ? Frame({ name: 'Checkbox', flex: 'row', items: 'center', justify: 'center', w: 16, h: 16, rounded: rad('xs'), bg: on === 'True' ? col('primary') : col('card'), stroke: on === 'True' ? undefined : col('border-strong'), strokeWidth: 1.5 }, on === 'True' ? Icon('check', 12, 'primary-foreground') : null)
          : Frame({ name: 'Check', flex: 'row', items: 'center', justify: 'center', w: 16, h: 16 }, on === 'True' ? Icon('check', 16, 'primary') : null)
        kids.push(
          Comp(
            `Kind=${kind}, Checked=${on}, State=${s}`,
            { flex: 'row', items: 'center', gap: 8, w: 220, h: 32, px: 8, rounded: rad('sm'), bg: s === 'Hover' ? col('secondary') : undefined },
            box,
            T('选项', { size: 'base', color: 'foreground', prop: 'label', name: 'Label', w: 'fill' }),
          ),
        )
      }
  return section(
    'Menu/Option',
    '筛选与排序浮层中的选项：容器同 Menu/Item（白底、radius/md、细边框、内边距 4），在触发按钮下方 4px、左缘对齐（排序菜单右缘对齐）。Multi 为复选框，勾选立即生效、浮层保持打开；Single 为单选对勾，选择后关闭浮层。键盘：方向键移动高亮（与 Hover 相同），空格或回车勾选，Esc 关闭并把焦点还给触发按钮。',
    Set('Menu/Option', { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '选项' }] }, kids),
  )
}

// 带操作的成功提示（ticket 34）：外观同 Toast，右侧一个 Link
function toastAction() {
  return section(
    'Toast/Action',
    '带一个操作的成功提示：外观与位置同 Toast，右侧为 Link（如新建的任务不在当前筛选结果中时的「查看」）。停留时间比 Toast 长，鼠标悬停或键盘聚焦时不自动隐藏；只放一个与提示直接相关的操作。',
    Set(
      'Toast/Action',
      { properties: [{ id: 'text', name: 'Text', type: 'TEXT', defaultValue: '已完成' }, { id: 'action', name: 'Action', type: 'TEXT', defaultValue: '查看' }] },
      Comp(
        'Tone=Success',
        { flex: 'row', items: 'center', gap: 8, w: 'hug', h: 40, pl: 14, pr: 10, rounded: rad('md'), bg: col('card'), stroke: col('border-strong') },
        Icon('circle-check', 16, 'success-foreground'),
        T('已完成', { size: 'base', prop: 'text', name: 'Text' }),
        Frame({ name: 'Action', flex: 'row', items: 'center', w: 'hug', h: 24, px: 4 }, T('查看', { size: 'sm', color: 'primary', prop: 'action', name: 'Label' })),
      ),
    ),
  )
}

// ---------- stats 新增：图表组件（ticket 38）----------
// 图表主体（坐标轴、网格、柱、折线、环形）由 Recharts 3 渲染，不用组件集表达；这里只固定图例与悬停说明。
// 系列色全部取自 Components 已有令牌，并以半透明（约 55–70%）呈现浅色：计划内 color/label-practice-accent、
// 计划外 color/label-study-accent、预计 color/label-free-accent、日均 color/label-exercise-accent；活动类别维度的环形同理。不新增图表色。
function chartLegend() {
  // 与 stats 实际用法一致（ticket 19 收口决定）：文字 12、高度随内容；Actual 为环形图构成条的 pill 形状
  const items = [
    ['InPlan', col('label-practice-accent'), '计划内'],
    ['OutPlan', col('label-study-accent'), '计划外'],
    ['Planned', col('label-free-accent'), '预计'],
    ['Average', col('label-exercise-accent'), '日均'],
    ['Actual', col('label-practice-accent'), '实际'],
  ]
  const kids = items.map(([k, color, label]) =>
    Comp(
      `Kind=${k}`,
      { flex: 'row', items: 'center', gap: dv('spacing/control-gap'), w: 'hug', h: 'hug' },
      k === 'Planned'
        ? Frame({ name: 'Dash', flex: 'row', gap: 2, w: 'hug', h: 2, opacity: 0.7 }, [6, 6].map((w) => Frame({ name: 'Segment', w, h: 2, bg: color })))
        : k === 'Average'
          ? Frame({ name: 'Line', w: 14, h: 2, bg: color, opacity: 0.7 })
          : k === 'Actual'
            ? Frame({ name: 'Pill', w: 14, h: 8, rounded: rad('sm'), bg: color, stroke: col('border-strong'), strokeWidth: 1, opacity: 0.75 })
            : Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: color, stroke: col('border-strong'), strokeWidth: 1, opacity: 0.75 }),
      T(label, { size: 'xs', color: 'foreground-soft', prop: 'label', name: 'Label' }),
    ),
  )
  return section(
    'Chart/Legend',
    '图表图例：文字 12，高度随内容；圆点为半透明系列色（约 75% 不透明度）+ border-strong 细描边；预计为虚线短划、日均为实线短划；Actual 为环形图构成条的 pill（14×8、radius/sm）。图表只用 Components 已有令牌并以约 55–70% 不透明度呈现浅色：计划内 label-practice-accent、计划外 label-study-accent、预计 label-free-accent、日均 label-exercise-accent；按目标环形与活动类别同理。不新增图表色；图例只标示系列，不承载筛选。stats 页的图例实例化本组件（标签为属性）。',
    Set('Chart/Legend', { properties: [{ id: 'label', name: 'Label', type: 'TEXT', defaultValue: '系列' }] }, kids),
  )
}

function chartTooltip() {
  const dot = (name, color) => Frame({ name, w: 8, h: 8, rounded: rad('full'), bg: color, opacity: 0.75 })
  const line = (name, label, valueProp, color, text) =>
    Frame(
      { name: `Row/${name}`, flex: 'row', items: 'center', gap: 6, w: 'fill', h: 'hug' },
      dot('Dot', color),
      T(label, { size: 'xs', color: 'muted-foreground', name: 'Label' }),
      Frame({ name: 'Spacer', w: 'fill', h: 1 }),
      T(text, { size: 'xs', weight: 500, prop: valueProp, name: 'Value' }),
    )
  return section(
    'Chart/Tooltip',
    '图表悬停说明：白底、radius/md、1px border-strong，无阴影；标题 13 Medium，系列行 12，合计行 12 Medium。显示被悬停时间桶的预计、计划内与计划外投入；空桶显示「无记录」而不是 0。定位在柱或数据点上方，不遮住坐标轴；移开即消失。OpenPencil 0.16.0 的悬停行为未做成可运行交互，静态画板只表达内容与样式。',
    Set(
      'Chart/Tooltip',
      {
        properties: [
          { id: 'title', name: 'Title', type: 'TEXT', defaultValue: '11月16日 周一' },
          { id: 'planned', name: 'Planned', type: 'TEXT', defaultValue: '1 小时 30 分' },
          { id: 'inplan', name: 'InPlan', type: 'TEXT', defaultValue: '1 小时 0 分' },
          { id: 'outplan', name: 'OutPlan', type: 'TEXT', defaultValue: '20 分钟' },
          { id: 'total', name: 'Total', type: 'TEXT', defaultValue: '1 小时 20 分' },
        ],
      },
      Comp(
        'State=Default',
        { flex: 'col', gap: 6, w: 208, h: 'hug', p: 12, bg: col('card'), stroke: col('border-strong'), rounded: rad('md') },
        T('11月16日 周一', { size: 'sm', weight: 600, prop: 'title', name: 'Title' }),
        line('预计', '预计', 'planned', col('label-free-accent'), '1 小时 30 分'),
        line('计划内', '计划内', 'inplan', col('label-practice-accent'), '1 小时 0 分'),
        line('计划外', '计划外', 'outplan', col('label-study-accent'), '20 分钟'),
        Frame({ name: 'Divider', w: 'fill', h: 1, bg: col('divider') }),
        Frame(
          { name: 'Row/合计', flex: 'row', items: 'center', gap: 6, w: 'fill', h: 'hug' },
          T('合计', { size: 'xs', color: 'foreground-soft', name: 'Label' }),
          Frame({ name: 'Spacer', w: 'fill', h: 1 }),
          T('1 小时 20 分', { size: 'xs', weight: 600, prop: 'total', name: 'Value' }),
        ),
      ),
    ),
  )
}

const SECTION_TITLES = {
  colorTokens: 'Tokens/Color', typeTokens: 'Tokens/Typography', shapeTokens: 'Tokens/Radius & Spacing', button: 'Button', iconButton: 'IconButton',
  badge: 'Badge', navItem: 'Nav/Item', connection: 'Status/Connection', topBar: 'Shell/TopBar', phaseNode: 'Phase/Node', segment: 'Progress/Segment',
  condition: 'Milestone/Condition', dateValue: 'Change/Value', fieldRow: 'Field/Row', historyItem: 'History/Item', disclosure: 'Disclosure', stat: 'Stat',
  input: 'Field/Input', choice: 'Choice', menu: 'Menu/Item', alert: 'Alert', toast: 'Toast', skeleton: 'Skeleton',
  dialogConfirm: 'Dialog/Confirm', dialogParts: 'Dialog/Parts', popover: 'Popover/Panel',
  execStatus: 'Exec/Status', timerButton: 'Timer/Button', chipToggle: 'Chip/Toggle', saveStatus: 'Status/Save',
  alertInline: 'Alert/Inline', tooltip: 'Tooltip', categoryTag: 'Tag/Category', chartLegend: 'Chart/Legend', chartTooltip: 'Chart/Tooltip',
  todayPill: 'Pill/Today', toggleSwitch: 'Switch', diffMarker: 'Diff/Marker', filterButton: 'Filter/Button', menuOption: 'Menu/Option', toastAction: 'Toast/Action',
}
export const SECTIONS = [
  ['tokens-color', colorTokens],
  ['tokens-type', typeTokens],
  ['tokens-shape', shapeTokens],
  ['button', button],
  ['icon-button', iconButton],
  ['badge', badge],
  ['nav-item', navItem],
  ['connection', connection],
  ['top-bar', topBar],
  ['phase-node', phaseNode],
  ['segment', segment],
  ['condition', condition],
  ['change-value', dateValue],
  ['field-row', fieldRow],
  ['history-item', historyItem],
  ['disclosure', disclosure],
  ['stat', stat],
  ['input', input],
  ['choice', choice],
  ['menu', menu],
  ['alert', alert],
  ['toast', toast],
  ['skeleton', skeleton],
  ['dialog-parts', dialogParts],
  ['dialog-confirm', dialogConfirm],
  ['popover', popover],
  ['exec-status', execStatus],
  ['timer-button', timerButton],
  ['chip-toggle', chipToggle],
  ['save-status', saveStatus],
  ['alert-inline', alertInline],
  ['tooltip', tooltip],
  ['category-tag', categoryTag],
  ['today-pill', todayPill],
  ['switch', toggleSwitch],
  ['diff-marker', diffMarker],
  ['filter-button', filterButton],
  ['menu-option', menuOption],
  ['toast-action', toastAction],
  ['chart-legend', chartLegend],
  ['chart-tooltip', chartTooltip],
]
for (const [, fn] of SECTIONS) fn.sectionName = `Section/${SECTION_TITLES[fn.name]}`
