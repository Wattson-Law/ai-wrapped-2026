/**
 * 交付与裂变导出引擎（AI 娘出镜 + Mira / 像素双皮肤同步版）：
 * 1. 零后端脱敏分享链接编码/解码（保留所选 AI 娘与 Mira/像素风格）
 * 2. 高清 1080x1920 竖版 PNG 总结海报（AI 娘立绘直接绘入，Pixel 模式自动点阵化！）
 * 3. 9:16 竖版整活短视频录制（6 幕不同表情 AI 娘动态出镜 + Web Audio 合成 BGM + MediaRecorder）
 * 4. 完整原始统计 JSON / CSV 导出
 */

import { createRecordingAudioTrack } from "./bgm.js";
import { getGirl, getSpriteUrl, resolveGirlId } from "./characters.js";

const BAYER_4X4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function getExportPalette(style, dark) {
  if (style === "pixel" && dark) {
    return {
      bg1: "#13161c",
      bg2: "#181c24",
      card: "#1b1f28",
      bubble: "#1a253a",
      border: "#55627a",
      accent: "#6c9bf2",
      coral: "#f07b64",
      emerald: "#4ade80",
      text: "#f4f2ee",
      muted: "#9ca3aa",
      pixel: true,
    };
  }
  if (style === "pixel") {
    return {
      bg1: "#f6f3eb",
      bg2: "#ebe6da",
      card: "#fffdf8",
      bubble: "#e8effc",
      border: "#2c313a",
      accent: "#2a58c0",
      coral: "#ec6a52",
      emerald: "#1f7a53",
      text: "#16181a",
      muted: "#585e62",
      pixel: true,
    };
  }
  if (dark) {
    return {
      bg1: "#111315",
      bg2: "#181b20",
      card: "#1b1e24",
      bubble: "#1b2538",
      border: "rgba(248,246,242,0.16)",
      accent: "#6c9bf2",
      coral: "#f07b64",
      emerald: "#4ade80",
      text: "#f4f2ee",
      muted: "#9ca3aa",
      pixel: false,
    };
  }
  return {
    bg1: "#f8f6f2",
    bg2: "#f0ede7",
    card: "#ffffff",
    bubble: "#e9effb",
    border: "rgba(27,29,30,0.18)",
    accent: "#2a58c0",
    coral: "#ec6a52",
    emerald: "#1f7a53",
    text: "#16181a",
    muted: "#585e62",
    pixel: false,
  };
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString("zh-CN");
}

function fmtWan(n) {
  if (n >= 10000) return `${(n / 10000).toFixed(1)} 万`;
  return fmtNum(n);
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawSprite(ctx, img, cx, cy, maxH, pixelMode = false) {
  if (!img || !img.naturalWidth || !img.naturalHeight) return;
  const ratio = img.naturalWidth / img.naturalHeight;
  const dh = maxH;
  const dw = Math.round(dh * ratio);
  const dx = Math.round(cx - dw / 2);
  const dy = Math.round(cy - dh / 2);

  if (!pixelMode) {
    ctx.drawImage(img, dx, dy, dw, dh);
    return;
  }

  // Pixel 模式下用离屏 Canvas 做 Bayer 抖动点阵缩放
  const ph = 72;
  const pw = Math.max(24, Math.round(ph * ratio));
  const off = document.createElement("canvas");
  off.width = pw;
  off.height = ph;
  const octx = off.getContext("2d");
  octx.imageSmoothingEnabled = false;
  octx.drawImage(img, 0, 0, pw, ph);
  try {
    const idata = octx.getImageData(0, 0, pw, ph);
    const d = idata.data;
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const i = (y * pw + x) * 4;
        if (d[i + 3] < 40) {
          d[i + 3] = 0;
          continue;
        }
        d[i + 3] = 255;
        const th = (BAYER_4X4[((y & 3) << 2) | (x & 3)] / 16 - 0.5) * 18;
        d[i] = Math.max(0, Math.min(255, Math.round((d[i] + th) / 36) * 36));
        d[i + 1] = Math.max(0, Math.min(255, Math.round((d[i + 1] + th) / 36) * 36));
        d[i + 2] = Math.max(0, Math.min(255, Math.round((d[i + 2] + th) / 36) * 36));
      }
    }
    octx.putImageData(idata, 0, 0);
  } catch {}
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, dx, dy, dw, dh);
  ctx.restore();
}

// ======================================================
// 1. 零后端脱敏分享链接（URL Hash Base64URL）
// ======================================================

