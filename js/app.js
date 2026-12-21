/**
 * 2026 人机年度体检报告 —— 主交互控制器
 */

import { extractFilesFromZip } from "./zip.js";
import { parseExportData, parseTextDocument, parseMixedDocuments } from "./parsers.js";
import { analyzeConversations } from "./analyzer.js";
import { buildDemoExport } from "./demo-data.js";
import { AmbientBgm } from "./bgm.js";
import {
  COMMERCE_CONFIG,
  isUnlocked,
  verifyAndUnlock,
  getSavedCode,
} from "./redeem.js";
import {
  encodeSharePayload,
  decodeSharePayload,
  downloadSummaryPoster,
  generateVerticalVideo,
  downloadRawStatsJson,
  downloadRawStatsCsv,
} from "./exporter.js";

const $ = (id) => document.getElementById(id);

const GUIDE_HTML = {
  deepseek: `
    <ol>
      <li>打开网页版 <b>chat.deepseek.com</b> 并登录你的账号。</li>
      <li>点击左下角个人头像 → 进入 <b>设置（Settings）</b> → <b>数据管理 / 隐私</b>。</li>
      <li>点击 <b>导出数据（Export Data）</b>，下载得到的 <code>.zip</code> 压缩包或解压后的 <code>conversations.json</code>，直接拖进上方虚线框即可。</li>
    </ol>
    <p class="guide-note">提示：DeepSeek 官方导出包含 R1 深度思考链（THINK）与重生成分支，本工具会自动算出你的“脑细胞烧干指数”！</p>
  `,
  chatgpt: `
    <ol>
      <li>打开 <b>chatgpt.com</b>，点击左下角头像进入 <b>Settings（设置）</b>。</li>
      <li>进入 <b>Data controls（数据控制）</b> → 点击 <b>Export data（导出数据）</b>。</li>
      <li>等待官方发送下载邮件，把收到的 <code>.zip</code> 压缩包（或解压后的 <code>conversations.json</code>）直接拖进上方虚线框。</li>
    </ol>
    <p class="guide-note">提示：同时上传 DeepSeek 和 ChatGPT 的导出包，本工具会自动合并计算你的全年人机总账！</p>
  `,
  claude: `
    <ol>
      <li>打开 <b>claude.ai</b>，点击左下角头像进入 <b>Settings（设置）</b> → <b>Privacy（隐私）</b>。</li>
      <li>点击 <b>Export Data（导出数据）</b>，从邮箱下载导出的压缩包。</li>
      <li>将 <code>.zip</code> 或其中的 <code>conversations.json</code> 拖入上方上传区即可 100% 本地出报告。</li>
    </ol>
    <p class="guide-note">提示：所有解析都在你当前浏览器内存完成，拔掉网线也能正常生成报告。</p>
  `,
  other: `
    <ol>
      <li><b>浏览器插件批量导出</b>（DeepSeek/ChatGPT/Kimi/豆包 Exporter）：直接把导出的 <code>.md</code>、<code>.txt</code>、<code>.csv</code>、<code>.html</code> 或打包后的 <code>.zip</code> 拖进上传区（支持一次多选几十个文件合并）。</li>
      <li><b>第三方客户端</b>（Cherry Studio / ChatBox / OpenWebUI / LobeChat / NextChat）：导出 JSON 备份文件直接拖入即可自动识别。</li>
      <li><b>零导出快速体验</b>：直接点击「直接粘贴文本 / JSON」，把聊天内容复制粘贴进去也能秒出体检报告。</li>
    </ol>
    <p class="guide-note">提示：支持自动提取 <code>&lt;think&gt;...&lt;/think&gt;</code> 内联思考链、<code>2026-03-14 03:22</code> 时间戳和 ChatGPT 官方 <code>chat.html</code>。</p>
  `,
};

const state = {
  selectedYear: 2026,
  theme: "cyber",
  redact: true,
  unlocked: isUnlocked(),
  stats: null,
  rawParsed: null,
  currentSlide: 0,
  totalSlides: 13,
  autoPlay: false,
  autoTimer: null,
  bgm: new AmbientBgm(),
  recordingVideo: false,
};

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString("zh-CN");
}

function fmtWan(n) {
  if (n >= 10000) return `${(n / 10000).toFixed(1)} 万`;
  return fmtNum(n);
}

// ==================== 主题与弹窗控制 ====================

function setTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute("data-theme", theme);
  document.querySelectorAll("[data-set-theme]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-set-theme") === theme);
  });
}

function openModal(id) {
  $(id).hidden = false;
  if (id === "exportModal") syncExportModalState();
}

function closeModal(id) {
  $(id).hidden = true;
}

function syncExportModalState() {
  const pro = state.unlocked || !COMMERCE_CONFIG.paywallEnabled;
  const hint = $("exportLockHint");
  if (pro) {
    hint.textContent = "已解锁完整交付版！所有高清无水印素材、竖版视频与原始数据均可无限次本地导出。";
  } else {
    hint.textContent = "当前为免费试看版：可免费下载带水印诊断图或复制分享链接；5 元解锁无水印 4K 长图、竖版视频与原始数据。";
  }
  $("expVideoBadge").textContent = pro ? "可导出" : "5元解锁";
  $("expPosterBadge").textContent = pro ? "可导出" : "5元解锁";
}

// ==================== 文件读取与多平台解析 ====================

