# AI26 · 2026 人机年度体检报告

> **《把今年和 DeepSeek 的聊天记录导出来，发现我凌晨三点问了 80 次同一件事》**
>
> 100% 浏览器纯本地计算的 AI 对话年度体检工具：**零服务器、断网可运行、聊天记录绝不上传**。

## 核心亮点

- **全格式兼容（可一次拖入多个平台文件自动合并）**：
  - **DeepSeek 官方导出**（`.zip` / `conversations.json`：`mapping` 树 + `REQUEST` / `THINK` 深度思考链 / `RESPONSE` / `SEARCH` / 重生成分支统计）
  - **ChatGPT 官方导出**（`.zip` / `conversations.json` / `chat.html`）
  - **Claude 官方导出**（`.zip` / `conversations.json` 含 `thinking` 块）
  - **第三方客户端 & 国内平台**：OpenWebUI / Cherry Studio / ChatBox / LobeChat / NextChat / Kimi / 豆包 / 通义千问 JSON
  - **插件与手工格式**：`.jsonl` / `.md` / `.txt` / `.csv` / `.html`（自动解析 `<think>...</think>` 与中文/ISO 时间戳），并支持**直接粘贴文本**
- **13 页高密度 B站整活体验**：
  - 3 套实时切换视觉皮肤：**暗夜终端 / 红黑审讯档案 / 暖纸杂志**
  - **DeepSeek 专属炸点**：统计 `THINK` 深度思考链烧干字数 + 不满意重生成打回次数
  - **赛博 PUA 指数**：礼貌用语 vs 甲方暴躁词拔河鉴定
  - **凌晨 0–5 点破防与深夜执念**：精准定位凌晨反复追问最多次的那“同一件事”与最晚时间戳
  - 一键隐私打码 + 零版权 Web Audio 合成 BGM 自动播放
- **一键交付与裂变闭环**：
  - 浏览器本地直出 **9:16 带 BGM 竖版整活短视频**（`Canvas + MediaRecorder`）
  - 导出 **1080×1920 高清总结长图 PNG**（支持免费试看水印版 / 5元无水印版）
  - 零后端 `#share=...` 脱敏好友分享链接（底部自动带「我也要测一份」）
  - 完整汇总 `CSV` / `JSON` 原始统计下载

## 本地运行与测试

```bash
# 1. 启动本地静态预览
python -m http.server 8080

# 2. 运行全格式自动化测试套件（需 Node 20+）
node tests/run-tests.mjs

# 3. 批量生成 5 元发卡网兑换码
node scripts/gen-codes.mjs 500 > codes.txt
```

- 体验完整版解锁与导出视频功能，可输入内置体验码：`AI26-BILI-DEMO`（正式上线前在 `js/redeem.js` 中移除 `demoCodes` 并替换你的 16688 / B站小店购买链接）。
- B站整活视频分镜脚本与部署清单见 [`LAUNCH_PLAYBOOK.md`](./LAUNCH_PLAYBOOK.md)。