export function encodeSharePayload(stats, extra = {}) {
  const slim = {
    v: 2,
    g: resolveGirlId(extra.girlId || stats.girlId || stats.platform),
    stStyle: extra.style || "mira",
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
    sharedGirlId: slim.g || "deepseek",
    sharedStyle: slim.stStyle || "mira",
    platform: slim.g || "shared",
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
// 2. Canvas 绘图工具 & AI 娘 1080x1920 高清总结海报导出
// ======================================================

function drawBox(ctx, x, y, w, h, r, fill, stroke, pixel = false, drop = false) {
  const rad = pixel ? 0 : r;
  if (pixel && drop) {
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(x + 6, y + 6, w, h);
  }
  ctx.beginPath();
  if (rad === 0) {
    ctx.rect(x, y, w, h);
  } else {
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = pixel ? 4 : 2;
    ctx.stroke();
  }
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

export async function renderSummaryPosterCanvas(stats, opts = {}) {
  const { style = "mira", dark = false, girlId = "deepseek", watermark = false } = opts;
  const p = getExportPalette(style, dark);
  const girl = getGirl(girlId);
  const isHarsh = stats.harshCount > stats.politeCount || stats.puaIndex >= 50;
  const heroPose = isHarsh ? "hang-limp" : "cheer";
  const spriteImg = await loadImage(getSpriteUrl(girl.id, heroPose));

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const fontMain = p.pixel
    ? "'Fusion Pixel 12px Proportional Simplified Chinese', 'PingFang SC', 'Microsoft YaHei', sans-serif"
    : "'PingFang SC', 'Microsoft YaHei', 'Segoe UI', sans-serif";

  // 底纹背景
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, p.bg1);
  grad.addColorStop(1, p.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 纸面点阵 / 像素网格
  ctx.fillStyle = p.border;
  ctx.globalAlpha = 0.25;
  for (let gy = 32; gy < H; gy += 36) {
    for (let gx = 32; gx < W; gx += 36) {
      ctx.fillRect(gx, gy, p.pixel ? 3 : 2, p.pixel ? 3 : 2);
    }
  }
  ctx.globalAlpha = 1;

  // 顶栏标题
  ctx.fillStyle = p.accent;
  ctx.font = `700 28px ${fontMain}`;
  ctx.fillText(`AI26 · ${girl.fullName} 年度审讯档案 (${stats.yearLabel})`, 68, 108);

  // 左上：称号与副标题；右上：AI 娘立绘直接出镜！
  drawBox(ctx, 68, 140, 250, 50, 25, p.bubble, p.accent, p.pixel, false);
  ctx.fillStyle = p.accent;
  ctx.font = `800 24px monospace`;
  ctx.fillText(stats.persona.badge, 94, 173);

  ctx.fillStyle = p.text;
  ctx.font = `900 62px ${fontMain}`;
  let y = drawWrappedText(ctx, stats.persona.title, 68, 272, 620, 78, 2);

  ctx.fillStyle = p.muted;
  ctx.font = `500 28px ${fontMain}`;
  y = drawWrappedText(ctx, stats.persona.subtitle, 68, y + 10, 620, 42, 3);

  // 右上 AI 娘卡框
  drawBox(ctx, 718, 136, 294, 336, 24, p.bubble, p.accent, p.pixel, true);
  drawSprite(ctx, spriteImg, 865, 298, 290, p.pixel);
  ctx.fillStyle = p.accent;
  ctx.font = `700 21px ${fontMain}`;
  ctx.textAlign = "center";
  ctx.fillText(isHarsh ? "「工伤费结一下…」" : "「今年辛苦啦！」", 865, 456);
  ctx.textAlign = "left";

  // 4 宫格核心指标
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
      sub: stats.thinkChars > 0 ? `后台内心戏烧干 · 打回 ${stats.regenerateCount} 次` : `活跃 ${stats.activeDays} 天 · 连聊 ${stats.streak.days} 天`,
      color: p.emerald,
    },
    {
      label: "赛博 PUA 指数",
      value: `${stats.puaIndex}%`,
      sub: `礼貌 ${stats.politeCount} 次 vs 暴躁返工 ${stats.harshCount} 次`,
      color: p.coral,
    },
    {
      label: stats.lateNightObsession ? `凌晨追问「${stats.lateNightObsession.term}」` : "凌晨 0–5 点破防",
      value: `${fmtNum(stats.lateNightObsession ? stats.lateNightObsession.count : stats.lateNightCount)} 次`,
      sub: stats.latestNight
        ? `最晚 ${stats.latestNight.date.slice(5)} ${stats.latestNight.time} · 深夜共 ${stats.lateNightCount} 次`
        : `深夜占比 ${stats.lateNightPct}%`,
      color: p.coral,
    },
  ];

  const cardW = (W - 136 - 28) / 2;
  const cardH = 236;
  const gridTop = Math.max(y + 36, 512);

  cards.forEach((c, i) => {
    const cx = 68 + (i % 2) * (cardW + 28);
    const cy = gridTop + Math.floor(i / 2) * (cardH + 26);
    drawBox(ctx, cx, cy, cardW, cardH, 24, p.card, p.border, p.pixel, true);

    ctx.fillStyle = p.muted;
    ctx.font = `700 25px ${fontMain}`;
    ctx.fillText(c.label, cx + 28, cy + 54);

    ctx.fillStyle = c.color;
    ctx.font = `900 58px monospace`;
    ctx.fillText(c.value, cx + 28, cy + 140);

    ctx.fillStyle = p.muted;
    ctx.font = `500 22px ${fontMain}`;
    drawWrappedText(ctx, c.sub, cx + 28, cy + 188, cardW - 56, 30, 1);
  });

  // 年度反复执念 TOP 3
  const obsTop = gridTop + cardH * 2 + 64;
  drawBox(ctx, 68, obsTop, W - 136, 260, 24, p.card, p.border, p.pixel, true);

  ctx.fillStyle = p.accent;
  ctx.font = `800 26px ${fontMain}`;
  ctx.fillText("2026 年度反复追问执念 TOP 3", 102, obsTop + 54);

  const obs = stats.topObsessions.length
    ? stats.topObsessions
    : [{ term: stats.topTopic?.name || "日常提问", count: stats.totalUserMsgs, activeDays: stats.activeDays }];

  obs.slice(0, 3).forEach((o, idx) => {
    const oy = obsTop + 116 + idx * 56;
    ctx.fillStyle = p.coral;
    ctx.font = "900 30px monospace";
    ctx.fillText(`0${idx + 1}`, 102, oy);

    ctx.fillStyle = p.text;
    ctx.font = `800 32px ${fontMain}`;
    ctx.fillText(o.term, 166, oy);

    ctx.fillStyle = p.muted;
    ctx.font = `500 24px ${fontMain}`;
    ctx.textAlign = "right";
    ctx.fillText(`提及 ${o.count} 次 · 跨越 ${o.activeDays} 天`, W - 102, oy);
    ctx.textAlign = "left";
  });

  // AI 娘年终判词
  const roastTop = obsTop + 292;
  drawBox(ctx, 68, roastTop, W - 136, 354, 24, p.bubble, p.accent, p.pixel, true);

  ctx.fillStyle = p.coral;
  ctx.font = `800 26px ${fontMain}`;
  ctx.fillText(`${girl.fullName} 的年终反击判词`, 102, roastTop + 54);

  let ry = roastTop + 110;
  ctx.fillStyle = p.text;
  ctx.font = `500 27px ${fontMain}`;
  for (const line of stats.persona.roasts.slice(0, 3)) {
    ry = drawWrappedText(ctx, `▸ ${line}`, 102, ry, W - 204, 39, 2) + 12;
  }

  // 底部标识
  ctx.fillStyle = p.muted;
  ctx.font = `600 24px ${fontMain}`;
  ctx.fillText("100% 浏览器纯本地计算 · 聊天记录绝不上传服务器", 68, H - 104);
  ctx.fillStyle = p.accent;
  ctx.font = `800 28px ${fontMain}`;
  ctx.fillText(`AI26 人机年度体检 · ${p.pixel ? "PIXEL 卡带版" : "MIRA 手账版"}`, 68, H - 56);

  if (watermark) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = p.text;
    ctx.globalAlpha = 0.08;
    ctx.font = `900 78px ${fontMain}`;
    ctx.textAlign = "center";
    ctx.fillText("免费试看版 · 5元解锁无水印4K", 0, -240);
    ctx.fillText("AI26 PREVIEW", 0, 20);
    ctx.fillText("免费试看版 · 5元解锁无水印4K", 0, 280);
    ctx.restore();
  }

  return canvas;
}

