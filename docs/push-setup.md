# 推送上线步骤（PRD F1）

代码已经就绪，下面这些要你自己操作。没配 VAPID 时不会报错：页面不出现开通知的引导，定时扫描直接跳过，伙伴消息和以前一样在打开页面时出现。

## 1. 更新数据库

这次新增了迁移，本地和线上都要跑。正在跑的本地服务不迁移的话，已登录的请求会报 `no such column: push_muted`。

```bash
npm run db:migrate:local
```

```bash
npm run db:migrate:remote
```

`wrangler.jsonc` 里的 `database_id` 现在还是 `local-dev-placeholder`。如果还没有线上数据库，先 `npx wrangler d1 create day-up-v3`，把返回的 id 填进去。

## 2. 生成密钥

只打印在终端里，不写文件。**只生成一次**：换密钥后所有人的订阅都会失效，要重新开通知。

```bash
npm run vapid
```

## 3. 设置线上 secret

每条命令会提示粘贴内容。`VAPID_SUBJECT` 填 `mailto:你的邮箱`，苹果和谷歌会用它联系你。

```bash
npx wrangler secret put VAPID_PUBLIC_KEY
```

```bash
npx wrangler secret put VAPID_PRIVATE_KEY
```

```bash
npx wrangler secret put VAPID_SUBJECT
```

不要在线上设置 `PUSH_TEST_ORIGIN`，它只给冒烟测试放行假的推送服务。

## 4. 部署

```bash
npm run deploy
```

Cron（每 15 分钟）写在 `wrangler.jsonc` 里，部署时一起生效。

**套餐：** Cloudflare 免费版每次 Cron 只有 50 个子请求（D1 查询也算）和 10 ms CPU，一次扫描每人要查好几次库，只够几个人。真实用户用之前请换 Workers Paid（30 秒 CPU、10000 个子请求）。限额以[官方文档](https://developers.cloudflare.com/workers/platform/limits/)为准。

## 5. 验收

必须是 HTTPS 的线上地址，手机才能测。

1. 登录，完成一件事，今天页出现“开通知”的卡（iPhone 是“放到主屏幕”）。
2. **iPhone（iOS 16.4 以上）：** Safari 分享 → 添加到主屏幕 → 从主屏幕打开。主屏幕版和 Safari 的登录状态不共用，要**再登录一次**，然后开通知。
3. 右上角铃铛 → 发一条试试。收到就说明密钥和订阅都通了。
4. 关掉页面，第二天 7–9 点之间（每人每天错开）应该收到早安，点开直达今天页。
5. 铃铛 → 全部静音，之后不再收到。

本地用 ego lite 测过：真实推送服务能送达、通知内容正确。**系统通知的点击没有传到 Service Worker**（两条通知都还留着），所以第 4 步的点开直达请务必在手机上确认一次。处理逻辑本身有冒烟覆盖。

看扫描日志：

```bash
npx wrangler tail
```

看送达和点开（`events` 表，`props_json` 里有 reason、ok、gone、failed）：

```bash
npx wrangler d1 execute DB --remote --command "SELECT name, COUNT(*) AS n FROM events WHERE name IN ('push_subscribe','push_sent','push_open') GROUP BY name"
```

## 本地调试

在 `.dev.vars` 里填好第 2 步的三项（用另一对测试密钥也行），带 `--test-scheduled` 启动，然后手动触发一次扫描：

```bash
npx wrangler dev --ip 127.0.0.1 --port 8788 --persist-to .wrangler/state --test-scheduled
```

```bash
curl "http://localhost:8788/__scheduled?cron=*/15+*+*+*+*"
```

## 规则和没做的

- 判断在 `src/lib/invite.ts`，页面拉取和定时扫描共用：配额、23 点到 7 点、回访优先、连续 3 次没回至少隔两天。
- 定时扫描比页面多两条：每人每天错开两小时内发，不卡点；推送最多存 3 小时，且不会拖到 23 点之后送达。
- 用户没打开的日子，扫描不写 `daily_tasks`，否则这些日子会在周回顾里变成“排了没做”。
- 主动消息如果拿没做的事施压（`nagging()`），换成固定的安全文案。
- **没做：** 邮件兜底、周回顾推送、自定义提醒时间、PRD 的“连续 3 条未点开自动降一档”。目前长期不回的人仍然会每两天收到一条，建议下一步先补降频。
- Service Worker 只管推送，不做离线缓存。
