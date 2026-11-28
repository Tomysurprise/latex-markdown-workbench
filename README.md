# LaTeX ↔ Markdown 工作台

本地优先的双向文档转换器。规格见 LaTeX_Markdown_Converter_Codex_Prompt.md。

## 实施顺序

0. 检查工作区并锁定依赖。
1. 建立共享文档模型及带源定位的解析器。
2. 完成双向序列化、宏及编号往返。
3. 接入本地公式渲染、诊断和差异比较。
4. 建设可访问的双栏编辑工作台。
5. 加入导入、下载、批量处理和 ZIP。
6. 加入存储、恢复及数据清理。
7. 验证转换、异常、交互、兼容性和安全边界。
8. 验证生产构建并补齐部署及限制说明。

## 本地运行

使用 Node.js 22.13+ 的 22.x 分支或 Node.js 24+，及 npm。

```sh
npm ci
npm run dev
```

从终端打开 Vite 输出的地址，通常为 `http://localhost:5173`。首次使用可点击「载入示例」，或直接粘贴、选择、拖入本地文件。

```sh
npm run build
npm run preview
```

将 `dist/` 作为静态网站目录。通过 HTTP 或 HTTPS 服务该目录。应用需要加载 Worker 和模块资源。

## 功能

- 双向转换单公式、批量数学片段和完整文档。支持两套数学定界符、TeX 片段与完整文档导出。
- CodeMirror 6 提供可拖动调宽的双栏、两种语法模式、查找替换和撤销。实时转换约 300ms 防抖，可暂停或手动执行。输出默认只读，解锁后可编辑并反向用作输入。
- KaTeX 本地预览、可定位诊断、公式与结构统计、差异比较、分类公式工具箱和宏管理。
- 读取 `.tex`、`.md`、`.markdown`、`.txt`。文件夹可用时支持目录上传，批量任务可取消等待项、重试、删除、单项下载和 ZIP。
- 中文 / English、浅色 / 深色、桌面双栏与窄屏上下布局、草稿和最近文件恢复、历史管理。

技术栈为 React、严格 TypeScript、Vite、CodeMirror 6、unified/remark、Unified LaTeX、KaTeX、Dexie 和 JSZip。转换运行在 Worker 中。

## 静态部署

- **Vercel**　导入仓库并选择 Vite。根目录的 `vercel.json` 指定 `npm ci`、`npm run build` 和 `dist`。在项目设置选择满足版本要求的 Node.js。 [Vercel Vite 文档](https://vercel.com/docs/frameworks/frontend/vite)
- **GitHub Pages**　将项目推送到仓库，在 Settings → Pages → Build and deployment 将 Source 设置为 GitHub Actions，随后运行 `Deploy GitHub Pages`。工作流默认在推送 `main` 后运行，也可手动触发。其他默认分支需调整工作流。构建使用相对路径，支持仓库子目录。 [GitHub Pages 发布设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 转换与隐私

- LaTeX 常见数学环境、宏定义、显式编号、公式标签和引用尽可能保持原文。TeX 复杂环境或命令以代码和元数据保留并提示，无法等价转换的 Markdown 结构以 TeX 注释保留。
- 完整 TeX 默认采用 `article`，根据内容加载 `amsmath`、`amssymb`、`graphicx`、`hyperref`、`ulem` 等。中文正文会添加 `ctex`，可用具有中文字体和相关宏包的 XeLaTeX 环境编译。
- 导入的宏保留定义，手动宏优先用于预览。KaTeX 对带默认参数的宏和全文自动编号的支持有限。链接、标签、宏的往返协议见 [转换规则](docs/conversion.md)。
- 文档、宏、草稿、历史及最近文件留在当前浏览器。IndexedDB 的 `lm-workbench` 保存工作区数据，localStorage 的 `lm-workbench.preferences` 保存主题与语言。最近历史最多 40 条和 500 万字符，单条超过 200 万字符跳过历史，最近文件超过 100 万字符仅保留文件名和元信息。清理站点数据或使用另一个浏览器会影响恢复。
- 生产资源随构建发布，运行时没有 CDN、外部 API 或遥测。预览中的外部链接与图片路径为惰性文本，原始 HTML 显示为文本。生产站点首次加载仍需要访问站点资源。

## 验证

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium firefox webkit
npm run test:e2e
```

完整 E2E 套件还需要已安装 Microsoft Edge。可在环境中安装 Edge，或通过 `--project` 选择浏览器。安装 npm 包及 Playwright 浏览器时需要联网。Windows 的 WebKit 测试用于 Safari 引擎兼容性验证，原生 macOS Safari 和 iOS Safari 需要对应环境。

[架构与 IR](docs/architecture.md) · [转换规则](docs/conversion.md) · [兼容性与限制](docs/compatibility.md) · [测试策略](docs/testing.md) · [28 项需求追踪](docs/requirements.md)