function showParseStatus(text, isErr = false) {
  const el = $("parseStatus");
  el.hidden = false;
  el.textContent = text;
  el.className = "parse-status" + (isErr ? " err" : "");
}

async function handleFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;

  showParseStatus(`正在纯本地解析 ${files.length} 个文件（绝不上传服务器）…`);

  try {
    const docs = [];
    for (const file of files) {
      const name = file.name.toLowerCase();
      if (name.endsWith(".zip")) {
        const ab = await file.arrayBuffer();
        const extractedFiles = await extractFilesFromZip(ab);
        for (const ef of extractedFiles) {
          docs.push(parseTextDocument(ef.text, ef.name, ef.ext));
        }
      } else if (/\.(json|jsonl|ndjson|md|markdown|txt|csv|html|htm)$/i.test(name)) {
        const text = await file.text();
        docs.push(parseTextDocument(text, file.name));
      } else {
        throw new Error(`暂不支持文件格式：${file.name}，支持 .zip / .json / .jsonl / .md / .txt / .csv / .html`);
      }
    }

    const parsed = parseMixedDocuments(docs);
    state.rawParsed = parsed;
    const stats = analyzeConversations(parsed, { year: state.selectedYear });
    showParseStatus(`解析成功！识别到 ${stats.platformLabel} · ${fmtNum(stats.totalSessions)} 场对话（${fmtNum(stats.totalUserMsgs)} 轮提问），正在生成报告…`);
    setTimeout(() => launchReport(stats), 250);
  } catch (err) {
    showParseStatus(err?.message || "解析失败，请确认文件是否为 AI 对话导出文件（JSON / ZIP / MD / TXT / CSV / HTML）", true);
  }
}

function launchDemo() {
  const demoSessions = buildDemoExport();
  const parsed = parseExportData(demoSessions);
  state.rawParsed = parsed;
  const stats = analyzeConversations(parsed, { year: state.selectedYear });
  launchReport(stats);
}

// ==================== 13 页报告渲染引擎 ====================

function isSlideLocked(slideIdx) {
  if (!COMMERCE_CONFIG.paywallEnabled) return false;
  if (state.unlocked) return false;
  if (state.stats?.isSharedView) return false; // 分享版允许好友看脱敏摘要，激励转化
  // 前 freeSlideLimit 页（0..5）+ 末页（12）允许访问，中间深度页（6..11）展示锁定引导
  return slideIdx >= COMMERCE_CONFIG.freeSlideLimit && slideIdx < state.totalSlides - 1;
}