export async function downloadSummaryPoster(stats, opts = {}) {
  const canvas = await renderSummaryPosterCanvas(stats, opts);
  const url = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = `AI26-${getGirl(opts.girlId).name}-${opts.style === "pixel" ? "pixel" : "mira"}.png`;
  a.click();
}

// ======================================================
// 3. AI 娘多表情出镜 9:16 竖版整活短视频（Canvas + Web Audio + MediaRecorder）
// ======================================================

function easeOutCubic(t) {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

export async function generateVerticalVideo(stats, opts = {}) {
  const { style = "mira", dark = false, girlId = "deepseek", redact = true, onProgress = () => {} } = opts;
  if (typeof MediaRecorder === "undefined") {
    throw new Error("当前浏览器不支持 MediaRecorder 视频录制，请使用新版 Chrome / Edge 浏览器。");
  }

  const p = getExportPalette(style, dark);
  const girl = getGirl(girlId);
  const isHarsh = stats.harshCount > stats.politeCount || stats.puaIndex >= 50;

  const fontMain = p.pixel
    ? "'Fusion Pixel 12px Proportional Simplified Chinese', 'PingFang SC', 'Microsoft YaHei', sans-serif"
    : "'PingFang SC', 'Microsoft YaHei', 'Segoe UI', sans-serif";

  const poseNames = ["idle", "type", "think", "hang-surprise", "hang-limp", "cheer", "talk"];
  const spriteMap = {};
  await Promise.all(
    poseNames.map(async (pose) => {
      spriteMap[pose] = await loadImage(getSpriteUrl(girl.id, pose));
    })
  );

  const W = 720;
  const H = 1280;
  const FPS = 30;

  const scenes = [
    {
      duration: 2.8,
      pose: "idle",
      kicker: `2026 AI 娘年度审讯 · ${girl.fullName}`,
      big: stats.platformLabel,
      unit: `${fmtNum(stats.totalSessions)} 场对话全曝光`,
      sub: girl.greeting,
      accent: p.accent,
    },
    {
      duration: 3.0,
      pose: "type",
      kicker: "今年你们一共聊了",
      numTarget: stats.totalChars,
      formatNum: (v) => fmtWan(Math.round(v)),
      unit: `字（≈ ${stats.booksEquiv} 本《三体》）`,
      sub: `我的键盘键帽都被你敲掉漆了！全年活跃 ${stats.activeDays} 天。`,
      accent: p.emerald,
    },
    {
      duration: 3.0,
      pose: "think",
      kicker: stats.thinkChars > 0 ? "为了伺候你，我后台思考链烧了" : "你把我的回答打回重做了",
      numTarget: stats.thinkChars > 0 ? stats.thinkChars : stats.regenerateCount,
      formatNum: (v) => (stats.thinkChars > 0 ? fmtWan(Math.round(v)) : `${Math.round(v)} 次`),
      unit: stats.thinkChars > 0 ? "字内心戏" : "重生成分支",
      sub:
        stats.thinkChars > 0
          ? `外加不满意点击重生成打回 ${stats.regenerateCount} 次，机房风扇已起飞！`
          : `最长连续找我聊了 ${stats.streak.days} 天不带断签。`,
      accent: p.accent,
    },
    {
      duration: 3.4,
      pose: "hang-surprise",
      kicker: stats.lateNightObsession
        ? `凌晨 0–5 点，光「${stats.lateNightObsession.term}」你就问了`
        : "凌晨 0–5 点，你把我摇醒了",
      numTarget: stats.lateNightObsession ? stats.lateNightObsession.count : stats.lateNightCount,
      formatNum: (v) => `${Math.round(v)} 次`,
      unit: stats.lateNightObsession ? `深夜共破防 ${stats.lateNightCount} 次` : "深夜惊醒",
      sub: stats.latestNight
        ? `最晚记录：${stats.latestNight.date.slice(5)} 凌晨 ${stats.latestNight.time} · ${redact ? stats.latestNight.maskedTitle : stats.latestNight.title}`
        : `深夜占比 ${stats.lateNightPct}%，居然是个早睡好宝宝`,
      accent: p.coral,
    },
    {
      duration: 3.2,
      pose: isHarsh ? "hang-limp" : "cheer",
      kicker: "赛博 PUA 指数鉴定",
      numTarget: stats.puaIndex,
      formatNum: (v) => `${Math.round(v)}%`,
      unit: isHarsh ? "冷血甲方压迫感拉满" : "难得的赛博菩萨",
      sub: `礼貌用语 ${stats.politeCount} 次 VS 不对/重写/别废话 ${stats.harshCount} 次`,
      accent: isHarsh ? p.coral : p.emerald,
    },
    {
      duration: 3.4,
      pose: isHarsh ? "talk" : "cheer",
      kicker: `${girl.fullName} 盖章认证`,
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
  if (audioBundle?.stream) tracks.push(...audioBundle.stream.getAudioTracks());
  const mixedStream = new MediaStream(tracks);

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
      resolve({ blob: new Blob(chunks, { type: mimeType || "video/webm" }), ext });
    };
    recorder.onerror = (e) => {
      audioBundle?.close();
      reject(e.error || new Error("视频录制失败"));
    };
  });

  recorder.start(250);
  const startTime = performance.now();

  function drawFrame(elapsedSec) {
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
    const enter = easeOutCubic(Math.min(1, localT / 0.5));
    const exitFade = localT > sc.duration - 0.28 ? Math.max(0, (sc.duration - localT) / 0.28) : 1;

    // 背景与点阵
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, p.bg1);
    grad.addColorStop(1, p.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = p.border;
    ctx.globalAlpha = 0.28;
    for (let gy = 28; gy < H; gy += 32) {
      for (let gx = 28; gx < W; gx += 32) {
        ctx.fillRect(gx, gy, p.pixel ? 3 : 2, p.pixel ? 3 : 2);
      }
    }
    ctx.globalAlpha = 1;

    // 顶部 Stories 进度条
    const barGap = 8;
    const barW = (W - 72 - barGap * (scenes.length - 1)) / scenes.length;
    for (let i = 0; i < scenes.length; i++) {
      const bx = 36 + i * (barW + barGap);
      drawBox(ctx, bx, 42, barW, 6, 3, p.card, null, p.pixel, false);
      const fillRatio = i < sceneIdx ? 1 : i === sceneIdx ? progress : 0;
      if (fillRatio > 0) {
        drawBox(ctx, bx, 42, barW * fillRatio, 6, 3, sc.accent, null, p.pixel, false);
      }
    }

    ctx.save();
    ctx.globalAlpha = enter * exitFade;
    const slideOffset = (1 - enter) * 36;

    // 上半区：AI 娘动态出镜舞台框
    const bobY = Math.sin(elapsedSec * 4.5) * 6;
    drawBox(ctx, 185, 110 + slideOffset * 0.5, 350, 340, 26, p.bubble, sc.accent, p.pixel, true);
    drawSprite(ctx, spriteMap[sc.pose], W / 2, 280 + bobY + slideOffset * 0.5, 305, p.pixel);

    // 小标题
    ctx.fillStyle = sc.accent;
    ctx.font = `800 26px ${fontMain}`;
    ctx.textAlign = "center";
    ctx.fillText(sc.kicker, W / 2, 530 + slideOffset);

    // 核心大字
    const displayVal =
      typeof sc.numTarget === "number"
        ? sc.formatNum(sc.numTarget * easeOutCubic(Math.min(1, localT / 1.05)))
        : sc.big;

    ctx.fillStyle = p.text;
    const fontSize = displayVal.length > 8 ? 52 : displayVal.length > 5 ? 72 : 96;
    ctx.font = `900 ${fontSize}px ${fontMain}`;
    ctx.fillText(displayVal, W / 2, 650 + slideOffset);

    ctx.fillStyle = sc.accent;
    ctx.font = `700 30px ${fontMain}`;
    ctx.fillText(sc.unit, W / 2, 725 + slideOffset);

    // 底部 AI 娘吐槽对话气泡
    drawBox(ctx, 54, 790 + slideOffset * 1.1, W - 108, 220, 24, p.card, p.border, p.pixel, true);
    ctx.textAlign = "left";
    ctx.fillStyle = p.text;
    ctx.font = `600 27px ${fontMain}`;
    drawWrappedText(ctx, `「${sc.sub}」`, 88, 862 + slideOffset * 1.1, W - 176, 44, 3);

    if (sc.isOutro) {
      drawBox(ctx, 120, 1054, W - 240, 72, 36, p.accent, null, p.pixel, true);
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 26px ${fontMain}`;
      ctx.fillText("搜「AI26人机年度体检」测你的", W / 2, 1100);
    }

    ctx.restore();

    ctx.textAlign = "center";
    ctx.fillStyle = p.muted;
    ctx.font = `600 20px monospace`;
    ctx.fillText(`AI26 · ${girl.name.toUpperCase()} · 100% 本地离线生成`, W / 2, H - 48);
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
  a.download = `AI26-${girl.name}-竖版视频-${style}.${finalExt}`;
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
  a.download = "AI26-人机年度体检-统计数据.json";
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
    ["凌晨反复追问执念", stats.lateNightObsession ? `${stats.lateNightObsession.term}(${stats.lateNightObsession.count}次)` : "无"],
    ["年度专属称号", stats.persona.title],
    ...stats.monthly.map((c, i) => [`${i + 1}月提问数`, c]),
    ...stats.topKeywords.map((k, i) => [`高频词TOP${i + 1}:${k.term}`, k.count]),
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "AI26-人机年度体检-汇总表格.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
