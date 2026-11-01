# Day UP · V3

Day UP 帮你把一个长期目标拆成几个阶段，再落到每天三件事；你每天记录、每周回顾，伙伴陪在一旁。

V3 的界面就是之前评审通过的“破晓”网页原型。这一版加上了真实后端：账号、数据保存、AI 规划、计划调整、伙伴对话和周回顾都会走服务器。

前端位于 `public/`，用原生 JS 编写，没有构建步骤。后端是 Cloudflare Worker（Hono），数据库是 D1（SQLite），表结构由 Drizzle 定义，AI 走 Dify。

## 本地运行

需要 Node.js 22 或更新版本。

```bash
cd "/Users/suhongshuo/Desktop/Day Up/day-up-v3"
npm install
npm run db:migrate:local   # 首次运行，或表结构变了之后
npm run dev                # http://127.0.0.1:8787
```

本地数据库在 `.wrangler/state`，只在本机，不提交。

### AI 模式

| `AI_MODE` | 行为 |
|---|---|
| `mock`（默认） | 不调用任何 AI。规划按关键词套用三套模板；调整和回顾用规则从你的真实记录生成；对话回复用角色的固定台词。界面上标为“AI 演示模式”。 |
| `dify` | 调用 Dify。规划、调整、回顾走规划 Workflow，对话走伙伴 Chatflow。 |

切换到 Dify 的步骤：

1. 把 `.dev.vars.example` 复制为 `.dev.vars`，自己填入两个 Dify 应用的 API Key。
2. 重启 `npm run dev`。

`.dev.vars` 写进了 `.gitignore`，请不要把密钥发到聊天里。

## 产品逻辑在后端怎么落地

- **目标与阶段**：
  - 建目标分两步。先由 AI 生成方案草稿（存 24 小时，可以用一句话修改），你确认后才创建目标。
  - 新目标会把旧目标归档，同时只有一个进行中的目标。
  - 阶段只能由你提交成果才能推进：到期不会自动通过，选了“有疼痛”时服务器直接拒绝。
  - 新阶段从第二天开始生效，今天的三件事不变。
- **每天三件事**：
  - 每天第一次打开时，按“当前阶段模板 + 已确认的调整”写成当天的三件事。
  - 之后的计划调整只影响还没排出来的日子，不改历史。
- **记录**：
  - 完成量按绝对值保存，网络重试不会重复累计。
  - 轻量版、跳过、休息日都单独记录，不记欠账。
  - 撤销会把今天恢复到操作前的快照。
- **结果和行动分开**：长期结果只来自“记录结果”，完成几件事不会被换算成结果。
- **一句话调整、周回顾**：AI 只给出建议，从下周一起才生效，并且需要你确认。采纳后可以撤销。周回顾至少要有一天完整的记录才能生成。
- **伙伴**（设计依据见 [docs/companion-v3.2.md](docs/companion-v3.2.md)）：
  - 18 位角色各有自己的脾气和日子（`src/data/soul.json`）。每天在做一件自己的事，有心情，周一三五日推进一段一周的小事。这段小事每周为当前伙伴新生成一次（本周第一次打开时在后台生成，失败就用手写内容，见 `src/lib/story.ts`）。情绪只属于 TA 自己的事，用户没做事时不失望、不冷落。
  - 回复每轮抽形状（多数只回一条），句尾不写句号；发现拿没做的事压人、骂人、把用户的难受说轻，就重写一次。用户不好受时，“放开”档不生效。
  - 连发的消息合并后再回；只回“嗯”时有时已读不回，不调用模型。可以拍一拍。
  - 说到“明天面试”这类安排，到日子伙伴问一句，只问一次，可删除；关闭“记得的事”时不记。像长期事实的话会问要不要记住，用户点了才入库。连续 3 次主动消息没回，至少隔两天再开口。
  - 对话按伙伴分开保存。
  - 发给 AI 的上下文只有今天的目标、阶段、三件事和最近 12 条对话。
  - 给 Dify 的用户标识是哈希后的值，不是账号 ID 或邮箱。
- **账号安全**：
  - 密码用 PBKDF2-SHA256（10 万次迭代）加盐存储。
  - 会话令牌只存哈希，Cookie 设为 HttpOnly + SameSite=Lax。
  - 改动数据的请求要校验来源（Origin）。
  - 登录和注册按邮箱、IP 限流；AI 调用按账号限流（每小时 40 次、每天 200 次）。
- **每天的节律**：
  - 早安签到只问精力和时间：“没电”或“时间很少”时建议换轻量版，“满格 + 时间多”时说可以多做一点但不算进计划。都只是建议，不会自动改今天的安排。连续跳过 3 天就只留一个小入口。
  - 晚间收尾在 21 点后或当天全部完成时出现。伙伴的话用模板拼成，一定引用今天的真实记录（件名、完成数），再预告明天第一件；可以留一句话（支持语音输入），同一天只收尾一次。
  - 断档回归：离开 3 天以上出现回归卡，按离开多久分三档给选项（只做最容易的一件 / 接下来三天轻一点 / 整体顺延 / 换个目标 / 按原计划）。卡片里不出现落下了几天；所有计划变化都要用户点了才生效。回来后完成第一件，会记下“又一起出发了”这段共同回忆。