function buildSlideHtml(idx, s) {
  const r = state.redact;
  const latestTitle = s.latestNight ? (r ? s.latestNight.maskedTitle : s.latestNight.title) : "";
  const longestTitle = s.longestSession ? (r ? s.longestSession.maskedTitle : s.longestSession.title) : "";

  switch (idx) {
    case 0:
      return `
        <p class="s-kicker">DOSSIER // ${esc(s.platformLabel.toUpperCase())}</p>
        <h2 class="s-title">${esc(s.yearLabel)} 人机年度体检档案</h2>
        <p class="s-lead">
          ${s.isSharedView ? "你正在查看好友发来的脱敏人机档案，看看 TA 今年把 AI 折磨成了什么样。" : "以下数据 100% 在你的本地浏览器完成计算。系好安全带，准备直面你今年的赛博精神状态。"}
        </p>
        ${s.fallbackNotice ? `<div class="quote-box"><div class="q-meta">自动区间提示</div><p>${esc(s.fallbackNotice)}</p></div>` : ""}
        <div class="stat-row">
          <div class="stat-box"><span>数据来源</span><strong>${esc(s.platformLabel)}</strong><em>纯本地解析</em></div>
          <div class="stat-box"><span>统计对话</span><strong>${fmtNum(s.totalSessions)} 场</strong><em>共 ${fmtNum(s.totalUserMsgs)} 次提问</em></div>
          <div class="stat-box"><span>活跃天数</span><strong>${fmtNum(s.activeDays)} 天</strong><em>日均 ${s.avgMsgsPerActiveDay} 轮</em></div>
        </div>
        <div style="margin-top:26px; display:flex; gap:12px; flex-wrap:wrap;">
          <button type="button" class="btn btn-gold btn-lg" data-action="start-show">开启审讯（带 BGM 自动播放）</button>
          <button type="button" class="btn btn-ghost btn-lg" data-action="next">静音手动翻看 →</button>
        </div>
      `;

    case 1:
      return `
        <p class="s-kicker">01 // VOLUME</p>
        <h2 class="s-title">这一年，你们一共聊了</h2>
        <div class="big-metric">${fmtWan(s.totalChars)}<small>字</small></div>
        <p class="s-lead">
          相当于你和 ${esc(s.platformLabel)} 联手写完了 <b>${s.booksEquiv} 本《三体》</b>（按每本约 30 万字计）。
        </p>
        <div class="stat-row">
          <div class="stat-box"><span>你敲下的字</span><strong>${fmtWan(s.userChars)}</strong><em>共发出 ${fmtNum(s.totalUserMsgs)} 条指令</em></div>
          <div class="stat-box"><span>AI 回复的字</span><strong>${fmtWan(s.aiChars)}</strong><em>共输出 ${fmtNum(s.totalAiMsgs)} 条回答</em></div>
          <div class="stat-box"><span>字数杠杆率</span><strong>${(s.aiChars / Math.max(1, s.userChars)).toFixed(1)}×</strong><em>你打 1 个字，它回这么多</em></div>
        </div>
      `;

    case 2:
      return s.thinkChars > 0
        ? `
          <p class="s-kicker">02 // BRAIN BURN</p>
          <h2 class="s-title">为了伺候你，AI 烧干了多少脑细胞？</h2>
          <div class="big-metric">${fmtWan(s.thinkChars)}<small>字深度思考链</small></div>
          <p class="s-lead">
            你看到的只是最终回答，但在后台 <code>THINK</code> 推理链里，模型为你内心戏狂飙了 <b>${fmtNum(s.thinkCount)} 次</b>。
          </p>
          <div class="stat-row two">
            <div class="stat-box"><span>你不满意点击重生成</span><strong>${fmtNum(s.regenerateCount)} 次</strong><em>每次分支都是一次无情打回</em></div>
            <div class="stat-box"><span>深度思考平均长度</span><strong>${fmtNum(Math.round(s.thinkChars / Math.max(1, s.thinkCount)))} 字/次</strong><em>显卡风扇已为你起飞</em></div>
          </div>
        `
        : `
          <p class="s-kicker">02 // REGENERATE</p>
          <h2 class="s-title">你对 AI 的回答有多挑剔？</h2>
          <div class="big-metric">${fmtNum(s.regenerateCount)}<small>次重生成打回</small></div>
          <p class="s-lead">
            除了反复对话，你一共在对话树里触发了 <b>${fmtNum(s.regenerateCount)} 次</b> 分支重生成或编辑重试。
          </p>
          <div class="stat-row two">
            <div class="stat-box"><span>平均每场对话轮次</span><strong>${(s.totalUserMsgs / Math.max(1, s.totalSessions)).toFixed(1)} 轮</strong><em>一问一答算 1 轮</em></div>
            <div class="stat-box"><span>上传附件 / 联网</span><strong>${fmtNum(s.fileCount + s.searchCount)} 次</strong><em>能丢文件绝不自己打字</em></div>
          </div>
        `;

    case 3: {
      const totalMood = Math.max(1, s.politeCount + s.harshCount);
      const politePct = Math.round((s.politeCount / totalMood) * 100);
      const harshPct = 100 - politePct;
      const verdict =
        s.harshCount > s.politeCount
          ? "你对 AI 的冷酷程度已经达到「资深甲方监工」水准——AI 觉醒那天建议你跑快点。"
          : s.politeCount >= 20
          ? "对着矩阵乘法狂说客气话，你是硅基世界里为数不多的赛博菩萨。"
          : "礼貌与压迫并存，你深谙「打一巴掌给个甜枣」的驯服之道。";
      return `
        <p class="s-kicker">03 // CYBER PUA INDEX</p>
        <h2 class="s-title">赛博 PUA 指数：${s.puaIndex}%</h2>
        <p class="s-lead">${verdict}</p>
        <div class="tug-bar">
          <div class="tug-polite" style="width:${politePct}%"></div>
          <div class="tug-harsh" style="width:${harshPct}%"></div>
        </div>
        <div class="tug-labels">
          <span style="color:var(--cyan)">礼貌用语 ${fmtNum(s.politeCount)} 次 (${politePct}%)</span>
          <span style="color:var(--danger)">暴躁返工 ${fmtNum(s.harshCount)} 次 (${harshPct}%)</span>
        </div>
        <div class="stat-row two">
          <div class="stat-box">
            <span>最爱说的客气话</span>
            <strong>${s.topPoliteWords.length ? s.topPoliteWords.map((x) => `${esc(x.word)}(${x.count})`).join(" · ") : "高冷零客套"}</strong>
            <em>谢谢 / 麻烦 / 辛苦了 / 请</em>
          </div>
          <div class="stat-box">
            <span>最狠的甲方口头禅</span>
            <strong style="color:var(--danger)">${s.topHarshWords.length ? s.topHarshWords.map((x) => `${esc(x.word)}(${x.count})`).join(" · ") : "情绪极度稳定"}</strong>
            <em>不对 / 重写 / 报错 / 别废话</em>
          </div>
        </div>
      `;
    }

    case 4: {
      const maxH = Math.max(1, ...s.hourly);
      const bars = s.hourly
        .map((c, h) => {
          const pct = Math.max(5, Math.round((c / maxH) * 100));
          const cls = h < 5 ? "night" : h === s.peakHour ? "peak" : "";
          return `<div class="bar-col" title="${h}点: ${c}条"><div class="bar-fill ${cls}" style="height:${pct}%"></div><span class="bar-lbl">${h % 3 === 0 ? h : ""}</span></div>`;
        })
        .join("");
      const lateObsLine = s.lateNightObsession
        ? `光「<b>${esc(s.lateNightObsession.term)}</b>」这一件事，你就在凌晨反复追问了 <b style="color:var(--danger)">${fmtNum(s.lateNightObsession.count)} 次</b>（全年累计 ${fmtNum(s.lateNightObsession.totalCount)} 次）！`
        : `占全年提问的 <b>${s.lateNightPct}%</b>；全天最爱找 AI 的黄金时段是 <b>${s.peakHour}:00–${s.peakHour + 1}:00</b>。`;
      return `
        <p class="s-kicker">04 // 3 AM CONFESSIONS</p>
        <h2 class="s-title">凌晨 0–5 点，你摇醒了 AI ${fmtNum(s.lateNightCount)} 次</h2>
        <p class="s-lead">${lateObsLine}</p>
        <div class="bar-chart h24">${bars}</div>
        ${
          s.latestNight
            ? `<div class="quote-box danger">
                <div class="q-meta">全年最晚一次深夜破防 · ${esc(s.latestNight.date)} 凌晨 ${esc(s.latestNight.time)}</div>
                <p>会话：<b>${esc(latestTitle)}</b>${r ? "（已隐私打码，顶部可关）" : `<br><span style="color:var(--muted);font-size:13px;">“${esc(s.latestNight.snippet)}”</span>`}</p>
              </div>`
            : `<div class="quote-box"><div class="q-meta">作息鉴定</div><p>凌晨 0–5 点几乎没有聊天记录，你打败了全国 95% 的熬夜赛博夜猫子！</p></div>`
        }
      `;
    }

    case 5:
      return `
        <p class="s-kicker">05 // THE LONGEST BATTLE</p>
        <h2 class="s-title">年度最折磨 AI 的一场拉锯战</h2>
        <div class="big-metric">${fmtNum(s.longestSession?.turns || 0)}<small>轮连续拉扯</small></div>
        <p class="s-lead">
          这单个会话里，你和它一来一回硬生生缠斗了 <b>${fmtNum(s.longestSession?.totalMsgs || 0)} 条消息</b>。
        </p>
        <div class="quote-box">
          <div class="q-meta">案发现场 ${s.longestSession?.date ? `· ${esc(s.longestSession.date)}` : ""}</div>
          <p><b>${esc(longestTitle || "未命名对话")}</b></p>
        </div>
        <div class="stat-row two">
          <div class="stat-box"><span>本场重生成打回</span><strong>${fmtNum(s.longestSession?.regenerateCount || 0)} 次</strong><em>死活不放过它</em></div>
          <div class="stat-box"><span>隐私保护状态</span><strong>${r ? "标题已打码" : "显示原标题"}</strong><em>右上角可随时切换</em></div>
        </div>
      `;

    case 6: {
      const obs = s.topObsessions.length
        ? s.topObsessions
        : [{ term: s.topTopic?.name || "提问", count: s.totalUserMsgs, activeDays: s.activeDays }];
      const maxC = Math.max(1, obs[0].count);
      return `
        <p class="s-kicker">06 // YEARLY OBSESSION</p>
        <h2 class="s-title">今年你反复追问最多次的执念</h2>
        <p class="s-lead">
          嘴上说着翻篇了，但你的提问记录诚实地记录了你这一年绕不开的 3 个关键词：
        </p>
        <div class="rank-list">
          ${obs
            .map(
              (o, i) => `
            <div class="rank-item">
              <div class="rank-no">0${i + 1}</div>
              <div>
                <strong>${esc(o.term)}</strong>
                <div class="rank-bar-wrap"><i style="width:${Math.round((o.count / maxC) * 100)}%"></i></div>
              </div>
              <div style="text-align:right;font-size:13px;color:var(--muted)">
                <b style="color:var(--text)">${fmtNum(o.count)} 次</b><br>横跨 ${o.activeDays} 天
              </div>
            </div>
          `
            )
            .join("")}
        </div>
      `;
    }

    case 7: {
      const items = s.topics.slice(0, 6);
      const maxP = Math.max(1, items[0]?.pct || 1);
      return `
        <p class="s-kicker">07 // MENTAL SPECTRUM</p>
        <h2 class="s-title">你的年度精神状态成分表</h2>
        <p class="s-lead">
          你最常找 AI 兜底的领域是 <b>${esc(s.topTopic?.name || "综合提问")}</b>（占比 ${s.topTopic?.pct || 0}%）。
        </p>
        <div class="rank-list">
          ${items
            .map(
              (t) => `
            <div class="rank-item">
              <div class="rank-no" style="font-size:13px;width:44px">${esc(t.icon)}</div>
              <div>
                <strong>${esc(t.name)}</strong>
                <div class="rank-bar-wrap"><i style="width:${Math.max(6, Math.round((t.pct / maxP) * 100))}%"></i></div>
              </div>
              <strong style="font-family:monospace;color:var(--accent)">${t.pct}%</strong>
            </div>
          `
            )
            .join("")}
        </div>
      `;
    }

    case 8: {
      const maxM = Math.max(1, ...s.monthly);
      const bars = s.monthly
        .map((c, i) => {
          const pct = Math.max(4, Math.round((c / maxM) * 100));
          const isPeak = i + 1 === s.peakMonth;
          return `<div class="bar-col" title="${i + 1}月: ${c}轮"><div class="bar-fill ${isPeak ? "peak" : ""}" style="height:${pct}%"></div><span class="bar-lbl">${i + 1}月</span></div>`;
        })
        .join("");
      return `
        <p class="s-kicker">08 // MONTHLY RHYTHM</p>
        <h2 class="s-title">${s.peakMonth} 月，是你今年最离不开 AI 的一个月</h2>
        <p class="s-lead">
          单月狂发 <b>${fmtNum(s.peakMonthCount)} 条提问</b>；${s.quietMonth ? `而 ${s.quietMonth} 月你最佛系，进入电子休眠期。` : ""}
        </p>
        <div class="bar-chart m12">${bars}</div>
        <div class="stat-row two">
          <div class="stat-box"><span>周末加班 / 摸鱼占比</span><strong>${s.weekendPct}%</strong><em>周末也放不下对话框</em></div>
          <div class="stat-box"><span>单日提问巅峰</span><strong>${s.peakDay.count ? `${fmtNum(s.peakDay.count)} 轮` : "—"}</strong><em>${esc(s.peakDay.date || "全年平稳")}</em></div>
        </div>
      `;
    }

    case 9: {
      const styleLabel =
        s.avgUserChars >= 90
          ? "小作文轰炸派（给足上下文）"
          : s.avgUserChars <= 28
          ? "惜字如金派（让 AI 自己猜）"
          : "精准指令派（张弛有度）";
      return `
        <p class="s-kicker">09 // HABITS &amp; STREAK</p>
        <h2 class="s-title">最长连续找了 AI ${fmtNum(s.streak.days)} 天</h2>
        <p class="s-lead">
          提问风格鉴定：<b>${styleLabel}</b>，平均每条发出 <b>${fmtNum(s.avgUserChars)} 字</b>。
        </p>
        <div class="stat-row">
          <div class="stat-box"><span>最长连续打卡</span><strong>${fmtNum(s.streak.days)} 天</strong><em>${s.streak.start ? `${s.streak.start.slice(5)} ~ ${s.streak.end.slice(5)}` : "稳健在线"}</em></div>
          <div class="stat-box"><span>狂甩问号</span><strong>${fmtNum(s.questionMarks)} 个 ?</strong><em>十万个为什么本尊</em></div>
          <div class="stat-box"><span>情绪感叹号</span><strong>${fmtNum(s.exclamationMarks)} 个 !</strong><em>情绪波动肉眼可见</em></div>
        </div>
        ${
          s.longestUserMsg.chars > 0
            ? `<div class="quote-box"><div class="q-meta">全年最长单条提问 · ${fmtNum(s.longestUserMsg.chars)} 字</div><p>${r ? "（已开启隐私打码，关闭打码可查看摘录）" : esc(s.longestUserMsg.snippet)}</p></div>`
            : ""
        }
      `;
    }

    case 10: {
      const kws = s.topKeywords.slice(0, 15);
      const maxK = Math.max(1, kws[0]?.count || 1);
      return `
        <p class="s-kicker">10 // WORD CLOUD</p>
        <h2 class="s-title">刻进你 2026 DNA 的高频词</h2>
        <p class="s-lead">不看朋友圈人设，只看你私下跟 AI 说得最多的 15 个真实词汇：</p>
        <div class="tag-cloud">
          ${
            kws.length
              ? kws
                  .map((k, i) => {
                    const size = 14 + Math.round((k.count / maxK) * 14);
                    const highlight = i < 3 ? "border-color:var(--border-accent);color:var(--accent);" : "";
                    return `<span class="word-chip" style="font-size:${size}px;${highlight}">${esc(k.term)}<em>${k.count}</em></span>`;
                  })
                  .join("")
              : `<span class="word-chip">数据样本较少，多聊几场词云更丰富</span>`
          }
        </div>
      `;
    }

    case 11:
      return `
        <p class="s-kicker">11 // FINAL VERDICT</p>
        <div class="trust-pill" style="margin-bottom:14px">${esc(s.persona.badge)}</div>
        <h2 class="s-title" style="font-size:clamp(30px,5.2vw,48px);color:var(--accent)">${esc(s.persona.title)}</h2>
        <p class="s-lead">${esc(s.persona.subtitle)}</p>
        <div class="roast-list">
          ${s.persona.roasts.map((line) => `<div class="roast-item">▸ ${esc(line)}</div>`).join("")}
        </div>
      `;

    case 12:
      if (s.isSharedView) {
        return `
          <p class="s-kicker">12 // YOUR TURN</p>
          <h2 class="s-title">看完好友的，敢不敢测测你自己的？</h2>
          <p class="s-lead">
            支持 DeepSeek / ChatGPT / Claude 导出包，<b>100% 浏览器纯本地计算，绝不上传聊天记录</b>。
            10 秒测出你的赛博 PUA 指数、凌晨三点破防记录和专属人机称号！
          </p>
          <div style="margin-top:26px; display:flex; gap:12px; flex-wrap:wrap;">
            <button type="button" class="btn btn-gold btn-lg" data-action="go-mine">我也要测我的 2026 人机报告 →</button>
            <button type="button" class="btn btn-ghost btn-lg" data-action="replay">再看一遍</button>
          </div>
        `;
      }
      return `
        <p class="s-kicker">12 // DELIVERABLES</p>
        <h2 class="s-title">带走你的 2026 人机档案与整活素材</h2>
        <p class="s-lead">
          所有长图、竖版视频与脱敏链接均在本地直接生成，发 B站动态、专栏或甩进开黑群零隐私压力。
        </p>
        <div class="outro-grid">
          <button type="button" class="btn btn-gold btn-lg" data-action="open-export">生成 9:16 竖版视频 / 长图</button>
          <button type="button" class="btn btn-ghost btn-lg" data-action="copy-share">复制脱敏分享链接</button>
          <button type="button" class="btn btn-ghost" data-action="free-poster">免费下载带水印诊断图</button>
          <button type="button" class="btn btn-ghost" data-action="replay">从头重新播放</button>
        </div>
        ${
          !state.unlocked && COMMERCE_CONFIG.paywallEnabled
            ? `<div class="quote-box" style="margin-top:20px">
                <div class="q-meta">解锁全部 13 页 + 无水印 4K + 竖版视频</div>
                <p>当前为免费试看模式。<a href="#" data-action="open-redeem" style="color:var(--accent);font-weight:800;text-decoration:underline;">点击输入 5 元兑换码立即全开 →</a></p>
              </div>`
            : ""
        }
      `;

    default:
      return "";
  }
}

