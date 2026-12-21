/**
 * 5 元变现与兑换码校验模块（参考 AramHex 16688 发卡网 / B站小店模式）
 *
 * 上线配置说明：
 * 1. PAYWALL_ENABLED = true 时：前 6 页 + 基础带水印诊断卡免费；
 *    完整 13 页深度报告 + 无水印 4K 长图 + 9:16 竖版 MP4 视频 + 原始数据导出需要兑换码解锁。
 * 2. 零后端冷启动期：内置带校验位的离线兑换码算法（前缀 AI26-XXXX-XXXX），
 *    直接用 scripts/gen-codes.mjs 批量生成 5000 个码导入 16688 发卡网或 B站小店即可开卖！
 * 3. 放量后若想防止一码多用，只需把 VERIFY_API 指向你的 Cloudflare Worker / KV 接口即可无缝切换。
 */

export const COMMERCE_CONFIG = {
  priceYuan: 5,
  paywallEnabled: true,
  freeSlideLimit: 6, // 免费试看前 6 页（刚好看到最扎心的 PUA 鉴定 + 凌晨破防时刻！）
  // 上线前替换为你的真实 16688 发卡网商品页或 B站小店链接
  buyUrlWeb: "https://www.16688.com.cn/",
  buyUrlBili: "https://mall.bilibili.com/",
  supportContact: "B站私信 UP 主 / 售后 QQ 群（上线前替换）",
  // 若配置了云端校验接口（如 Cloudflare Worker），优先走云端一次性核销；留空则走纯前端签名校验
  verifyApi: "",
  // 站长拍视频 / 测试体验专用白名单码（正式开卖前可删掉或改成你自己的私钥码）
  demoCodes: ["AI26-BILI-DEMO", "AI26-FREE-TEST"],
};

const STORAGE_KEY = "aiWrapped2026.unlocked";
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // 去掉易混淆的 0/O/1/I
const SALT = "AI26-WRAPPED-BILI-V1";

function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function normalizeCode(raw) {
  return String(raw || "")
    .replace(/[\s\u200B-\u200D\uFEFF]/g, "")
    .replace(/[－—–_]/g, "-")
    .toUpperCase();
}

/**
 * 生成一个带 4 位签名校验位的离线有效兑换码：AI26-XXXX-XXXX
 * （前 4 位为随机负载，后 4 位为校验签名）
 */
export function signCodePayload(payload4) {
  const clean = payload4.toUpperCase();
  const h1 = fnv1a(`${SALT}:${clean}:A`);
  const h2 = fnv1a(`${SALT}:${clean}:B`);
  const chars = [
    ALPHABET[h1 % ALPHABET.length],
    ALPHABET[(h1 >>> 8) % ALPHABET.length],
    ALPHABET[h2 % ALPHABET.length],
    ALPHABET[(h2 >>> 8) % ALPHABET.length],
  ];
  return `AI26-${clean}-${chars.join("")}`;
}

export function isValidOfflineCode(rawCode) {
  const code = normalizeCode(rawCode);
  if (COMMERCE_CONFIG.demoCodes.includes(code)) return true;
  const m = code.match(/^AI26-([2-9A-HJ-NP-Z]{4})-([2-9A-HJ-NP-Z]{4})$/);
  if (!m) return false;
  return signCodePayload(m[1]) === code;
}

export function isUnlocked() {
  if (!COMMERCE_CONFIG.paywallEnabled) return true;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return Boolean(saved && isValidOfflineCode(saved));
  } catch {
    return false;
  }
}

export function getSavedCode() {
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export async function verifyAndUnlock(rawCode) {
  const code = normalizeCode(rawCode);
  if (!code) {
    return { ok: false, message: "请先输入兑换码（格式如 AI26-XXXX-XXXX）" };
  }

  // 云端核销（可选：防一码多用）
  if (COMMERCE_CONFIG.verifyApi) {
    try {
      const res = await fetch(COMMERCE_CONFIG.verifyApi, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        try {
          localStorage.setItem(STORAGE_KEY, code);
        } catch {}
        return { ok: true, code, message: "兑换成功！已解锁全部报告、无水印长图与竖版视频。" };
      }
      return { ok: false, message: data.message || "兑换码无效或已被核销" };
    } catch {
      return { ok: false, message: "验证服务暂时繁忙，请稍后再试" };
    }
  }

  // 纯本地离线校验
  if (isValidOfflineCode(code)) {
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {}
    return { ok: true, code, message: "兑换成功！已解锁完整报告、无水印 4K 长图与 9:16 竖版视频。" };
  }

  return { ok: false, message: "兑换码格式或校验位不正确，请核对是否复制完整。" };
}
