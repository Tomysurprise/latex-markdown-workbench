# 转换规则与元数据

| 输入 | 转换行为 |
| --- | --- |
| TeX 章节、强调及列表 | 映射 Markdown 标题、强调与列表。复杂章节参数、列表及未知环境保留 TeX 源。 |
| Markdown GFM | 转换表格、删除线、引用、任务列表、图片、链接和代码。 |
| TeX 简单表格 | 处理等列数的 l/c/r tabular。Markdown 用首行作表头。跨行、跨列、横线和复合列格式保留 TeX 源。 |
| 图片 | 保留可用路径。可选 TeX 参数存为 Markdown 图片标题 lm:graphics:…。远程或复杂路径写入 TeX 注释。 |
| 代码 | Markdown fenced code 转 verbatim。含字面结束命令时转义并给出诊断。 |
| 未知结构 | 未知 TeX 块输出 lm-tex 围栏，未知行内 TeX 使用带可逆元数据的 Markdown 代码链接。未知 Markdown 写入 TeX 注释。 |

转换前后空白、代码围栏、列表缩进及 URL 格式可能变化。TeX 输出对普通文本保留字符做转义。

## 公式与宏

Markdown 支持 `$…$`、`$$…$$`、`\(…\)`、`\[…\]`。输出可用美元、反斜杠或保留原格式。定界符与公式内容冲突或数字公式可能被误认为货币时，输出可改用另一套定界符。无定界符的 TeX 可自动识别，也可显式按公式或文档处理。

顶层 `align`、`gather`、`multline`、`equation` 保持原环境。`cases`、矩阵、`aligned`、`array` 等在 TeX 导出中使用外层数学模式。KaTeX 的 multline 预览使用 gathered 近似。

读取 `newcommand`、`renewcommand`、`providecommand` 和顺序参数形式的 `def`。保留原始定义链，手动宏覆盖同名定义。参数、冲突和递归有诊断。带默认参数的宏保留定义，KaTeX 预览可能无法渲染该宏。

## Markdown 往返约定

- 块级公式保留 `\tag` 和 `\label`。锚点格式为 `<a id="lm-eq-HEX"></a>`，HEX 为标签 UTF-8 的小写十六进制。
- `\ref` 和 `\eqref` 转为以 `#lm-eq-HEX` 为目标的链接，标题分别为 `lm:ref` 和 `lm:eqref`。未解析引用以显示原始代码的链接保留。
- 导言、文档类和宏分别写入 `<!--lm:preamble:HEX-->`、`<!--lm:class:HEX-->`、`<!--lm:macro:HEX-->`。未知命令和未解析引用的代码链接使用同样的编码。
- 部分 Markdown 宿主过滤 HTML 锚点或不渲染外层数学定界符中的 TeX 环境。KaTeX 不计算全文交叉引用编号，实际编号依赖 TeX 编译。

完整导出默认用 `article`，导入文档则可恢复其文档类及导言。包含中日韩文字的正文按需加入 `ctex`。中文文档可用 XeLaTeX 和完整 TeX 发行版编译。图片依赖、用户宏及未知 TeX 仍可能要求额外文件或宏包。
