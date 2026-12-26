# 弈间 · Chess & Cheers

- 在仓库根目录运行 `npm test`（Node.js 22+），执行 `tests/*.test.js`。
- 运行 `npm run build`，由 `scripts/check.mjs` 检查模块语法和静态资源。新增模块时同步更新检查清单。
- 运行 `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist`，在 `http://127.0.0.1:4173` 验证交互。
- 在 `dist/` 直接维护原生 ESM。对局与存档入口在 `app.js`，棋类规则统一接入 `game-rules.js`，三维棋盘在 `board3d.js`。
- 保留 `chess-cheers-v1` 存档兼容性。将生成文件 `dist/xiangqi-endgame-table.js` 视为只读。
