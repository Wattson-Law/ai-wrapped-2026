/**
 * Orca Session Share 同款双维度视觉引擎：
 * 1. Style 维度：Mira（现代暖纸手账编辑风） ↔ Pixel（精品卡带像素风，配 Fusion Pixel 12px 汉字点阵字 + 像素波浪 View Transition）
 * 2. Color 维度：Light（浅色纸感护眼） ↔ Dark（深色暗夜），配 3D 翻转日月硬币按钮 + 圆形光波扫屏
 * 3. Bayer 抖动像素化渲染器：在 Pixel 模式下自动将 AI 娘立绘渲染为复古掌机点阵图，点击可看原图
 */

const POLY_N = 48;
const POLY_PHI = new Float64Array(POLY_N);
const POLY_COS = new Float64Array(POLY_N);
const POLY_SIN = new Float64Array(POLY_N);
for (let i = 0; i < POLY_N; i++) {
  POLY_PHI[i] = (i / POLY_N) * Math.PI * 2;
  POLY_COS[i] = Math.cos(POLY_PHI[i]);
  POLY_SIN[i] = Math.sin(POLY_PHI[i]);
}

const BAYER_4X4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function getPageStyle() {
  return document.documentElement.getAttribute("data-style") === "pixel" ? "pixel" : "mira";
}

export function isDarkMode() {
  return document.documentElement.classList.contains("dark");
}

/**
 * 将 AI 娘立绘在 Canvas 上做 Bayer 抖动像素化（复刻 orca-session-share pixelateTarget）
 */
export function pixelateSpriteHost(hostEl, imgEl, targetLong = 84) {
  if (!hostEl || !imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return;
  const srcKey = imgEl.currentSrc || imgEl.getAttribute("src") || "";
  if (hostEl._pxDoneSrc === srcKey && hostEl.querySelector(".px-sprite-canvas")) return;

  const nw = imgEl.naturalWidth;
  const nh = imgEl.naturalHeight;
  let pw, ph;
  if (nw >= nh) {
    pw = targetLong;
    ph = Math.max(24, Math.round(targetLong * (nh / nw)));
  } else {
    ph = targetLong;
    pw = Math.max(24, Math.round(targetLong * (nw / nh)));
  }

  let cv = hostEl.querySelector(".px-sprite-canvas");
  if (!cv) {
    cv = document.createElement("canvas");
    cv.className = "px-sprite-canvas";
    cv.setAttribute("aria-hidden", "true");
    hostEl.appendChild(cv);
  }
  cv.width = pw;
  cv.height = ph;

  const ctx = cv.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, pw, ph);
  ctx.drawImage(imgEl, 0, 0, pw, ph);

  try {
    const imgData = ctx.getImageData(0, 0, pw, ph);
    const d = imgData.data;
    const step = 36;
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const idx = (y * pw + x) * 4;
        if (d[idx + 3] < 40) {
          d[idx + 3] = 0;
          continue;
        }
        d[idx + 3] = 255;
        const threshold = (BAYER_4X4[((y & 3) << 2) | (x & 3)] / 16 - 0.5) * 18;
        d[idx] = Math.max(0, Math.min(255, Math.round((d[idx] + threshold) / step) * step));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round((d[idx + 1] + threshold) / step) * step));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round((d[idx + 2] + threshold) / step) * step));
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // 跨域/Tainted 回退纯最近邻缩放
  }

  hostEl._pxDoneSrc = srcKey;
}

export function syncAllPixelSprites() {
  if (getPageStyle() !== "pixel") return;
  const hosts = document.querySelectorAll(".girl-sprite-host");
  for (const host of hosts) {
    const img = host.querySelector("img.girl-sprite-img");
    if (!img) continue;
    const targetLong = Number(host.getAttribute("data-px-size") || 84);
    if (img.complete && img.naturalWidth > 0) {
      pixelateSpriteHost(host, img, targetLong);
    } else if (!img._pxHooked) {
      img._pxHooked = true;
      img.addEventListener("load", () => {
        if (getPageStyle() === "pixel") pixelateSpriteHost(host, img, targetLong);
      });
    }
  }
}

/**
 * 创建 Mira ↔ Pixel 波浪切换与 Light ↔ Dark 硬币翻转控制器
 */
