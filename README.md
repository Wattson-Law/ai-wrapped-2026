# AI26 · 2026 AI 娘年度审讯报告

> **《把今年和 DeepSeek 的聊天记录导出来，发现我凌晨三点问了 80 次同一件事》**
>
> 在线体验：https://wattson-law.github.io/ai-wrapped-2026/ （支持 `?style=pixel` 或 `?style=mira`）
>
> 100% 浏览器纯本地计算：**零服务器、断网可运行、聊天记录绝不上传**。

## 视觉风格与角色资产

- **双维度视觉系统（致敬 [`orca-session-share`](https://github.com/Wattson-Law/skills/blob/main/orca-session-share/SKILL.md)）**：
  - **Mira 现代手账风 ↔ Pixel 精品卡带像素风**：点击右上角 4 格像素钮触发螺旋像素波浪 View Transition；像素模式下启用 SIL OFL 1.1 **Fusion Pixel 12px 简体中文点阵字体**、硬切角卡带边框、16×16 像素光标，以及 **Bayer 抖动点阵化 AI 娘立绘**（点击可弹高清原图 Lightbox）。
  - **浅色暖纸 ↔ 深色暗夜**：右上角 3D 翻转日月硬币按钮 + 圆形光波扫屏切换。
- **7 位官方 AI 娘审讯官（资产源自 [`ai-girl-overdose`](https://github.com/Wattson-Law/ai-girl-overdose)）**：
  - **DeepSeek · 蓝鲸画师** / **Qwen · 紫发扇娘** / **GPT · 白龙** / **Claude · 橙发书娘** / **Gemini · 星星猫** / **Kimi · 月光长笛手** / **GLM · 黑狼**
  - 每页报告根据你的真实数据自动切换表情与台词（如 PUA 指数超标 → `hang-limp` 委屈耷拉；凌晨 3 点破防 → `hang-surprise` 熬夜惊醒；重生成打回太多 → `hang-kick1` 蹬腿抗议；礼貌天花板 → `cheer` 开心欢呼）。

## 全格式会话兼容

支持一次拖入多个平台文件合并分析：
- **DeepSeek 官方导出**（`.zip` / `conversations.json`：解析 `mapping` 树、`REQUEST`/`THINK` 思考链、`RESPONSE`、`SEARCH` 与重生成分支）
- **ChatGPT 官方导出**（`.zip` / `conversations.json` / `chat.html`）
- **Claude 官方导出**（`.zip` / `conversations.json` 含 `thinking` 块）
- **Qwen / Kimi / 豆包 / 通义 / OpenWebUI / Cherry Studio / ChatBox / LobeChat / NextChat**
- **插件与手工格式**：`.jsonl` / `.md` / `.txt` / `.csv` / `.html` / 批量 `.md` 压缩包 / **直接粘贴文本**

## 本地运行、测试与发码

```bash
# 本地启动预览
python -m http.server 8080

# 运行全格式 + 70 张角色资产自动化测试
node tests/run-tests.mjs

# 批量生成 5 元发卡网兑换码
node scripts/gen-codes.mjs 500 > codes.txt
```

- 体验测试码：`AI26-BILI-DEMO`（正式上线前在 `js/redeem.js` 中移除并替换为你的 16688 / B站小店收款链接）。
- B站整活实录脚本见 [`LAUNCH_PLAYBOOK.md`](./LAUNCH_PLAYBOOK.md)。