- **专注计时**：按开始时间戳推算，刷新后在晨光岛里继续；连续计时超过 3 小时自动暂停。可以“先做 2 分钟”，到点后选继续或到这就好（按已做的时间记一部分）。伙伴在开始、过半、最后一分钟各说一句，可以关掉。登录后不显示“快进”。
- **安全底线**：
  - 对话和收尾里的话先过危机信号检查（关键词加规则，“笑死”“累死了”这类口头夸张不算）。命中后伙伴放下角色，回复固定的安全内容和援助热线，当天不再弹任何和任务有关的卡片或主动消息。
  - 单日聊天累计满 2 小时，伙伴提一次去休息，一天最多一次，不锁功能。
  - 每条伙伴消息都可以“不喜欢”或举报，只能反馈自己收到的消息。
  - 恋人关系和“反差浪漫”只对确认已满 18 岁的用户开放，确认时间记在账号上。
- **埋点**：只记白名单里的事件名和很短的标签（数字、布尔、选项），不记用户写下的任何内容；用户标识哈希后再存，未登录时用浏览器里的随机标识。
- **示例数据**：没登录时点“看示例”，仍然是本机的演示数据，不会发任何请求。命令面板（⌘K）里可以演示早安签到、晚间收尾和三档断档回归。

## 接口

除登录、注册和 `GET /api/state` 之外，所有接口都要求登录。每个会改动数据的接口都会返回与 `GET /api/state` 相同的完整视图，前端直接用它刷新。

| 方法与路径 | 作用 |
|---|---|
| `POST /api/auth/register` · `login` · `logout` | 账号 |
| `GET /api/state` | 当前账号、日历、目标视图、今天三件事、对话 |
| `POST /api/drafts` · `/api/drafts/:id/revise` | 生成方案草稿 · 一句话修改草稿 |
| `POST /api/goals` | 确认草稿，创建目标（可把第一阶段的某件换成轻量版） |
| `PUT /api/today/tasks/:slot` · `PUT /api/today/mode` · `POST /api/today/restore` | 记录一件事 · 今天的状态 · 撤销 |
| `POST /api/metrics` | 记录长期结果 |
| `POST /api/stage/advance` | 提交阶段成果并进入下一阶段 |
| `POST /api/adjust/preview` · `/api/adjust/apply` | 一句话调整：预览 · 应用 |
| `POST /api/review/generate` · `/api/review/adopt` | 生成本周回顾 · 采纳或撤销调整 |
| `PUT /api/today/checkin` · `POST /api/today/wrapup` · `POST /api/back` | 早安签到（或跳过）· 晚间收尾 · 断档回归的选择 |
| `POST /api/chat` · `POST /api/messages` · `PUT /api/companion` | 伙伴对话 · 记录后的伙伴回应 · 换伙伴和相处方式（选恋人或反差浪漫时需带 `confirmAdult`） |
| `POST /api/companion/checkin` | 伙伴主动开口（打开页面时由前端调用，服务端决定这次说不说） |
| `POST /api/companion/poke` · `DELETE /api/threads/:id` | 拍一拍（不调用模型，每天最多 20 次）· 删除惦记的事 |
| `POST /api/feedback` | 对伙伴消息“不喜欢”或举报 |
| `GET /api/reviews` | 往期周回顾：每周完成情况、当时的发现和周记 |
| `POST /api/events` | 前端埋点（未登录也可以，只收白名单事件） |

## Dify 对接

后端用到两个 Dify 应用：

| 应用 | 来源 | 后端怎么调用 |
|---|---|---|
| 伙伴（Chatflow） | 沿用旧项目的「Day UP · 伙伴」，不用改 | 传入 `inputs.context`（JSON 字符串）、`query` 和 `response_mode: blocking`，读取返回的 `answer`。`context` 的字段名沿用这个应用系统提示里的约定：`companion.character`、`voice`、`relationship`、`mode`、`time`、`recentConversation`，另加 `today`（今天的目标、阶段和三件事）。 |
| 规划、调整与回顾（Workflow） | **新导入** [dify/day-up-v3-planning.yml](dify/day-up-v3-planning.yml) | 传入 `inputs.kind`（`plan` 或 `review`）和 `inputs.context`，读取 `data.outputs.text`。`context` 中包含 `task`、完整的 `instructions` 和 `data`。 |

旧的「规划与复盘」应用不再使用：它的提示词是按 V4 的七天结构写的，而且把 context 当作“仅作参考”，会忽略 V3 的输出要求。

后端会严格校验 AI 输出的结构。不合格时会带着具体问题自动重试一次，第二次还不合格就提示用户重试，不会写进数据库。

结构合格之后，还会做一轮质量检查。有问题就把具体问题告诉模型，让它重写一次：

