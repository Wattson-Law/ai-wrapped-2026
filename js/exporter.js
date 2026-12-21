/**
 * 交付与裂变导出引擎：
 * 1. 零后端脱敏分享链接编码/解码（URL Hash 承载精简统计，无需服务器即可分享给好友，底部自带“我也要测”）
 * 2. 高清 1080x1920 竖版 PNG 总结海报（B站动态 / 专栏 / 朋友圈直接发）
 * 3. 9:16 竖版整活短视频录制（Canvas 动效 + Web Audio 合成 BGM + MediaRecorder 一键下载）
 * 4. 完整原始统计 JSON / CSV 导出
 */

import { createRecordingAudioTrack } from "./bgm.js";

const THEME_PALETTES = {
  cyber: {
    bg1: "#090b12",
    bg2: "#13192a",
    card: "rgba(255,255,255,0.06)",
    border: "rgba(245,197,66,0.34)",
    accent: "#f5c542",
    cyan: "#38e8c6",
    danger: "#ff4d6d",
    text: "#f4f6fb",
    muted: "#9aa5bc",
  },
  dossier: {
    bg1: "#12090b",
    bg2: "#240f14",
    card: "rgba(255,255,255,0.06)",
    border: "rgba(255,77,109,0.42)",
    accent: "#ff4d6d",
    cyan: "#f5c542",
    danger: "#ff758f",
    text: "#fff4f6",
    muted: "#c7a3ab",
  },
  editorial: {
    bg1: "#f6f1e7",
    bg2: "#ebe1cf",
    card: "rgba(24,20,16,0.06)",
    border: "rgba(24,20,16,0.18)",
    accent: "#c84b31",
    cyan: "#2d6a4f",
    danger: "#b5173d",
    text: "#181410",
    muted: "#5f5549",
  },
};

function fmtNum(n) {
  return Number(n || 0).toLocaleString("zh-CN");
}

function fmtWan(n) {
  if (n >= 10000) return `${(n / 10000).toFixed(1)} 万`;
  return fmtNum(n);
}

// ======================================================
// 1. 零后端脱敏分享链接（URL Hash Base64URL）
// ======================================================

