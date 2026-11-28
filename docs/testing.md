# 测试策略

- `npm run typecheck` 检查严格 TypeScript 类型。`npm run lint` 运行 ESLint。
- `npm test` 运行 Vitest 单元及集成测试，覆盖 A–K 规格样例、常见数学环境、结构和错误定位、双向一致性、宏与编号、KaTeX、React 预览、文件、ZIP 及 IndexedDB。
- `npm run build` 生成生产静态包。`npm run test:e2e` 将生产包部署到本机 /workbench/ 子路径，在 Chromium、Firefox、WebKit、Edge 和 iPhone 13 视口验证编辑、预览、解锁、反向转换、文件、ZIP、历史、离线和清理。
- 单浏览器例为 `npm run test:e2e -- --project=chromium`。测试服务器使用本机 4182 端口。启用全局代理时应对 `127.0.0.1,localhost` 设置代理例外。
- 使用 `npx playwright show-trace <trace.zip>` 调查失败。

## 交付验证记录 · 2026-11-28

| 检查 | 实际结果 |
| --- | --- |
| 安装和静态检查 | Windows、Node.js 22.20.0 下 `npm ci`、TypeScript、ESLint 通过。 |
| 单元与集成 | 7 个测试文件，54 项全部通过。超过 100 KB 的 Markdown 样例保留并渲染全部 650 个公式。 |
| 跨浏览器 E2E | Chromium、Firefox、WebKit、Microsoft Edge、iPhone 13 模拟视口各 5 项，合计 25 项通过。 |
| 离线与隐私 | 在已加载应用中切换离线，编辑后仍能转换和预览，没有向外站发起请求。 |
| 开发与生产 | Chromium 验证 Vite 开发服务与根路径生产预览。构建通过，E2E 使用实际静态包和仓库子路径。 |
| 完整 TeX | 含表格、列表、代码和公式的英文导出样例以及中文公式导出样例，均通过桌面 LaTeX 编译器编译。 |

Vite 对包含 CodeMirror 语言模块的资源块给出默认体积提示。原生 Safari 和真实 iPhone 设备仍需在相应平台运行验证。