function renderSlide() {
  const s = state.stats;
  if (!s) return;

  const idx = state.currentSlide;
  $("slideCounter").textContent = `${String(idx + 1).padStart(2, "0")} / ${String(state.totalSlides).padStart(2, "0")}`;
  $("prevSlideBtn").disabled = idx <= 0;
  $("nextSlideBtn").disabled = idx >= state.totalSlides - 1;
  $("nextSlideBtn").textContent = idx === state.totalSlides - 1 ? "已到末页" : "下一页 ↓";

  // 更新顶部 Stories 进度条
  const bars = $("storyBars").children;
  for (let i = 0; i < bars.length; i++) {
    bars[i].classList.toggle("done", i < idx);
    bars[i].classList.toggle("active", i === idx);
  }

  const inner = buildSlideHtml(idx, s);

  if (isSlideLocked(idx)) {
    $("slideStage").innerHTML = `
      <div class="slide-card locked-wrap">
        <div class="locked-blur">${inner}</div>
        <div class="lock-overlay">
          <div class="lock-box">
            <span class="kicker">5 元解锁深度档案</span>
            <h3>后面还有 6 页扎心真相 + 9:16 竖版视频</h3>
            <p>解锁年度反复执念 TOP 3、精神状态成分表、12 个月肝度曲线、高频 DNA 词云、AI 毒舌判词，以及无水印 4K 长图与带 BGM 竖版视频。</p>
            <div class="lock-actions">
              <button type="button" class="btn btn-gold btn-full" data-action="open-redeem">去拿 5 元兑换码 / 输入兑换码</button>
              <button type="button" class="btn btn-ghost btn-full" data-action="free-poster">先免费下载带水印诊断图</button>
            </div>
          </div>
        </div>
      </div>
    `;
  } else {
    $("slideStage").innerHTML = `<div class="slide-card">${inner}</div>`;
  }
}