export function createStyleEngine({ onChange = () => {} } = {}) {
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let vtCanvas = document.getElementById("vtWaveCanvas");
  if (!vtCanvas) {
    vtCanvas = document.createElement("canvas");
    vtCanvas.id = "vtWaveCanvas";
    vtCanvas.className = "vt-wave";
    vtCanvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(vtCanvas);
  }

  let trailCanvas = null;
  let transitionSeq = 0;
  let activeVt = null;
  let reactorRaf = null;
  let fallbackRaf = null;
  let activeRootAnim = null;
  let vtWatchdog = null;

  let logicalStyle = getPageStyle();
  let logicalDark = isDarkMode();

  function getReactorPalettes(targetDark) {
    return targetDark
      ? [
          { top: "#28303e", back: "#232a36" },
          { top: "#202632", back: "#1c222d" },
          { top: "#5c8ef2", back: "#4e7de0" },
          { top: "#f28670", back: "#e0725c" },
          { top: "#56c48e", back: "#48b07d" },
          { top: "#9d84f5", back: "#8a70e3" },
          { top: "#f2b254", back: "#e09e3e" },
          { top: "#6bb8ff", back: "#57a4eb" },
        ]
      : [
          { top: "#f3efe6", back: "#ebe6dc" },
          { top: "#e5e0d4", back: "#dcd6c8" },
          { top: "#3662d4", back: "#2d55bd" },
          { top: "#ed7864", back: "#dc6551" },
          { top: "#4eb882", back: "#40a672" },
          { top: "#876ce8", back: "#765ad6" },
          { top: "#f0a442", back: "#de9231" },
          { top: "#5ba8f5", back: "#4896e3" },
        ];
  }

  function buildReactorGrid(cx, cy, vw, vh) {
    const tile = vw <= 640 ? 9 : vw >= 1600 ? 13 : 11;
    const ox = Math.round((((cx - tile * 0.5) % tile) + tile) % tile - tile);
    const oy = Math.round((((cy - tile * 0.5) % tile) + tile) % tile - tile);
    const seed = (Date.now() ^ ((Math.random() * 0x7fffffff) | 0)) >>> 0;
    const tiles = [];

    for (let y = oy, row = 0; y < vh + tile; y += tile, row++) {
      for (let x = ox, col = 0; x < vw + tile; x += tile, col++) {
        const tx = x + tile * 0.5;
        const ty = y + tile * 0.5;
        const dist = Math.hypot(tx - cx, ty - cy);
        const h = (Math.imul(col, 73856093) ^ Math.imul(row, 19349663) ^ seed) >>> 0;
        const bucket = (h >>> 10) % 100;
        const palIdx = bucket < 28 ? 0 : bucket < 46 ? 1 : 2 + ((h >>> 18) % 6);
        const ang = Math.atan2(ty - cy, tx - cx);
        tiles.push({
          x,
          y,
          dist,
          cos4A: Math.cos(4 * ang),
          sin4A: Math.sin(4 * ang),
          jitter: (((h % 1000) / 1000) - 0.5) * 0.1,
          palIdx,
          axis: (col + row + (h & 1)) & 1,
          trailWeight: palIdx < 2 ? 0.5 : 0.85,
        });
      }
    }
    tiles.sort((a, b) => a.dist - b.dist);
    const flipHalf = tile * 8;
    const negOffset = flipHalf * 1.4;
    const maxR = Math.ceil(Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy))) + tile;
    const endR = maxR + 1.4 * flipHalf;
    return {
      tile,
      vw,
      vh,
      cx,
      cy,
      tiles,
      flipHalf,
      negOffset,
      maxR,
      endR,
      totalSpan: negOffset + endR,
    };
  }

  function computeWavefront(grid, s, isRetract) {
    const waveS = isRetract ? 1 - s : s;
    const Rwave = -grid.negOffset + waveS * grid.totalSpan;
    const waveTheta = (isRetract ? -1 : 1) * 2 * Math.PI * s;
    const baseAmp = Math.min(grid.tile * 5.2, grid.totalSpan / 34);
    const openEnv = Math.min(1, Math.max(0, Rwave / (grid.tile * 16)));
    const closeEnv = Math.min(1, Math.max(0, (grid.endR - Rwave) / (grid.tile * 14)));
    return { Rwave, waveTheta, ampPx: baseAmp * openEnv * closeEnv };
  }

  function buildRootClipKeyframes(grid, isRetract) {
    const K = 32;
    const kfs = new Array(K + 1);
    const zeroPt = `${grid.cx.toFixed(1)}px ${grid.cy.toFixed(1)}px`;
    for (let j = 0; j <= K; j++) {
      const s = j / K;
      const wf = computeWavefront(grid, s, isRetract);
      let clipPath;
      if (wf.Rwave <= 0) {
        clipPath = `polygon(${new Array(POLY_N).fill(zeroPt).join(",")})`;
      } else {
        const pts = new Array(POLY_N);
        for (let k = 0; k < POLY_N; k++) {
          const rk =
            wf.ampPx >= 0.5
              ? Math.max(0, wf.Rwave + wf.ampPx * -Math.cos(4 * (POLY_PHI[k] - wf.waveTheta)))
              : wf.Rwave;
          pts[k] = `${(grid.cx + rk * POLY_COS[k]).toFixed(1)}px ${(grid.cy + rk * POLY_SIN[k]).toFixed(1)}px`;
        }
        clipPath = `polygon(${pts.join(",")})`;
      }
      kfs[j] = { clipPath, offset: s };
    }
    return kfs;
  }

  function drawReactorFrame(ctx, grid, s, targetDark, isRetract) {
    const { vw, vh, tile, tiles, flipHalf } = grid;
    const twoBand = 2 * flipHalf;
    const wf = computeWavefront(grid, s, isRetract);
    const { Rwave, waveTheta, ampPx } = wf;

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, vw, vh);
    if (s >= 1) return;

    const envFade = isRetract
      ? s >= 0.14
        ? 1
        : Math.max(0, s / 0.14)
      : s <= 0.72
      ? 1
      : Math.max(0, 1 - (s - 0.72) / 0.26);
    if (envFade <= 0 && Rwave <= -flipHalf) return;

    const flatBg = targetDark ? "#12151a" : "#f7f5ef";
    const pals = getReactorPalettes(targetDark);
    const gap = 1;
    const inner = tile - 2;
    const maxDist = Rwave + flipHalf + ampPx + tile * 2;
    const minDist = Rwave - flipHalf - ampPx - tile * 4;
    const c4w = Math.cos(4 * waveTheta);
    const s4w = Math.sin(4 * waveTheta);

    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (t.dist > maxDist) break;
      if (t.dist < minDist) continue;

      const spiral = ampPx > 0 ? -(t.cos4A * c4w + t.sin4A * s4w) : 0;
      const rFront = Rwave + ampPx * spiral;
      const u = (rFront - t.dist) / twoBand + 0.5 + t.jitter;
      if (u <= 0 || u >= 1.12) continue;

      const pal = pals[t.palIdx];
      if (u < 0.28) {
        const p = u / 0.28;
        const sz = Math.max(2, Math.round(inner * (0.45 + 0.55 * p)));
        const off = Math.floor((tile - sz) * 0.5);
        ctx.globalAlpha = Math.min(1, p * 1.1) * envFade;
        ctx.fillStyle = pal.top;
        ctx.fillRect(t.x + off, t.y + off, sz, sz);
      } else if (u < 0.72) {
        const f = (u - 0.28) / 0.44;
        ctx.globalAlpha = envFade;
        ctx.fillStyle = flatBg;
        ctx.fillRect(t.x, t.y, tile, tile);
        const sc = Math.max(0.16, Math.abs(Math.cos(f * Math.PI)));
        ctx.fillStyle = f >= 0.5 ? pal.back : pal.top;
        if (t.axis === 0) {
          const fh = Math.max(1, Math.round(inner * sc));
          ctx.fillRect(t.x + gap, Math.round(t.y + tile * 0.5 - fh * 0.5), inner, fh);
        } else {
          const fw = Math.max(1, Math.round(inner * sc));
          ctx.fillRect(Math.round(t.x + tile * 0.5 - fw * 0.5), t.y + gap, fw, inner);
        }
      } else {
        const r = Math.min(1, (u - 0.72) / 0.4);
        ctx.globalAlpha = (1 - r) * 0.85 * t.trailWeight * envFade;
        ctx.fillStyle = pal.back;
        ctx.fillRect(t.x + gap, t.y + gap, inner, inner);
      }
    }
    ctx.globalAlpha = 1;
  }

  function paintThemeWave(dir, cx, cy, vw, vh) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    vtCanvas.width = Math.max(1, Math.round(vw * dpr));
    vtCanvas.height = Math.max(1, Math.round(vh * dpr));
    const ctx = vtCanvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    const g =
      typeof ctx.createConicGradient === "function"
        ? ctx.createConicGradient(0.25, cx, cy)
        : ctx.createLinearGradient(0, 0, vw, vh);
    if (dir === "to-dark") {
      g.addColorStop(0.0, "rgba(108, 155, 242, 0.88)");
      g.addColorStop(0.35, "rgba(147, 118, 242, 0.80)");
      g.addColorStop(0.7, "rgba(210, 232, 255, 0.84)");
      g.addColorStop(1.0, "rgba(108, 155, 242, 0.88)");
    } else {
      g.addColorStop(0.0, "rgba(255, 251, 234, 0.92)");
      g.addColorStop(0.35, "rgba(245, 191, 78, 0.85)");
      g.addColorStop(0.7, "rgba(236, 112, 82, 0.78)");
      g.addColorStop(1.0, "rgba(255, 251, 234, 0.92)");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vw, vh);
  }

  function cleanupWave() {
    if (vtWatchdog) {
      clearTimeout(vtWatchdog);
      vtWatchdog = null;
    }
    if (reactorRaf) {
      cancelAnimationFrame(reactorRaf);
      reactorRaf = null;
    }
    if (fallbackRaf) {
      cancelAnimationFrame(fallbackRaf);
      fallbackRaf = null;
    }
    if (activeRootAnim) {
      try {
        activeRootAnim.cancel();
      } catch {}
      activeRootAnim = null;
    }
    activeVt = null;
    document.documentElement.removeAttribute("data-vt-wave");
    document.documentElement.removeAttribute("data-vt-dir");
    const ctx = vtCanvas.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, vtCanvas.width, vtCanvas.height);
  }

  function applyDom(nextStyle, nextDark) {
    const root = document.documentElement;
    root.setAttribute("data-style", nextStyle);
    root.classList.toggle("dark", nextDark);
    root.style.colorScheme = nextDark ? "dark" : "light";
    try {
      localStorage.setItem("ai26.style", nextStyle);
      localStorage.setItem("ai26.theme", nextDark ? "dark" : "light");
    } catch {}
    syncAllPixelSprites();
    onChange({ style: nextStyle, dark: nextDark });
  }

  function getOrigin(originEl) {
    const vw = document.documentElement.clientWidth || window.innerWidth || 1280;
    const vh = document.documentElement.clientHeight || window.innerHeight || 800;
    let cx = vw / 2;
    let cy = vh / 2;
    if (originEl && originEl.getBoundingClientRect) {
      const r = originEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        cx = r.left + r.width / 2;
        cy = r.top + r.height / 2;
      }
    }
    const maxR = Math.ceil(Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy))) + 24;
    return { vw, vh, cx, cy, maxR };
  }

  function setStyle(nextStyle, originEl) {
    const normalized = nextStyle === "pixel" ? "pixel" : "mira";
    if (normalized === logicalStyle) return;
    logicalStyle = normalized;
    const dir = normalized === "pixel" ? "to-pixel" : "to-mira";
    const isRetract = dir === "to-mira";
    cleanupWave();
    const mySeq = ++transitionSeq;

    if (prefersReduced) {
      applyDom(logicalStyle, logicalDark);
      return;
    }

    const { vw, vh, cx, cy, maxR } = getOrigin(originEl);
    const root = document.documentElement;
    root.style.setProperty("--vt-x", `${cx.toFixed(1)}px`);
    root.style.setProperty("--vt-y", `${cy.toFixed(1)}px`);
    root.style.setProperty("--vt-r", `${maxR}px`);
    root.setAttribute("data-vt-dir", dir);

    const dur = isRetract ? 980 : 1080;
    const ease = "cubic-bezier(0.28, 0.08, 0.24, 1)";
    const grid = buildReactorGrid(cx, cy, vw, vh);

    if (typeof document.startViewTransition === "function" && vtCanvas.getContext) {
      try {
        const ctx = vtCanvas.getContext("2d");
        vtCanvas.width = vw;
        vtCanvas.height = vh;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        drawReactorFrame(ctx, grid, 0, logicalDark, isRetract);

        const vt = document.startViewTransition(() => {
          if (mySeq !== transitionSeq) return;
          applyDom(logicalStyle, logicalDark);
          root.setAttribute("data-vt-wave", "on");
        });
        activeVt = vt;
        vtWatchdog = setTimeout(() => {
          if (mySeq === transitionSeq) cleanupWave();
        }, dur + 600);

        vt.ready
          .then(() => {
            if (mySeq !== transitionSeq || activeVt !== vt) return;
            const kfs = buildRootClipKeyframes(grid, isRetract);
            activeRootAnim = root.animate(kfs, {
              duration: dur,
              delay: 20,
              easing: ease,
              fill: "both",
              pseudoElement: isRetract ? "::view-transition-old(root)" : "::view-transition-new(root)",
            });
            const step = () => {
              if (mySeq !== transitionSeq || activeVt !== vt) return;
              const prog = activeRootAnim?.effect?.getComputedTiming?.()?.progress ?? 1;
              const s = Math.max(0, Math.min(1, prog));
              drawReactorFrame(ctx, grid, s, logicalDark, isRetract);
              if (s < 1 && activeRootAnim.playState !== "finished") {
                reactorRaf = requestAnimationFrame(step);
              }
            };
            reactorRaf = requestAnimationFrame(step);
          })
          .catch(() => cleanupWave());

        vt.finished.catch(() => {}).then(() => {
          if (mySeq === transitionSeq) cleanupWave();
        });
        return;
      } catch {
        cleanupWave();
      }
    }

    // Fallback Canvas 像素波浪
    const ctx = vtCanvas.getContext("2d");
    if (ctx) {
      vtCanvas.width = vw;
      vtCanvas.height = vh;
      root.setAttribute("data-vt-wave", "fallback");
      const t0 = performance.now();
      let swapped = false;
      const tick = (now) => {
        if (mySeq !== transitionSeq) return;
        const t = Math.min(1, (now - t0) / dur);
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        if (!swapped && eased >= 0.48) {
          swapped = true;
          applyDom(logicalStyle, logicalDark);
        }
        drawReactorFrame(ctx, grid, eased, logicalDark, isRetract);
        if (t < 1) fallbackRaf = requestAnimationFrame(tick);
        else cleanupWave();
      };
      fallbackRaf = requestAnimationFrame(tick);
      return;
    }

    applyDom(logicalStyle, logicalDark);
  }

  function setDark(nextDark, originEl) {
    const dark = Boolean(nextDark);
    if (dark === logicalDark) return;
    logicalDark = dark;
    const dir = dark ? "to-dark" : "to-light";
    cleanupWave();
    const mySeq = ++transitionSeq;

    if (prefersReduced) {
      applyDom(logicalStyle, logicalDark);
      return;
    }

    const { vw, vh, cx, cy, maxR } = getOrigin(originEl);
    const root = document.documentElement;
    root.style.setProperty("--vt-x", `${cx.toFixed(1)}px`);
    root.style.setProperty("--vt-y", `${cy.toFixed(1)}px`);
    root.style.setProperty("--vt-r", `${maxR}px`);
    root.setAttribute("data-vt-dir", dir);

    if (typeof document.startViewTransition === "function") {
      try {
        const vt = document.startViewTransition(() => {
          if (mySeq !== transitionSeq) return;
          applyDom(logicalStyle, logicalDark);
          root.setAttribute("data-vt-wave", "on");
          paintThemeWave(dir, cx, cy, vw, vh);
        });
        activeVt = vt;
        vtWatchdog = setTimeout(() => {
          if (mySeq === transitionSeq) cleanupWave();
        }, 1200);
        vt.finished.catch(() => {}).then(() => {
          if (mySeq === transitionSeq) cleanupWave();
        });
        return;
      } catch {
        cleanupWave();
      }
    }

    applyDom(logicalStyle, logicalDark);
  }

  // 初始化恢复本地偏好或 URL ?style=pixel / ?style=mira
  try {
    const qStyle = new URLSearchParams(location.search).get("style");
    const savedStyle = localStorage.getItem("ai26.style");
    const savedTheme = localStorage.getItem("ai26.theme");
    logicalStyle = qStyle === "pixel" || qStyle === "mira" ? qStyle : savedStyle === "pixel" ? "pixel" : "mira";
    logicalDark = savedTheme ? savedTheme === "dark" : false; // 默认暖纸浅色 Mira，完全还原 orca-session-share 质感
  } catch {}
  applyDom(logicalStyle, logicalDark);

  return {
    getStyle: () => logicalStyle,
    isDark: () => logicalDark,
    toggleStyle: (originEl) => setStyle(logicalStyle === "pixel" ? "mira" : "pixel", originEl),
    toggleDark: (originEl) => setDark(!logicalDark, originEl),
    setStyle,
    setDark,
    syncSprites: syncAllPixelSprites,
  };
}
