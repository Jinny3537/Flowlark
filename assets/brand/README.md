# Flowlark 品牌资源

**Where prototypes flow**

## 标记：glide

一只滑翔的云雀，下面两道是它掠过的气流。云雀（lark）取自产品名，滑翔与气流对应 slogan 里的 flow —— 原型在版本之间流动。

| 文件 | 用途 |
|---|---|
| `flowlark-mark.svg` | 主标记，透明底，纯色青绿。用于头部、文档、README |
| `flowlark-app-icon.svg` | 应用图标，圆角方块底 + 白色标记。用于桌面端、favicon、任务栏 |

Web 端另有三份拷贝在 `web/public/`（`logo.svg` / `app-icon.svg` / `favicon.svg`），由构建直接产出到 `dist/`。**改动请改这里，再同步过去**，别只改一边。

界面使用 `/logo.svg`；React 工作台外壳在 `web/src/components/AppShell.tsx` 中统一实现品牌标记。

## 颜色

标记和 UI 都使用单一纯色，避免渐变和发光效果：

| 名称 | 值 | 用在哪 |
|---|---|---|
| **主色** | `#328D61` | 标记、按钮、链接、选中态 |
| 主色悬停 | `#247047` | hover |
| 主色按下 | `#1B5537` | active |
| 描边 | `#B8DFC9` | 卡片边框、引用块左边线 |
| 浅底 | `#EDF8F2` | 选中行、引用块背景 |

界面颜色 token 位于 `web/src/styles/global.css`，Ant Design 主题 token 位于 `web/src/main.tsx` 的 `ConfigProvider`；调整品牌色时同步维护这两个当前来源。

## 用法边界

- 标记可以等比缩放，不要拉伸、不要旋转或添加滤镜。
- 单色场景（印刷、深色底）继续使用同一套单色资源。
- 标记与文字「Flowlark」之间留 10px，小于这个间距会显得挤。
- Slogan 在窄屏（<1100px）自动隐藏，功能区优先。