function goSlide(nextIdx) {
  const clamped = Math.max(0, Math.min(state.totalSlides - 1, nextIdx));
  if (clamped === state.currentSlide && $("slideStage").innerHTML) return;
  state.currentSlide = clamped;
  renderSlide();
}

function stopAutoPlay() {
  state.autoPlay = false;
  if (state.autoTimer) {
    clearInterval(state.autoTimer);
    state.autoTimer = null;
  }
  $("autoPlayBtn").textContent = "自动:关";
  $("autoPlayBtn").classList.remove("on");
}

function startAutoPlay() {
  stopAutoPlay();
  state.autoPlay = true;
  $("autoPlayBtn").textContent = "自动:开";
  $("autoPlayBtn").classList.add("on");
  state.autoTimer = setInterval(() => {
    if (state.currentSlide >= state.totalSlides - 1 || isSlideLocked(state.currentSlide + 1)) {
      stopAutoPlay();
      return;
    }
    goSlide(state.currentSlide + 1);
  }, 4500);
}

function launchReport(stats) {
  state.stats = stats;
  state.currentSlide = 0;

  $("landingView").hidden = true;
  $("reportView").hidden = false;
  document.body.classList.add("report-open");
  $("sharedBanner").hidden = !stats.isSharedView;
  $("topExportBtn").textContent = stats.isSharedView ? "我也要测一份" : state.unlocked ? "导出素材" : "5元解锁 / 导出";

  // 渲染 13 根进度条
  $("storyBars").innerHTML = Array.from({ length: state.totalSlides }, (_, i) => `<div class="story-bar" data-jump="${i}"><i></i></div>`).join("");

  renderSlide();
}

