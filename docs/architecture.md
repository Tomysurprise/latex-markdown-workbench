# 架构与文档模型

- `src/core/model.ts` 定义共享 IR、诊断、宏配置、文件格式和转换选项。文档包含节点、宏、导言和诊断。节点可递归表示段落、标题、列表、引用、代码、表格和行内内容。
- `src/core/latex.ts` 将 Unified LaTeX 的语法树投影到 IR，保留原始偏移。适配层扫描命令附近的可选参数和分组，补报解析库容许的落单控制符。
- `src/core/markdown.ts` 先用 remark 建立 CommonMark/GFM 结构，识别应保护的代码、HTML 和链接目标，再遮蔽数学内容并重新解析。自定义识别处理两套数学定界符和货币规则，避免将公式中的下划线和管道字符解析为 Markdown。
- `src/core/convert.ts` 检查宏及交叉引用、计算统计并调用目标序列化器。`serialize.ts` 生成 Markdown 或 TeX。
- `src/core/quality.ts` 重解析实际输出，比较公式、结构和引用，并生成有时限的逐行差异。KaTeX 禁用 trust，并复用一次检查内的相同公式渲染结果。
- `src/core/conversion.worker.ts` 在 Web Worker 中处理转换。主编辑器和文件队列使用独立 Worker。前端服务封装消息和错误。
- `src/app/` 提供 CodeMirror 双栏和面板。`src/services/` 提供编码检测、下载、ZIP、单并发队列和 Dexie 存储。

源位置使用从 0 开始的 UTF-16 偏移，行列从 1 开始，结束偏移不包含结尾字符。跨文档质量诊断可能只有结构统计。数学节点包含体文本、行内/块级标志、输入定界符、环境、标签、显式标记和引用。只有 KaTeX 的禁用信任输出会插入为 HTML，普通用户 HTML 作为文本显示。
