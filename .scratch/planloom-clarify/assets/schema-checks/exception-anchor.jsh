// 作息例外锚定解析的算法示意（不是服务实现）。用法：jshell exception-anchor.jsh
import java.time.*; import java.util.*;
// 时段：start/end 为 null 表示锚定业务日起点/终点；off 为可选的显式偏移（分钟）
record Slot(String name, LocalDateTime s, Integer sOff, LocalDateTime e, Integer eOff) {}
Instant resolve(LocalDateTime l, Integer off, ZoneId z) {
  if (off == null) return ZonedDateTime.of(l, z).toInstant();           // Gap 向后调整，Overlap 取较早偏移
  var o = ZoneOffset.ofTotalSeconds(off * 60);
  if (!z.getRules().getValidOffsets(l).contains(o)) throw new IllegalArgumentException("偏移无效 " + l + " " + o);
  return l.toInstant(o);
}
String check(String label, LocalDate d, List<Slot> slots, LocalTime b, ZoneId z) {
  Instant ds = ZonedDateTime.of(d.atTime(b), z).toInstant(), de = ZonedDateTime.of(d.plusDays(1).atTime(b), z).toInstant();
  List<String> errs = new ArrayList<>(); Instant cur = ds;
  for (int i = 0; i < slots.size(); i++) {
    Slot x = slots.get(i);
    if (x.s() == null && i != 0) errs.add(x.name() + "：起点锚定不在第一段");
    if (x.e() == null && i != slots.size() - 1) errs.add(x.name() + "：终点锚定不在最后一段");
    Instant s, e;
    try { s = x.s() == null ? ds : resolve(x.s(), x.sOff(), z); e = x.e() == null ? de : resolve(x.e(), x.eOff(), z); }
    catch (Exception ex) { errs.add(x.name() + "：" + ex.getMessage()); continue; }
    if (!e.isAfter(s)) errs.add(x.name() + "：时长不大于零");
    if (s.isBefore(cur)) errs.add(x.name() + "：与前一段重叠或早于业务日起点");
    if (s.isAfter(cur)) errs.add(x.name() + "：前面有缺口");
    cur = e.isAfter(cur) ? e : cur;
  }
  if (!cur.equals(de)) errs.add("未恰好结束于业务日终点");
  return label + "（业务日 " + Duration.between(ds, de).toMinutes() / 60.0 + "h）：" + (errs.isEmpty() ? "通过" : String.join("；", errs));
}
var D = LocalDate.of(2027, 6, 1);
LocalDateTime t(int day, int h, int m) { return LocalDate.of(2027, 6, day).atTime(h, m); }
var ex = List.of(new Slot("睡眠", null, null, t(1,7,0), null), new Slot("学习", t(1,7,0), null, t(1,23,0), null),
                 new Slot("休闲", t(1,23,0), null, t(2,1,0), null), new Slot("夜间", t(2,1,0), null, null, null));
var SH = ZoneId.of("Asia/Shanghai"); var NY = ZoneId.of("America/New_York");
System.out.println(check("1 原配置 04:00 上海", D, ex, LocalTime.of(4,0), SH));
System.out.println(check("2 仅改时区为纽约", D, ex, LocalTime.of(4,0), NY));
System.out.println(check("3 日界提前到 02:00", D, ex, LocalTime.of(2,0), SH));
System.out.println(check("4 日界推后到 06:00", D, ex, LocalTime.of(6,0), SH));
System.out.println(check("5 日界推后到 08:00（首段无效）", D, ex, LocalTime.of(8,0), SH));
System.out.println(check("6 日界提前到 01:00（末段无效）", D, ex, LocalTime.of(1,0), SH));
System.out.println(check("7 日界提前到 00:30（末段无效且前段越界）", D, ex, LocalTime.of(0,30), SH));
var gap = List.of(new Slot("睡眠", null, null, t(1,7,0), null), new Slot("学习", t(1,8,0), null, null, null));
System.out.println(check("8 内部缺口", D, gap, LocalTime.of(4,0), SH));
var ovl = List.of(new Slot("睡眠", null, null, t(1,7,0), null), new Slot("学习", t(1,6,30), null, null, null));
System.out.println(check("9 内部重叠", D, ovl, LocalTime.of(4,0), SH));
var badAnchor = List.of(new Slot("学习", t(1,4,0), null, t(1,12,0), null), new Slot("睡眠", null, null, null, null));
System.out.println(check("10 起点锚定不在首段", D, badAnchor, LocalTime.of(4,0), SH));
var whole = List.of(new Slot("自由", null, null, null, null));
System.out.println(check("11 单时段覆盖全天", D, whole, LocalTime.of(4,0), SH));
System.out.println(check("12 单时段覆盖全天，改日界与时区", D, whole, LocalTime.of(2,0), NY));
// 夏令时：纽约 2027-03-14 02:00 跳到 03:00，日界 04:00 时 03-13 业务日为 23h；内部时刻 02:30 不存在，按 Gap 规则解析为 03:30
var ds = LocalDate.of(2027,3,13);
var dstGap = List.of(new Slot("学习", null, null, ds.plusDays(1).atTime(2,30), null), new Slot("睡眠", ds.plusDays(1).atTime(2,30), null, null, null));
System.out.println(check("13 夏令时开始（23h，内部时刻落在 Gap）", ds, dstGap, LocalTime.of(4,0), NY));
// 纽约 2027-11-07 02:00 回拨到 01:00，日界 04:00 时 11-06 业务日为 25h；01:30 出现两次
var dd = LocalDate.of(2027,11,6); var l130 = dd.plusDays(1).atTime(1,30);
var dstOverlap = List.of(new Slot("学习", null, null, l130, null), new Slot("阅读", l130, null, l130, -300), new Slot("睡眠", l130, -300, null, null));
System.out.println(check("14 夏令时结束（25h，01:30 两次出现用显式偏移区分）", dd, dstOverlap, LocalTime.of(4,0), NY));
System.out.println(check("15 夏令时结束，同一例外日界提前到 02:00", dd, dstOverlap, LocalTime.of(2,0), NY));
var badOff = List.of(new Slot("学习", null, null, t(1,12,0), 300), new Slot("睡眠", t(1,12,0), 300, null, null));
System.out.println(check("16 显式偏移对该时区无效", D, badOff, LocalTime.of(4,0), SH));
/exit