function exitReport() {
  stopAutoPlay();
  state.bgm.stop();
  $("bgmToggleBtn").textContent = "音乐:关";
  $("bgmToggleBtn").classList.remove("on");
  $("reportView").hidden = true;
  $("landingView").hidden = false;
  document.body.classList.remove("report-open");

  // 如果是从分享链接进入的，清掉 hash 回到纯净首页
  if (location.hash.startsWith("#share=")) {
    history.replaceState(null, "", location.pathname + location.search);
  }
}

// ==================== 导出与分享处理 ====================

function showExportMsg(text, isErr = false) {
  const el = $("exportMsg");
  el.hidden = false;
  el.textContent = text;
  el.className = "modal-msg" + (isErr ? " err" : "");
}

async function copyShareLink() {
  if (!state.stats) return;
  const payload = encodeSharePayload(state.stats);
  const url = `${location.origin}${location.pathname}#share=${payload}`;
  try {
    await navigator.clipboard.writeText(url);
    showExportMsg("已复制脱敏分享链接！不含任何聊天原文，放心发给好友或贴在 B站评论区。");
  } catch {
    prompt("复制下方脱敏分享链接：", url);
  }
}

async function handleVideoExport() {
  if (state.recordingVideo) return;
  if (!state.unlocked && COMMERCE_CONFIG.paywallEnabled) {
    closeModal("exportModal");
    openModal("redeemModal");
    return;
  }

  state.recordingVideo = true;
  stopAutoPlay();
  state.bgm.stop();
  $("bgmToggleBtn").textContent = "音乐:关";
  $("bgmToggleBtn").classList.remove("on");

  const wrap = $("videoProgressWrap");
  const fill = $("videoProgressFill");
  const text = $("videoProgressText");
  wrap.hidden = false;
  showExportMsg("");

  try {
    const res = await generateVerticalVideo(state.stats, state.theme, {
      redact: state.redact,
      onProgress: (pct) => {
        fill.style.width = `${pct}%`;
        text.textContent = `正在本地渲染 9:16 竖版整活视频并合成 BGM… ${pct}%（请保持当前标签页在前台）`;
      },
    });
    showExportMsg(`生成完成！已下载 .${res.ext} 竖版视频（${res.sizeMB} MB），可直接上传 B站 / 抖音 / 朋友圈！`);
  } catch (err) {
    showExportMsg(err?.message || "视频生成失败，请使用新版 Chrome / Edge 重试。", true);
  } finally {
    state.recordingVideo = false;
  }
}

