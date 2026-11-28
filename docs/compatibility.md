# 兼容性与已知限制

| 功能 | 行为 |
| --- | --- |
| Chrome/Chromium | Playwright 的 Chromium 项目运行核心流程。 |
| Edge | Playwright msedge 项目使用机器上的 Microsoft Edge。 |
| Firefox | Playwright Firefox 项目测试核心流程。 |
| Safari | Windows 使用 Playwright WebKit 进行引擎验证。原生 Safari 需在 macOS 和 iOS 上验证。 |
| 手机 | iPhone 13 视口用于布局和核心交互测试。窄视口改用上下排版，工具箱可折叠。 |
| 文件夹导入 | 检测 webkitdirectory，不可用时打开多文件选择器。 |
| 剪贴板 | 优先 Clipboard API，然后尝试浏览器复制命令，仍不可用时手动选中文本。 |
| 本地存储 | IndexedDB 不可用时仍可转换，界面会提示保存失败。 |
| 预览资源 | 图片以路径和替代文字显示，外部链接以惰性文本显示。 |
| 离线 | 加载转换模块后可断网处理新内容。首次访问和加载未缓存的站点资源需要连接部署地址。 |

转换器不会执行 TeX，也不解析全部宏包语义。复杂浮动体、复杂表格、条件及自定义环境多以原文保留。跨文件标签、自动编号的实际数值、宏副作用和像素级排版取决于 TeX。Markdown 图片替代文字、普通链接标题和代码语言标注在 TeX 中没有通用对应。