export function encodeSharePayload(stats) {
  const slim = {
    v: 1,
    pl: stats.platformLabel,
    yl: stats.yearLabel,
    ts: stats.totalSessions,
    tu: stats.totalUserMsgs,
    tc: stats.totalChars,
    bk: stats.booksEquiv,
    th: stats.thinkChars,
    rg: stats.regenerateCount,
    po: stats.politeCount,
    ha: stats.harshCount,
    pi: stats.puaIndex,
    ad: stats.activeDays,
    st: stats.streak?.days || 0,
    ln: stats.lateNightCount,
    lp: stats.lateNightPct,
    lt: stats.latestNight
      ? { d: stats.latestNight.date, t: stats.latestNight.time, m: stats.latestNight.maskedTitle }
      : null,
    lo: stats.lateNightObsession
      ? [stats.lateNightObsession.term, stats.lateNightObsession.count, stats.lateNightObsession.totalCount]
      : null,
    ls: stats.longestSession
      ? { m: stats.longestSession.maskedTitle, u: stats.longestSession.turns }
      : null,
    pm: stats.peakMonth,
    mo: stats.monthly,
    hr: stats.hourly,
    tp: stats.topics.slice(0, 6).map((x) => [x.name, x.pct, x.icon]),
    ob: stats.topObsessions.slice(0, 3).map((x) => [x.term, x.count, x.activeDays]),
    kw: stats.topKeywords.slice(0, 10).map((x) => [x.term, x.count]),
    ps: stats.persona,
  };
  const json = JSON.stringify(slim);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeSharePayload(encoded) {
  const b64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64 + "===".slice((b64.length + 3) % 4);
  const bin = atob(pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const slim = JSON.parse(new TextDecoder().decode(bytes));

  return {
    isSharedView: true,
    platform: "shared",
    platformLabel: slim.pl || "AI 助手",
    yearLabel: slim.yl || "2026 年",
    effectiveYear: 2026,
    availableYears: [2026],
    fallbackNotice: "",
    dateRange: { start: "", end: "" },
    totalSessions: slim.ts || 0,
    totalUserMsgs: slim.tu || 0,
    totalAiMsgs: slim.tu || 0,
    totalMsgs: (slim.tu || 0) * 2,
    userChars: Math.round((slim.tc || 0) * 0.25),
    aiChars: Math.round((slim.tc || 0) * 0.75),
    totalChars: slim.tc || 0,
    booksEquiv: slim.bk || 0,
    thinkChars: slim.th || 0,
    thinkCount: slim.th ? 1 : 0,
    searchCount: 0,
    fileCount: 0,
    regenerateCount: slim.rg || 0,
    politeCount: slim.po || 0,
    harshCount: slim.ha || 0,
    puaIndex: slim.pi || 0,
    topPoliteWords: [],
    topHarshWords: [],
    hourly: Array.isArray(slim.hr) ? slim.hr : new Array(24).fill(0),
    peakHour: 0,
    monthly: Array.isArray(slim.mo) ? slim.mo : new Array(12).fill(0),
    peakMonth: slim.pm || 12,
    peakMonthCount: 0,
    quietMonth: 0,
    activeDays: slim.ad || 0,
    avgMsgsPerActiveDay: slim.ad ? Number(((slim.tu || 0) / slim.ad).toFixed(1)) : 0,
    peakDay: { date: "", count: 0 },
    streak: { days: slim.st || 0, start: "", end: "" },
    weekdayMsgs: 0,
    weekendMsgs: 0,
    weekendPct: 30,
    lateNightCount: slim.ln || 0,
    lateNightPct: slim.lp || 0,
    latestNight: slim.lt
      ? { date: slim.lt.d, time: slim.lt.t, title: slim.lt.m, maskedTitle: slim.lt.m, snippet: "（分享版已隐藏原文）" }
      : null,
    lateNightObsession: slim.lo
      ? { term: slim.lo[0], count: slim.lo[1], activeDays: 1, totalCount: slim.lo[2] || slim.lo[1] }
      : null,
    longestSession: slim.ls
      ? { title: slim.ls.m, maskedTitle: slim.ls.m, turns: slim.ls.u, totalMsgs: slim.ls.u * 2, date: "", regenerateCount: 0 }
      : null,
    avgUserChars: 42,
    longestUserMsg: { chars: 0, snippet: "", date: "", sessionTitle: "" },
    questionMarks: 0,
    exclamationMarks: 0,
    topics: (slim.tp || []).map(([name, pct, icon]) => ({ key: name, name, pct, icon, score: pct })),
    topTopic: slim.tp?.[0] ? { name: slim.tp[0][0], pct: slim.tp[0][1] } : null,
    topObsessions: (slim.ob || []).map(([term, count, activeDays]) => ({ term, count, activeDays })),
    topObsession: slim.ob?.[0]
      ? { term: slim.ob[0][0], count: slim.ob[0][1], activeDays: slim.ob[0][2] }
      : null,
    topKeywords: (slim.kw || []).map(([term, count]) => ({ term, count, activeDays: 1 })),
    persona: slim.ps || { badge: "AI WRAPPED", title: "2026 人机合伙人", subtitle: "", roasts: [] },
  };
}

// ======================================================
// 2. Canvas 绘图工具 & 1080x1920 高清总结海报导出
// ======================================================

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const chars = Array.from(String(text || ""));
  let line = "";
  let lineCount = 0;
  let curY = y;

  for (let i = 0; i < chars.length; i++) {
    const test = line + chars[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      lineCount++;
      if (lineCount >= maxLines) {
        ctx.fillText(line.slice(0, -1) + "…", x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      line = chars[i];
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

export function renderSummaryPosterCanvas(stats, themeKey = "cyber", opts = {}) {
  const { watermark = false, redact = true } = opts;
  const p = THEME_PALETTES[themeKey] || THEME_PALETTES.cyber;

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // 背景渐变
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, p.bg1);
  grad.addColorStop(1, p.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 顶部氛围光晕
  const glow = ctx.createRadialGradient(W * 0.8, 220, 40, W * 0.8, 220, 520);
  glow.addColorStop(0, p.accent + "30");
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, 900);

  // 极细网格线
  ctx.strokeStyle = p.border;
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 1;
  for (let gx = 60; gx < W; gx += 120) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 顶栏标签
  ctx.fillStyle = p.accent;
  ctx.font = "700 30px 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.fillText(`2026 人机年度体检档案 · ${stats.platformLabel.toUpperCase()}`, 72, 118);

  // 称号徽章
  roundRect(ctx, 72, 152, 260, 52, 26);
  ctx.fillStyle = p.accent + "22";
  ctx.fill();
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = p.accent;
  ctx.font = "700 24px monospace";
  ctx.fillText(stats.persona.badge, 102, 187);

  // 主称号
  ctx.fillStyle = p.text;
  ctx.font = "900 72px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  let y = drawWrappedText(ctx, stats.persona.title, 72, 290, W - 144, 88, 2);

  ctx.fillStyle = p.muted;
  ctx.font = "400 32px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  y = drawWrappedText(ctx, stats.persona.subtitle, 72, y + 12, W - 144, 48, 2);

  // 核心 4 宫格数据卡片
  const cards = [
    {
      label: "人机对话总字数",
      value: fmtWan(stats.totalChars),
      sub: `≈ ${stats.booksEquiv} 本《三体》 · ${fmtNum(stats.totalUserMsgs)} 轮提问`,
      color: p.accent,
    },
    {
      label: stats.thinkChars > 0 ? "AI 深度思考链" : "重生成打回次数",
      value: stats.thinkChars > 0 ? fmtWan(stats.thinkChars) : `${fmtNum(stats.regenerateCount)} 次`,
      sub: stats.thinkChars > 0 ? `R1 内心戏烧干算力 · 重生成 ${stats.regenerateCount} 次` : `活跃 ${stats.activeDays} 天 · 最长连聊 ${stats.streak.days} 天`,
      color: p.cyan,
    },
    {
      label: "赛博 PUA 指数",
      value: `${stats.puaIndex}%`,
      sub: `礼貌 ${stats.politeCount} 次 vs 暴躁返工 ${stats.harshCount} 次`,
      color: p.danger,
    },
    {
      label: "凌晨 0–5 点破防",
      value: `${fmtNum(stats.lateNightCount)} 次`,
      sub: stats.latestNight
        ? `最晚 ${stats.latestNight.date.slice(5)} ${stats.latestNight.time}`
        : `占比 ${stats.lateNightPct}% · 睡眠作息良好`,
      color: p.accent,
    },
  ];

  const cardW = (W - 144 - 28) / 2;
  const cardH = 240;
  const gridTop = y + 36;

  cards.forEach((c, i) => {
    const cx = 72 + (i % 2) * (cardW + 28);
    const cy = gridTop + Math.floor(i / 2) * (cardH + 28);
    roundRect(ctx, cx, cy, cardW, cardH, 28);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = p.muted;
    ctx.font = "600 26px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillText(c.label, cx + 32, cy + 58);

    ctx.fillStyle = c.color;
    ctx.font = "900 62px 'Segoe UI', 'PingFang SC', monospace";
    ctx.fillText(c.value, cx + 32, cy + 146);

    ctx.fillStyle = p.muted;
    ctx.font = "400 22px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    drawWrappedText(ctx, c.sub, cx + 32, cy + 195, cardW - 64, 30, 1);
  });

  // 年度反复执念区
  const obsTop = gridTop + cardH * 2 + 76;
  roundRect(ctx, 72, obsTop, W - 144, 270, 28);
  ctx.fillStyle = p.card;
  ctx.fill();
  ctx.strokeStyle = p.border;
  ctx.stroke();

  ctx.fillStyle = p.cyan;
  ctx.font = "700 28px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.fillText("2026 年度反复追问执念 TOP 3", 108, obsTop + 58);

  const obs = stats.topObsessions.length
    ? stats.topObsessions
    : [{ term: stats.topTopic?.name || "日常提问", count: stats.totalUserMsgs, activeDays: stats.activeDays }];

  obs.slice(0, 3).forEach((o, idx) => {
    const oy = obsTop + 122 + idx * 58;
    ctx.fillStyle = p.accent;
    ctx.font = "900 32px monospace";
    ctx.fillText(`0${idx + 1}`, 108, oy);

    ctx.fillStyle = p.text;
    ctx.font = "700 34px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillText(o.term, 174, oy);

    ctx.fillStyle = p.muted;
    ctx.font = "500 26px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`反复提及 ${o.count} 次 · 跨越 ${o.activeDays} 天`, W - 108, oy);
    ctx.textAlign = "left";
  });

  // 毒舌年终判词
  const roastTop = obsTop + 306;
  roundRect(ctx, 72, roastTop, W - 144, 360, 28);
  ctx.fillStyle = p.card;
  ctx.fill();
  ctx.strokeStyle = p.border;
  ctx.stroke();

  ctx.fillStyle = p.danger;
  ctx.font = "700 28px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.fillText("AI 年终反击判词", 108, roastTop + 58);

  let ry = roastTop + 114;
  ctx.fillStyle = p.text;
  ctx.font = "500 28px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  for (const line of stats.persona.roasts.slice(0, 3)) {
    const cleanLine = redact ? line : line;
    ry = drawWrappedText(ctx, `▸ ${cleanLine}`, 108, ry, W - 216, 40, 2) + 12;
  }

  // 底部 CTA 引导条
  ctx.fillStyle = p.muted;
  ctx.font = "600 26px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.fillText("100% 浏览器本地离线计算 · 聊天记录绝不上传", 72, H - 110);
  ctx.fillStyle = p.accent;
  ctx.font = "700 30px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.fillText("2026 人机年度体检报告 · 测测你的赛博 PUA 指数", 72, H - 62);

  // 免费试看版水印
  if (watermark) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = p.text;
    ctx.globalAlpha = 0.08;
    ctx.font = "900 84px 'PingFang SC', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("免费试看版 · 5元解锁无水印4K", 0, -260);
    ctx.fillText("AI WRAPPED 2026 PREVIEW", 0, 20);
    ctx.fillText("免费试看版 · 5元解锁无水印4K", 0, 300);
    ctx.restore();
  }

  return canvas;
}

export function downloadSummaryPoster(stats, themeKey, opts = {}) {
  const canvas = renderSummaryPosterCanvas(stats, themeKey, opts);
  const url = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = `2026人机年度体检-${stats.platformLabel}.png`;
  a.click();
}

// ======================================================
// 3. 9:16 竖版 B站整活短视频实时录制（Canvas + Web Audio + MediaRecorder）
// ======================================================

function easeOutCubic(t) {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

export async function generateVerticalVideo(stats, themeKey = "cyber", opts = {}) {
  const { redact = true, onProgress = () => {} } = opts;
  if (typeof MediaRecorder === "undefined") {
    throw new Error("当前浏览器不支持 MediaRecorder 视频录制，请使用新版 Chrome / Edge 浏览器。");
  }

  const p = THEME_PALETTES[themeKey] || THEME_PALETTES.cyber;
  const W = 720;
  const H = 1280;
  const FPS = 30;

  const scenes = [
    {
      duration: 2.6,
      kicker: "2026 人机年度体检档案",
      big: stats.platformLabel,
      unit: "纯本地深度审讯报告",
      sub: `统计区间：${stats.yearLabel} · 共 ${fmtNum(stats.totalSessions)} 场对话`,
      accent: p.accent,
    },
    {
      duration: 3.0,
      kicker: "今年你们一共聊了",
      numTarget: stats.totalChars,
      formatNum: (v) => fmtWan(Math.round(v)),
      unit: "字",
      sub: `相当于一起写完了 ${stats.booksEquiv} 本《三体》`,
      accent: p.cyan,
    },
    {
      duration: 3.0,
      kicker: stats.thinkChars > 0 ? "AI 为伺候你烧干的脑细胞" : "你今年把 AI 打回重做了",
      numTarget: stats.thinkChars > 0 ? stats.thinkChars : stats.regenerateCount,
      formatNum: (v) => (stats.thinkChars > 0 ? fmtWan(Math.round(v)) : `${Math.round(v)} 次`),
      unit: stats.thinkChars > 0 ? "字思考链" : "重生成分支",
      sub:
        stats.thinkChars > 0
          ? `外加不满意点击重生成 ${stats.regenerateCount} 次`
          : `活跃 ${stats.activeDays} 天，最长连聊 ${stats.streak.days} 天`,
      accent: p.accent,
    },
    {
      duration: 3.4,
      kicker: stats.lateNightObsession
        ? `凌晨 0–5 点，你光「${stats.lateNightObsession.term}」这一件事就问了`
        : "凌晨 0–5 点深夜破防时刻",
      numTarget: stats.lateNightObsession ? stats.lateNightObsession.count : stats.lateNightCount,
      formatNum: (v) => `${Math.round(v)} 次`,
      unit: stats.lateNightObsession ? `全年深夜共摇醒 AI ${stats.lateNightCount} 次` : "摇醒 AI",
      sub: stats.latestNight
        ? `最晚记录：${stats.latestNight.date.slice(5)} 凌晨 ${stats.latestNight.time} · ${redact ? stats.latestNight.maskedTitle : stats.latestNight.title}`
        : `深夜占比 ${stats.lateNightPct}%，作息居然还挺健康`,
      accent: p.danger,
    },
    {
      duration: 3.2,
      kicker: "赛博 PUA 指数鉴定",
      numTarget: stats.puaIndex,
      formatNum: (v) => `${Math.round(v)}%`,
      unit: stats.harshCount > stats.politeCount ? "甲方压迫感拉满" : "难得的赛博好人",
      sub: `礼貌用语 ${stats.politeCount} 次  VS  不对/重写/别废话 ${stats.harshCount} 次`,
      accent: p.danger,
    },
    {
      duration: 3.4,
      kicker: "2026 年度专属人机称号",
      big: stats.persona.title,
      unit: stats.persona.badge,
      sub: stats.persona.roasts[0] || stats.persona.subtitle,
      accent: p.accent,
      isOutro: true,
    },
  ];

  const totalDuration = scenes.reduce((acc, s) => acc + s.duration, 0);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const videoStream = canvas.captureStream(FPS);
  const audioBundle = createRecordingAudioTrack(totalDuration + 0.5);
  const tracks = [...videoStream.getVideoTracks()];
  if (audioBundle?.stream) {
    tracks.push(...audioBundle.stream.getAudioTracks());
  }
  const mixedStream = new MediaStream(tracks);

  // 优先输出 MP4（Chrome 126+ 原生支持，B站/手机直接发），不支持则回退 WebM
  const mimeCandidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
  const ext = mimeType.includes("mp4") ? "mp4" : "webm";

  const recorder = new MediaRecorder(mixedStream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: 4_500_000,
  });

  const chunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise((resolve, reject) => {
    recorder.onstop = () => {
      audioBundle?.close();
      const blob = new Blob(chunks, { type: mimeType || "video/webm" });
      resolve({ blob, ext, mimeType });
    };
    recorder.onerror = (e) => {
      audioBundle?.close();
      reject(e.error || new Error("视频录制失败"));
    };
  });

  recorder.start(250);

  const startTime = performance.now();

  function drawFrame(elapsedSec) {
    // 找当前场景
    let acc = 0;
    let sceneIdx = scenes.length - 1;
    let localT = 0;
    for (let i = 0; i < scenes.length; i++) {
      if (elapsedSec < acc + scenes[i].duration) {
        sceneIdx = i;
        localT = elapsedSec - acc;
        break;
      }
      acc += scenes[i].duration;
    }

    const sc = scenes[sceneIdx];
    const progress = Math.min(1, localT / sc.duration);
    const enter = easeOutCubic(Math.min(1, localT / 0.55));
    const exitFade = localT > sc.duration - 0.3 ? Math.max(0, (sc.duration - localT) / 0.3) : 1;

    // 背景
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, p.bg1);
    grad.addColorStop(1, p.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 动态呼吸光斑
    const pulseX = W * (0.5 + Math.sin(elapsedSec * 0.9 + sceneIdx) * 0.25);
    const pulseY = H * (0.38 + Math.cos(elapsedSec * 0.7) * 0.08);
    const rad = ctx.createRadialGradient(pulseX, pulseY, 20, pulseX, pulseY, 390);
    rad.addColorStop(0, sc.accent + "36");
    rad.addColorStop(1, "transparent");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);

    // 顶部进度条（Stories 风格）
    const barGap = 8;
    const barW = (W - 72 - barGap * (scenes.length - 1)) / scenes.length;
    for (let i = 0; i < scenes.length; i++) {
      const bx = 36 + i * (barW + barGap);
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      roundRect(ctx, bx, 46, barW, 5, 3);
      ctx.fill();
      const fillRatio = i < sceneIdx ? 1 : i === sceneIdx ? progress : 0;
      if (fillRatio > 0) {
        ctx.fillStyle = sc.accent;
        roundRect(ctx, bx, 46, barW * fillRatio, 5, 3);
        ctx.fill();
      }
    }

    ctx.save();
    ctx.globalAlpha = enter * exitFade;
    const slideOffset = (1 - enter) * 42;

    // 小标题
    ctx.fillStyle = sc.accent;
    ctx.font = "700 28px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(sc.kicker, W / 2, 370 + slideOffset);

    // 主视觉大字（数字滚动动效）
    const displayVal =
      typeof sc.numTarget === "number"
        ? sc.formatNum(sc.numTarget * easeOutCubic(Math.min(1, localT / 1.1)))
        : sc.big;

    ctx.fillStyle = p.text;
    const fontSize = displayVal.length > 8 ? 58 : displayVal.length > 5 ? 78 : 108;
    ctx.font = `900 ${fontSize}px 'PingFang SC', 'Microsoft YaHei', sans-serif`;
    ctx.fillText(displayVal, W / 2, 515 + slideOffset);

    // 单位 / 标签胶囊
    ctx.fillStyle = sc.accent;
    ctx.font = "700 32px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillText(sc.unit, W / 2, 595 + slideOffset);

    // 底部文案卡片
    roundRect(ctx, 56, 690 + slideOffset * 1.2, W - 112, 230, 26);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = sc.accent + "66";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = p.text;
    ctx.font = "500 28px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    drawWrappedText(ctx, sc.sub, 92, 765 + slideOffset * 1.2, W - 184, 44, 3);

    // 尾页 CTA
    if (sc.isOutro) {
      roundRect(ctx, 130, 980, W - 260, 74, 37);
      ctx.fillStyle = p.accent;
      ctx.fill();
      ctx.textAlign = "center";
      ctx.fillStyle = "#0a0c10";
      ctx.font = "900 28px 'PingFang SC', 'Microsoft YaHei', sans-serif";
      ctx.fillText("搜「2026人机年度体检」测你的", W / 2, 1028);
    }

    ctx.restore();

    // 底部固定角标
    ctx.textAlign = "center";
    ctx.fillStyle = p.muted;
    ctx.font = "500 21px 'PingFang SC', monospace";
    ctx.fillText("AI WRAPPED 2026 · 100% 本地离线生成", W / 2, H - 56);
    ctx.textAlign = "left";
  }

  await new Promise((resolve) => {
    function loop() {
      const elapsed = (performance.now() - startTime) / 1000;
      onProgress(Math.min(99, Math.round((elapsed / totalDuration) * 100)));
      drawFrame(Math.min(elapsed, totalDuration));
      if (elapsed >= totalDuration) {
        recorder.stop();
        resolve();
      } else {
        requestAnimationFrame(loop);
      }
    }
    requestAnimationFrame(loop);
  });

  const { blob, ext: finalExt } = await donePromise;
  onProgress(100);

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `2026人机年度体检竖版视频-${stats.platformLabel}.${finalExt}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { ext: finalExt, sizeMB: (blob.size / 1024 / 1024).toFixed(2) };
}

// ======================================================
// 4. 原始统计数据导出（JSON + CSV）
// ======================================================

export function downloadRawStatsJson(stats) {
  const blob = new Blob([JSON.stringify(stats, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `2026人机年度体检-统计数据.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function downloadRawStatsCsv(stats) {
  const rows = [
    ["指标", "数值"],
    ["数据来源", stats.platformLabel],
    ["统计区间", stats.yearLabel],
    ["总对话场次", stats.totalSessions],
    ["用户提问总数", stats.totalUserMsgs],
    ["总对话字数", stats.totalChars],
    ["相当于《三体》本数", stats.booksEquiv],
    ["AI深度思考链字数", stats.thinkChars],
    ["点击重生成次数", stats.regenerateCount],
    ["礼貌用语次数", stats.politeCount],
    ["暴躁返工词次数", stats.harshCount],
    ["赛博PUA指数(%)", stats.puaIndex],
    ["活跃天数", stats.activeDays],
    ["最长连续对话天数", stats.streak.days],
    ["凌晨0-5点对话次数", stats.lateNightCount],
    ["年度专属称号", stats.persona.title],
    ...stats.monthly.map((c, i) => [`${i + 1}月提问数`, c]),
    ...stats.topKeywords.map((k, i) => [`高频词TOP${i + 1}:${k.term}`, k.count]),
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `2026人机年度体检-汇总表格.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