- 方案：每个阶段任何一天（含按星期几安排的训练日 / 恢复日）的分钟合计不能超过每天可用时间；标题里的数量要和计量单位一致；阶段天数之和要接近总周数；每个阶段要有预计值（expect），依次走向目标并在最后一段到达；要写推算依据（basis）；“读完一本”“模考”这类不是每天发生的事不能排成每日任务。
- 领域规则（`src/lib/playbooks.ts`）：按愿望识别减脂、增肌、耐力、考试语言、阅读、技能、习惯、项目八类，附上该领域的通用原则，并先把用户给的数字算好（比如减重速度和每日热量缺口、每天页数、每天新词量、跑量安全加量周数）。目标过激时要求模型下调并在 caution 里说明。
- 每天 3 / 5 件：建目标时选择，方案预览和目标页都能切换。目标页切换会重排还没走完的阶段；今天还没开始记录就立即生效，否则从明天起。
- 修改方案：用户说了“别超过 / 最多 / 只有 N 分钟”时，每个阶段都要满足；不能原样返回。
- 一句话调整：调整后那几天的分钟合计不能超过用户说的上限。

重写后仍不达标时，修改方案的提示会如实告诉用户哪一处没改到位，不沿用模型自己写的“已改好”。

### 接入步骤

接入需要你自己操作 Dify 和填写密钥。

1. 在 Dify 的「工作室 → 导入 DSL 文件」里导入 `dify/day-up-v3-planning.yml`。打开「按要求生成 JSON」节点，确认模型是 aihubmix 的 `deepseek-v4.1-flash-1017`；如果你工作区里的供应商名称不同，就重新选一个模型。然后点「发布」。
2. 在新应用的「访问 API」里创建一个密钥，这是 `DIFY_PLAN_API_KEY`。
3. 打开现有的「Day UP · 伙伴」应用，在「访问 API」里用已有密钥或新建一个，这是 `DIFY_CHAT_API_KEY`。
4. 把 `.dev.vars.example` 复制为 `.dev.vars`，填入两个密钥，保留 `AI_MODE=dify`。如果你的 Dify 不是官方云服务，再加一行 `DIFY_BASE_URL=你的地址/v1`。
5. 重启 `npm run dev`。顶栏的“AI 演示模式”字样消失，就说明已经在走真实 AI。

## 上线（Cloudflare）

```bash
npx wrangler login
npx wrangler d1 create day-up-v3            # 把返回的 database_id 写进 wrangler.jsonc
npm run db:migrate:remote
npx wrangler secret put DIFY_CHAT_API_KEY
npx wrangler secret put DIFY_PLAN_API_KEY
# 把 wrangler.jsonc 里的 AI_MODE 改成 "dify"
npm run deploy
```

## 检查

```bash
npm run check   # TypeScript 类型检查 + 前端脚本语法检查
npm run eval:companion -- --base http://127.0.0.1:8789 --ids natsu,qiaoan --out /tmp/eval.json   # 伙伴对话评测：用固定的话问真实接口，统计并打印回复。会注册测试账号，请指向单独的数据目录
npm run smoke   # 起一个独立的本地服务（单独的数据目录、AI 演示模式），把注册、建目标、签到、收尾、断档回归、危机信号、反馈隔离、成年确认、往期走一遍
```

## 目录

| 位置 | 内容 |
|---|---|
| `public/` | 前端：页面模板、样式、动效；`api.js` 负责登录后的同步 |
| `src/index.ts` | 所有 `/api` 路由 |
| `src/lib/view.ts` | 排出每天三件事，组装前端视图 |
| `src/lib/ai.ts` · `mock.ts` · `companions.ts` | Dify 调用与输出校验、演示模板、伙伴设定 |
| `src/lib/auth.ts` · `http.ts` · `time.ts` | 账号与会话、通用校验、按用户时区处理日期 |
| `src/lib/rhythm.ts` · `safety.ts` · `events.ts` | 每天的节律与断档回归、危机信号与长聊提醒、埋点 |
| `src/data/soul.json` · `src/lib/persona.ts` · `public/persona.js` | 伙伴的脾气和日子（改完跑 `npm run soul` 生成 `public/soul.js`）、今日状态、每轮说话要求与回复后处理、气泡节奏 |
| `public/rhythm.js` · `rhythm.css` | 节律卡、安全提示样式、消息反馈、往期回顾 |
| `scripts/smoke.mjs` · `scripts/smoke-story.mjs` · `scripts/companion-eval.mjs` | 接口冒烟测试 · “这周的事”冒烟测试（接假的 Dify）· 伙伴对话和小事评测 |
| `src/db/schema.ts` · `drizzle/` | 表结构与迁移 |

## 还没做

- 邮箱验证、找回密码、注销账号和导出数据
- 推送的邮件兜底、连续不点开时自动降频（PRD F1 的后半部分）。推送本身已做，配置见 [docs/push-setup.md](docs/push-setup.md)
- 危机信号目前只用关键词和规则，还没有接模型分类；举报目前只入库，还没有处理后台
- 埋点只入库，还没有看漏斗的报表
- 自动化测试：目前是一份接口冒烟脚本（`npm run smoke`），加上浏览器里的人工走查