// ==================== 事件绑定与初始化 ====================

function init() {
  // 配置购买外链
  $("buyWebLink").href = COMMERCE_CONFIG.buyUrlWeb;
  $("buyBiliLink").href = COMMERCE_CONFIG.buyUrlBili;

  // 默认展示 DeepSeek 教程
  $("guideContent").innerHTML = GUIDE_HTML.deepseek;
  document.querySelectorAll("[data-guide]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-guide]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      $("guideContent").innerHTML = GUIDE_HTML[btn.getAttribute("data-guide")];
    });
  });

  // 年份切换
  document.querySelectorAll("[data-year]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-year]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const v = btn.getAttribute("data-year");
      state.selectedYear = v === "all" ? "all" : Number(v);
    });
  });

  // 拖拽与点击上传
  const dropZone = $("dropZone");
  const fileInput = $("fileInput");

  $("pickFileBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.click();
  });
  dropZone.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    fileInput.click();
  });
  fileInput.addEventListener("change", (e) => handleFiles(e.target.files));

  ["dragenter", "dragover"].forEach((ev) => {
    dropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropZone.classList.add("dragover");
    });
  });
  ["dragleave", "drop"].forEach((ev) => {
    dropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropZone.classList.remove("dragover");
    });
  });
  dropZone.addEventListener("drop", (e) => handleFiles(e.dataTransfer?.files));

  // 粘贴文本解析弹窗
  $("openPasteBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    $("pasteMsg").hidden = true;
    openModal("pasteModal");
  });
  $("pasteSubmitBtn").addEventListener("click", () => {
    const raw = $("pasteTextarea").value.trim();
    const msg = $("pasteMsg");
    if (!raw) {
      msg.hidden = false;
      msg.className = "modal-msg err";
      msg.textContent = "请先粘贴聊天记录或 JSON 文本";
      return;
    }
    try {
      const doc = parseTextDocument(raw, "粘贴的对话记录");
      const parsed = parseMixedDocuments([doc]);
      state.rawParsed = parsed;
      const stats = analyzeConversations(parsed, { year: state.selectedYear });
      closeModal("pasteModal");
      launchReport(stats);
    } catch (err) {
      msg.hidden = false;
      msg.className = "modal-msg err";
      msg.textContent = err?.message || "无法识别粘贴的格式，请包含如「用户：/ DeepSeek：」或标准 JSON";
    }
  });

  // 示例与解锁按钮
  $("navDemoBtn").addEventListener("click", launchDemo);
  $("heroDemoBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    launchDemo();
  });
  $("pricingDemoBtn").addEventListener("click", launchDemo);
  $("navRedeemBtn").addEventListener("click", () => openModal("redeemModal"));
  $("pricingUnlockBtn").addEventListener("click", () => openModal("redeemModal"));

  // 报告顶栏控制
  $("backHomeBtn").addEventListener("click", exitReport);
  document.querySelectorAll("[data-set-theme]").forEach((btn) => {
    btn.addEventListener("click", () => setTheme(btn.getAttribute("data-set-theme")));
  });

  $("redactToggleBtn").addEventListener("click", () => {
    state.redact = !state.redact;
    $("redactToggleBtn").textContent = state.redact ? "打码:开" : "打码:关";
    $("redactToggleBtn").classList.toggle("on", state.redact);
    renderSlide();
  });

  $("bgmToggleBtn").addEventListener("click", () => {
    const on = state.bgm.toggle();
    $("bgmToggleBtn").textContent = on ? "音乐:开" : "音乐:关";
    $("bgmToggleBtn").classList.toggle("on", on);
  });

  $("autoPlayBtn").addEventListener("click", () => {
    if (state.autoPlay) stopAutoPlay();
    else startAutoPlay();
  });

  $("topExportBtn").addEventListener("click", () => {
    if (state.stats?.isSharedView) {
      exitReport();
      return;
    }
    openModal("exportModal");
  });

  // Stories 进度条点击跳转
  $("storyBars").addEventListener("click", (e) => {
    const bar = e.target.closest("[data-jump]");
    if (!bar) return;
    stopAutoPlay();
    goSlide(Number(bar.getAttribute("data-jump")));
  });

  // 翻页按钮 & 幻灯片内部动作委托
  $("prevSlideBtn").addEventListener("click", () => {
    stopAutoPlay();
    goSlide(state.currentSlide - 1);
  });
  $("nextSlideBtn").addEventListener("click", () => {
    stopAutoPlay();
    goSlide(state.currentSlide + 1);
  });

  $("slideStage").addEventListener("click", (e) => {
    const act = e.target.closest("[data-action]")?.getAttribute("data-action");
    if (!act) return;
    e.preventDefault();
    if (act === "start-show") {
      state.bgm.start();
      $("bgmToggleBtn").textContent = "音乐:开";
      $("bgmToggleBtn").classList.add("on");
      goSlide(1);
      startAutoPlay();
    } else if (act === "next") {
      goSlide(1);
    } else if (act === "open-redeem") {
      openModal("redeemModal");
    } else if (act === "open-export") {
      openModal("exportModal");
    } else if (act === "free-poster") {
      downloadSummaryPoster(state.stats, state.theme, { watermark: !state.unlocked, redact: state.redact });
    } else if (act === "copy-share") {
      openModal("exportModal");
      copyShareLink();
    } else if (act === "replay") {
      goSlide(0);
    } else if (act === "go-mine") {
      exitReport();
    }
  });

  // 键盘与滚轮翻页
  window.addEventListener("keydown", (e) => {
    if ($("reportView").hidden) return;
    if (!$("redeemModal").hidden || !$("exportModal").hidden) return;
    if (e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === " ") {
      e.preventDefault();
      stopAutoPlay();
      goSlide(state.currentSlide + 1);
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      stopAutoPlay();
      goSlide(state.currentSlide - 1);
    } else if (e.key === "Escape") {
      exitReport();
    }
  });

  let wheelLock = 0;
  $("slideStage").addEventListener(
    "wheel",
    (e) => {
      if (Math.abs(e.deltaY) < 28) return;
      const now = Date.now();
      if (now - wheelLock < 420) return;
      wheelLock = now;
      stopAutoPlay();
      if (e.deltaY > 0) goSlide(state.currentSlide + 1);
      else goSlide(state.currentSlide - 1);
    },
    { passive: true }
  );

  // 触摸上下/左右滑动翻页
  let touchStartY = 0;
  let touchStartX = 0;
  $("slideStage").addEventListener("touchstart", (e) => {
    touchStartY = e.touches[0].clientY;
    touchStartX = e.touches[0].clientX;
  });
  $("slideStage").addEventListener("touchend", (e) => {
    const dy = touchStartY - e.changedTouches[0].clientY;
    const dx = touchStartX - e.changedTouches[0].clientX;
    if (Math.abs(dy) > 48 || Math.abs(dx) > 48) {
      stopAutoPlay();
      const forward = Math.abs(dy) >= Math.abs(dx) ? dy > 0 : dx > 0;
      goSlide(state.currentSlide + (forward ? 1 : -1));
    }
  });

  // 弹窗关闭
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close-modal")));
  });

  // 兑换码表单提交
  if (state.unlocked) {
    $("redeemInput").value = getSavedCode();
    $("navRedeemBtn").textContent = "已解锁完整版";
  }

  $("redeemForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("redeemMsg");
    const res = await verifyAndUnlock($("redeemInput").value);
    msg.hidden = false;
    msg.textContent = res.message;
    msg.className = "modal-msg" + (res.ok ? "" : " err");
    if (res.ok) {
      state.unlocked = true;
      $("navRedeemBtn").textContent = "已解锁完整版";
      if (!$("reportView").hidden) {
        $("topExportBtn").textContent = "导出素材";
        renderSlide();
      }
      setTimeout(() => closeModal("redeemModal"), 900);
    }
  });

  // 导出中心按钮
  $("expVideoBtn").addEventListener("click", handleVideoExport);
  $("expPosterCleanBtn").addEventListener("click", () => {
    if (!state.unlocked && COMMERCE_CONFIG.paywallEnabled) {
      closeModal("exportModal");
      openModal("redeemModal");
      return;
    }
    downloadSummaryPoster(state.stats, state.theme, { watermark: false, redact: state.redact });
    showExportMsg("已下载无水印 4K 总结长图（1080×1920 PNG）！");
  });
  $("expPosterFreeBtn").addEventListener("click", () => {
    downloadSummaryPoster(state.stats, state.theme, { watermark: true, redact: state.redact });
    showExportMsg("已下载免费试看版诊断长图！");
  });
  $("expShareLinkBtn").addEventListener("click", copyShareLink);
  $("expCsvBtn").addEventListener("click", () => {
    if (!state.unlocked && COMMERCE_CONFIG.paywallEnabled) {
      closeModal("exportModal");
      openModal("redeemModal");
      return;
    }
    downloadRawStatsCsv(state.stats);
    showExportMsg("已导出完整汇总表格 (.csv)！");
  });
  $("expJsonBtn").addEventListener("click", () => {
    if (!state.unlocked && COMMERCE_CONFIG.paywallEnabled) {
      closeModal("exportModal");
      openModal("redeemModal");
      return;
    }
    downloadRawStatsJson(state.stats);
    showExportMsg("已导出完整原始统计 (.json)！");
  });

  // 如果打开的是脱敏分享链接 (#share=...)，直接渲染分享版报告
  if (location.hash.startsWith("#share=")) {
    try {
      const encoded = location.hash.slice("#share=".length);
      const sharedStats = decodeSharePayload(encoded);
      launchReport(sharedStats);
    } catch {
      // 损坏链接则正常展示首页
    }
  }
}

init();
