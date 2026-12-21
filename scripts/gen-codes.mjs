#!/usr/bin/env node
/**
 * 批量生成 16688 发卡网 / B站小店 5 元兑换码脚本
 * 用法：node scripts/gen-codes.mjs 500 > codes.txt
 */
import crypto from "node:crypto";
import { signCodePayload } from "../js/redeem.js";

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const count = Math.max(1, Math.min(50000, Number(process.argv[2]) || 100));
const seen = new Set();

while (seen.size < count) {
  const bytes = crypto.randomBytes(4);
  let payload = "";
  for (let i = 0; i < 4; i++) {
    payload += ALPHABET[bytes[i] % ALPHABET.length];
  }
  seen.add(signCodePayload(payload));
}

process.stdout.write(Array.from(seen).join("\n") + "\n");
