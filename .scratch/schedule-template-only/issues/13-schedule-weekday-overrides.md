# 13: 在周矩阵设置和撤销星期覆盖

**What to build:** 在周矩阵设置和撤销星期覆盖。按 [spec](../spec.md)「修订：单页网格改版」及对应画板验证。

**Blocked by:** 12

**Status:** resolved

- [x] 沿用基础的星期显示淡色预览，可复制基础模板单独设置。
- [x] 列头菜单移除星期覆盖，列头可撤销，保存后改为沿用基础模板。

## Comments

Chromium 的 `settings-schedule.spec.ts` 验证复制基础、列头移除和撤销，再通过作息接口核对保存后的星期覆盖。
