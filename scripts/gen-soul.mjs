// 把 src/data/soul.json 生成给前端用的 public/soul.js。人格内容只改 soul.json，改完跑一次：node scripts/gen-soul.mjs
import { readFileSync, writeFileSync } from "node:fs";
const soul = JSON.parse(readFileSync(new URL("../src/data/soul.json", import.meta.url), "utf8"));
writeFileSync(new URL("../public/soul.js", import.meta.url), `/* 由 scripts/gen-soul.mjs 从 src/data/soul.json 生成，不要手改。 */\nwindow.DU_SOUL = ${JSON.stringify(soul)};\n`);
console.log(`public/soul.js：${Object.keys(soul).length} 位`);
