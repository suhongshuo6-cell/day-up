# 给 Codex 的提示词：只优化后端，不动前端设计

你在 `/Users/suhongshuo/Desktop/Day Up/day-up-v3` 里工作。这是 Day UP V3.1：用 Cloudflare Worker 实现，后端是 Hono、D1 和 Drizzle，AI 走 Dify；前端是 `public/` 下的原生 JS 和 CSS，没有构建步骤。

先读 `README.md`，再读 `src/` 下全部代码和 `scripts/smoke.mjs`。产品背景在 `/Users/suhongshuo/Desktop/Claude文件/Day UP claude/Day Up/Day UP V3.1 升级提案 PRD.md`。

## 目标

优化后端的功能实现，修复 bug，补强测试。前端的设计一律不改。

## 硬性边界（违反任何一条都算失败）

1. **不改前端的视觉和交互设计。** `public/` 下的 `*.css` 一行都不改。`public/*.js` 里的模板、文案、布局、动效都不改。只有一种情况可以动前端 JS：接口的返回字段确实改了，需要在 `public/api.js` 里做最小的对接。改之前先在说明里写清楚原因。
2. **不改旧的迁移文件。** 表结构改动先改 `src/db/schema.ts`，再用 `npm run db:generate` 生成新迁移。
3. **新接口和改过的接口都要满足三条：**
   - 账号隔离：每条 SQL 都要带 `user_id`。
   - 同源校验：全局已有 `sameOrigin`，不要绕过。
   - 限流：用 `limit()`。
4. **保持这些产品原则：**
   - 轻量版、休息、跳过都不记欠账。
   - 羁绊（bond）只增不减。
   - 阶段只能由用户提交成果来推进，到期不会自动通过。
   - 长期结果只来自用户记录，不能由打卡次数推算。
   - 伙伴不说教，也不拿关系施压。
   - 断档回归卡里不能出现落下了几天。
   - 早安签到只给建议，不自动改安排。
   - 命中危机信号的当天，不再推送任何和任务有关的内容。
5. **`AI_MODE=mock` 时必须能完整演示。** 只有 `AI_MODE=dify` 时才调用外部服务。
6. **不读、不打印 `.dev.vars`、`.env` 或任何密钥。**
7. **不要碰 `public/assets/companions/` 下的图片和设计源文件。**
8. **本机 8787、8790、8797 端口上是别的项目的服务，不要停掉它们。** 本地运行用 `npx wrangler dev --ip 127.0.0.1 --port 8788 --persist-to .wrangler/state`。

## 建议排查的方向

先自己核实，再动手。下面不是确定的 bug 清单：

- **时区：**
  - `todayIn(user.tz)` 和 SQL 里的 `date('now')`、`created_at`（UTC ISO）混用的地方，有没有跨日错位。
  - 尤其看 `careIfLong`、`/companion/checkin` 和 `awayDays`。
- **并发与幂等：**
  - 同一天的 `ensureDay` 并发调用。
  - 重复提交 `/today/wrapup` 和 `/back`。
  - `award` 的唯一约束是否都生效。
  - `db.batch` 是否放在了该放的地方。
- **`src/lib/rhythm.ts`：**
  - `awayDays` 的边界：目标还没开始、目标刚建、只设了休息日这几种情况。
  - `skipStreak` 的判断是否正确。
  - `upsertDay` 拼接列名的写法是否安全：列名只来自代码，不能来自用户输入。
- **`/back` 的各个分支：**
  - 重复顺延，以及顺延和 `goal.weeks`、`deadline`、热力图周数之间的一致性。
  - `restart_day` 选中的那一件，在轻量版不存在时会怎样。
- **`buildState` 的性能：**
  - 每次请求都会跑多条查询（`rhythmView` 里还会再查好几次），能合并的就合并。
  - 看看是否需要新索引。如果要加，用新迁移来加。
- **`src/lib/safety.ts` 的危机信号识别：**
  - 补充漏判和误判的用例（例如“想死你了”“死了都要爱”“不想活成那样”），写成测试。
  - 目前的原则是宁可多拦一次，不能漏。
- **`/feedback`、`/reviews`、`/events` 三个接口：** 参数校验、限流 key 的设计，以及未登录时匿名标识的格式。
- **AI 调用（`src/lib/ai.ts`）：**
  - Dify 超时、返回格式不对时的降级处理。
  - 输出校验是否严格。
  - 按账号限流是否覆盖了所有调用点。
- **错误码和文案：** 是否一致，有没有把内部错误信息泄露给前端。

## 测试

- `npm run check` 必须通过。
- `npm run smoke` 必须全部通过。修 bug 时先往 `scripts/smoke.mjs` 里加一条能复现问题的用例，再修。
- 新加的纯函数（时间、危机识别、节律判断），可以写成不依赖服务的小测试脚本。不要引入新的测试框架，除非确有必要并在说明里写明理由。

## 交付

- 按主题拆成几个小提交。提交信息用中文，写清楚改了什么、为什么改。
- 最后用中文给一份说明，包含四部分：
  1. 发现了哪些问题，各自怎么复现。
  2. 怎么修的。
  3. 哪些问题只是怀疑、没有证实。
  4. `npm run check` 和 `npm run smoke` 的结果。
- 如果有改动必须碰前端 JS，单独列出来，说明为什么绕不开。
