/**
 * 2026 人机年度体检报告 —— 全格式兼容与核心引擎自动化测试套件
 * 运行：node tests/run-tests.mjs
 */
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { extractConversationsFromZip, extractFilesFromZip } from "../js/zip.js";
import { parseExportData, parseTextDocument, parseMixedDocuments } from "../js/parsers.js";
import { analyzeConversations, maskTitle } from "../js/analyzer.js";
import { buildDemoExport } from "../js/demo-data.js";
import { signCodePayload, isValidOfflineCode } from "../js/redeem.js";
import { encodeSharePayload, decodeSharePayload } from "../js/exporter.js";
import { AI_GIRL_ORDER, getSlideCompanion, getSpriteUrl, resolveGirlId } from "../js/characters.js";
import fs from "node:fs";
import path from "node:path";

function buildTestZip(files, method = 8) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const { name, content } of files) {
    const nameBuf = Buffer.from(name, "utf8");
    const rawBuf = Buffer.from(content, "utf8");
    const compBuf = method === 8 ? zlib.deflateRawSync(rawBuf) : rawBuf;

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(compBuf.length, 18);
    lh.writeUInt32LE(rawBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    localParts.push(lh, nameBuf, compBuf);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(compBuf.length, 20);
    cd.writeUInt32LE(rawBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    cdParts.push(cd, nameBuf);

    offset += lh.length + nameBuf.length + compBuf.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

async function run() {
  let passed = 0;
  async function test(name, fn) {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  }

  console.log("=== Running AI Wrapped 2026 Full-Format Tests ===");

  // 1. DeepSeek 官方导出 + THINK + 重生成分支 + 凌晨三点执念
  await test("DeepSeek mapping + fragments(REQUEST/THINK/RESPONSE) + lateNightObsession", () => {
    const dsData = [
      {
        id: "ds-1",
        title: "凌晨三点排错 Python",
        inserted_at: "2026-04-12T19:30:00Z", // 北京时间 03:30
        updated_at: "2026-04-12T19:40:00Z",
        mapping: {
          r: { id: "r", parent: null, children: ["u1"], message: null },
          u1: {
            id: "u1",
            parent: "r",
            children: ["a1_old", "a1_new"],
            message: {
              model: "deepseek-reasoner",
              inserted_at: "2026-04-12T19:30:00Z",
              fragments: [{ type: "REQUEST", content: "不对！Python 脚本还是报错，别废话重写" }],
            },
          },
          a1_old: {
            id: "a1_old",
            parent: "u1",
            children: [],
            message: { model: "deepseek-reasoner", inserted_at: "2026-04-12T19:31:00Z", fragments: [{ type: "RESPONSE", content: "旧回答" }] },
          },
          a1_new: {
            id: "a1_new",
            parent: "u1",
            children: ["u2"],
            message: {
              model: "deepseek-reasoner",
              inserted_at: "2026-04-12T19:32:00Z",
              fragments: [
                { type: "THINK", content: "深度推理思考链内容测试".repeat(20) },
                { type: "RESPONSE", content: "这是修复后的 Python 代码" },
              ],
            },
          },
          u2: {
            id: "u2",
            parent: "a1_new",
            children: [],
            message: {
              model: "deepseek-reasoner",
              inserted_at: "2026-04-12T19:35:00Z",
              fragments: [{ type: "REQUEST", content: "刚才的报错修好了，谢谢大佬！" }],
            },
          },
        },
      },
    ];

    const parsed = parseExportData(dsData);
    assert.equal(parsed.platform, "deepseek");
    assert.equal(parsed.sessions[0].regenerateCount, 1);

    const stats = analyzeConversations(parsed, { year: 2026 });
    assert.equal(stats.totalUserMsgs, 2);
    assert.ok(stats.thinkChars >= 200);
    assert.equal(stats.lateNightCount, 2);
    assert.equal(stats.latestNight.time, "03:35");
    assert.equal(stats.lateNightObsession.term, "报错");
    assert.equal(stats.lateNightObsession.count, 2);
  });

  // 2. ChatGPT 官方导出 & chat.html 内嵌 jsonData
  await test("ChatGPT conversations.json & chat.html jsonData extraction", () => {
    const gptJson = [
      {
        title: "ChatGPT Test",
        create_time: 1775000000,
        update_time: 1775000200,
        current_node: "n3",
        mapping: {
          n1: { id: "n1", parent: null, children: ["n2"], message: null },
          n2: {
            id: "n2",
            parent: "n1",
            children: ["n3"],
            message: {
              author: { role: "user" },
              create_time: 1775000010,
              content: { content_type: "text", parts: ["Please help me write a React component, thanks!"] },
              metadata: {},
            },
          },
          n3: {
            id: "n3",
            parent: "n2",
            children: [],
            message: {
              author: { role: "assistant" },
              create_time: 1775000020,
              content: { content_type: "text", parts: ["Here is your React component."] },
              metadata: { model_slug: "gpt-4o" },
            },
          },
        },
      },
    ];
    const html = `<!doctype html><html><script>var jsonData = ${JSON.stringify(gptJson)}; var x = 1;</script></html>`;
    const doc = parseTextDocument(html, "chat.html", "html");
    const parsed = parseMixedDocuments([doc]);
    assert.equal(parsed.platform, "chatgpt");
    assert.equal(parsed.sessions[0].messages.length, 2);
  });

  // 3. Claude 官方导出 + 多平台混合合并
  await test("Claude chat_messages + OpenWebUI + multi-platform merge", () => {
    const claudeDoc = parseTextDocument(
      JSON.stringify([
        {
          uuid: "c-1",
          name: "论文润色讨论",
          created_at: "2026-06-01T10:00:00Z",
          chat_messages: [
            { sender: "human", text: "麻烦帮我润色一下论文摘要", created_at: "2026-06-01T10:00:05Z" },
            {
              sender: "assistant",
              text: "好的，这是润色后的版本。",
              content: [{ type: "thinking", thinking: "分析学术语体……" }, { type: "text", text: "好的，这是润色后的版本。" }],
              created_at: "2026-06-01T10:00:20Z",
            },
          ],
        },
      ]),
      "claude.json"
    );

    const openWebUiDoc = parseTextDocument(
      JSON.stringify([
        {
          id: "ow-1",
          title: "OpenWebUI 调试",
          created_at: 1776000000,
          chat: {
            history: {
              messages: {
                m1: { role: "user", content: "为什么部署又报错了", timestamp: 1776000001, childrenIds: ["m2", "m3"] },
                m2: { role: "assistant", content: "<think>先看端口配置</think>请检查 8080 端口", timestamp: 1776000005 },
                m3: { role: "assistant", content: "改用 3000 端口重试", timestamp: 1776000010 },
              },
            },
          },
        },
      ]),
      "openwebui.json"
    );

    const parsed = parseMixedDocuments([claudeDoc, openWebUiDoc]);
    assert.equal(parsed.platform, "mixed");
    assert.equal(parsed.sessions.length, 2);
    const owSess = parsed.sessions.find((s) => s.title === "OpenWebUI 调试");
    assert.equal(owSess.regenerateCount, 1);
    assert.ok(owSess.messages.some((m) => m.thinkText.includes("端口配置")));
  });

  // 4. Markdown / TXT 插件导出（含 <think> + 时间戳 + 中文角色）
  await test("Markdown & TXT export with <think> blocks and timestamps", () => {
    const md = `# 凌晨焦虑失眠记录

2026-07-19 03:18:00
## User
凌晨三点失眠焦虑睡不着，帮我聊聊怎么缓解内耗

## DeepSeek
<think>用户处于凌晨高焦虑状态，需要先共情再给呼吸法。</think>
深呼吸，先不要逼自己立刻睡着。

2026-07-19 03:25:00
**用户**：谢谢你，感觉稍微好一点了
**DeepSeek**：晚安，明天会更好。
`;
    const doc = parseTextDocument(md, "deepseek_20260719.md");
    const parsed = parseMixedDocuments([doc]);
    assert.equal(parsed.platform, "deepseek");
    const stats = analyzeConversations(parsed, { year: 2026 });
    assert.equal(stats.totalUserMsgs, 2);
    assert.equal(stats.lateNightCount, 2);
    assert.ok(stats.thinkChars > 10, "should parse <think> inside markdown");
    assert.equal(stats.latestNight.time, "03:25");
  });

  // 5. CSV & JSONL 兼容测试（含引号多行与问答成对列）
  await test("CSV (quoted multiline) & JSONL export parsing", () => {
    const csv = `title,time,prompt,response,thinking
"周报润色","2026-05-02 02:10","帮我润色周报，\n顺便去一下AI味","这是润色后的\n正式版本","分析职场语体"
"周报润色","2026-05-02 02:15","不对重写，太浮夸了","已改为务实版本",""
`;
    const csvDoc = parseTextDocument(csv, "kimi_export.csv", "csv");
    const jsonl = [
      JSON.stringify({ role: "user", content: "豆包帮我看看这段报错", timestamp: "2026-08-01T06:00:00Z" }),
      JSON.stringify({ role: "assistant", content: "少了一个右括号", timestamp: "2026-08-01T06:00:05Z" }),
    ].join("\n");
    const jsonlDoc = parseTextDocument(jsonl, "doubao.jsonl", "jsonl");

    const parsed = parseMixedDocuments([csvDoc, jsonlDoc]);
    assert.equal(parsed.sessions.length, 2);
    const stats = analyzeConversations(parsed, { year: 2026 });
    assert.equal(stats.totalUserMsgs, 3);
    assert.equal(stats.lateNightCount, 2);
    assert.ok(stats.thinkChars >= 4);
  });

  // 6. 原生 ZIP (Deflate) 解压：官方 JSON 包 + 多文件 Markdown 插件包
  await test("Native ZIP extraction (official conversations.json + batch .md ZIP)", async () => {
    const sample = [{ id: "z1", title: "ZIP测试", messages: [{ role: "user", content: "你好测试", timestamp: "2026-05-01T12:00:00Z" }] }];
    const zipJsonBuf = buildTestZip(
      [
        { name: "user.json", content: '{"email":"test@example.com"}' },
        { name: "conversations.json", content: JSON.stringify(sample) },
      ],
      8
    );
    const extracted = await extractConversationsFromZip(zipJsonBuf);
    assert.equal(extracted.filename, "conversations.json");

    const zipMdBuf = buildTestZip(
      [
        { name: "chats/2026-03-01-a.md", content: "用户：报错了帮我修\nDeepSeek：修好了" },
        { name: "chats/2026-03-02-b.md", content: "用户：又报错了\nDeepSeek：再修一次" },
      ],
      8
    );
    const mdFiles = await extractFilesFromZip(zipMdBuf);
    assert.equal(mdFiles.length, 2);
    const docs = mdFiles.map((f) => parseTextDocument(f.text, f.name, f.ext));
    const parsed = parseMixedDocuments(docs);
    assert.equal(parsed.sessions.length, 2);
  });

  // 7. Demo 数据 + 脱敏分享链接 + 兑换码全套验证
  await test("Demo report + lateNightObsession + share round-trip + redeem anti-forgery", () => {
    const stats = analyzeConversations(parseExportData(buildDemoExport()), { year: 2026 });
    assert.ok(stats.totalSessions >= 100);
    assert.ok(stats.totalChars >= 300000);
    assert.ok(stats.thinkChars >= 200000);
    assert.ok(stats.lateNightObsession && stats.lateNightObsession.count >= 10);

    const encoded = encodeSharePayload(stats, { girlId: "qwen", style: "pixel" });
    const decoded = decodeSharePayload(encoded);
    assert.equal(decoded.isSharedView, true);
    assert.equal(decoded.sharedGirlId, "qwen");
    assert.equal(decoded.sharedStyle, "pixel");
    assert.equal(decoded.lateNightObsession.term, stats.lateNightObsession.term);
    assert.equal(decoded.lateNightObsession.count, stats.lateNightObsession.count);

    const valid = signCodePayload("K7M9");
    assert.equal(isValidOfflineCode(valid), true);
    assert.equal(isValidOfflineCode("AI26-K7M9-AAAA"), false);
    assert.equal(maskTitle("凌晨三点排错指南"), "凌晨****指南");
  });

  // 8. 7位官方 AI 娘资产完整性 & 动态表情台词映射
  await test("All 7 ai-girl-overdose character sprites & dynamic slide poses verified", () => {
    const rootDir = path.resolve(import.meta.dirname, "..");
    const poses = ["face", "idle", "talk", "think", "audit", "type", "cheer", "hang-limp", "hang-surprise", "hang-kick1"];
    for (const gid of AI_GIRL_ORDER) {
      for (const pose of poses) {
        const rel = getSpriteUrl(gid, pose).replace(/^\.\//, "");
        assert.ok(fs.existsSync(path.join(rootDir, rel)), `Missing sprite: ${rel}`);
      }
    }
    assert.equal(resolveGirlId("chatgpt"), "gpt");
    assert.equal(resolveGirlId("qwen"), "qwen");
    const stats = analyzeConversations(parseExportData(buildDemoExport()), { year: 2026 });
    const puaSlide = getSlideCompanion(3, stats, "deepseek");
    assert.equal(puaSlide.pose, "hang-limp", "high PUA demo should trigger hang-limp sprite");
    const nightSlide = getSlideCompanion(4, stats, "qwen");
    assert.equal(nightSlide.pose, "hang-surprise", "late night demo should trigger hang-surprise sprite");
  });

  console.log(`\nAll ${passed} full-format tests passed!`);
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
