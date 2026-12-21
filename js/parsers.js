/**
 * 全格式 AI 对话记录统一解析引擎（100% 纯本地运行）
 *
 * 兼容全部常见导出形式：
 * 1. DeepSeek 官方导出：conversations.json / .zip（mapping 树 + fragments: REQUEST/THINK/RESPONSE/SEARCH/FILE，及旧版 role/reasoning_content）
 * 2. ChatGPT 官方导出：conversations.json / chat.html / .zip（mapping 树 + current_node + content.parts + thoughts）
 * 3. Claude 官方导出：conversations.json / .zip（chat_messages + sender + thinking blocks）
 * 4. 第三方客户端 & 国内平台：OpenWebUI / Cherry Studio / ChatBox / LobeChat / NextChat / Kimi / 豆包 / 通义千问 / 元宝 JSON
 * 5. JSONL / NDJSON（每行一个会话或一条消息）
 * 6. Markdown (.md) / 纯文本 (.txt)：自动识别 User/Assistant/DeepSeek/用户/助手/问/答 分隔符、<think>思考链与时间戳
 * 7. CSV (.csv)：完整引号换行解析，自动识别 role/content/prompt/response/timestamp/title 列
 * 8. HTML (.html)：兼容 ChatGPT chat.html 内嵌 jsonData 及插件导出的网页聊天记录
 */

export function parseTimestamp(val) {
  if (val == null || val === "") return null;
  if (typeof val === "number" && Number.isFinite(val)) {
    if (val > 1e12) return Math.round(val);
    if (val > 1e8) return Math.round(val * 1000);
    return null;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      return parseTimestamp(Number(trimmed));
    }
    // 中文日期格式：2026年03月14日 03:22(:10)
    const cn = trimmed.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日(?:\s*(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
    if (cn) {
      const [, y, mo, d, h = "12", mi = "00", s = "00"] = cn;
      const iso = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}T${h.padStart(2, "0")}:${mi.padStart(2, "0")}:${s.padStart(2, "0")}+08:00`;
      const ms = Date.parse(iso);
      return Number.isNaN(ms) ? null : ms;
    }
    // YYYY/MM/DD HH:mm(:ss) 或 YYYY-MM-DD HH:mm(:ss)（无时区时默认按北京时间 UTC+8）
    const slash = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
    if (slash) {
      const [, y, mo, d, h = "12", mi = "00", s = "00"] = slash;
      const iso = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}T${h.padStart(2, "0")}:${mi.padStart(2, "0")}:${s.padStart(2, "0")}+08:00`;
      const ms = Date.parse(iso);
      return Number.isNaN(ms) ? null : ms;
    }
    const ms = Date.parse(trimmed);
    return Number.isNaN(ms) ? null : ms;
  }
  return null;
}

/**
 * 从正文中自动分离 <think>...</think> 或 <thought>...</thought> 内联思考链
 */
function splitInlineThink(rawText) {
  const text = String(rawText || "");
  if (!/<(?:think|thought|reasoning)>/i.test(text)) {
    return { text: text.trim(), thinkText: "" };
  }
  const thinks = [];
  const cleaned = text
    .replace(/<(?:think|thought|reasoning)>([\s\S]*?)<\/(?:think|thought|reasoning)>/gi, (_, inner) => {
      if (inner && inner.trim()) thinks.push(inner.trim());
      return "";
    })
    .trim();
  return { text: cleaned, thinkText: thinks.join("\n").trim() };
}

function normalizeRole(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return null;
  if (
    /^(user|human|me|self|question|q|prompt|request|用户|我|提问|问)$/.test(s) ||
    s.includes("user") ||
    s.includes("human") ||
    s === "you"
  ) {
    return "user";
  }
  if (
    /^(assistant|ai|bot|model|answer|a|response|deepseek|chatgpt|gpt|claude|kimi|doubao|qwen|gemini|助手|答|回答)$/.test(s) ||
    s.includes("assistant") ||
    s.includes("deepseek") ||
    s.includes("chatgpt") ||
    s.includes("claude") ||
    s.includes("gpt") ||
    s.includes("kimi") ||
    s.includes("豆包") ||
    s.includes("通义") ||
    s.includes("元宝") ||
    s.includes("model")
  ) {
    return "assistant";
  }
  return null;
}

function extractTextFromAnyContent(val) {
  if (val == null) return { text: "", thinkText: "" };
  if (typeof val === "string") return splitInlineThink(val);
  if (Array.isArray(val)) {
    const texts = [];
    const thinks = [];
    for (const part of val) {
      if (typeof part === "string") {
        const sp = splitInlineThink(part);
        if (sp.text) texts.push(sp.text);
        if (sp.thinkText) thinks.push(sp.thinkText);
      } else if (part && typeof part === "object") {
        const type = String(part.type || "").toLowerCase();
        if (type === "think" || type === "thinking" || type === "reasoning" || type === "thought") {
          const c = part.content || part.thinking || part.text || "";
          if (typeof c === "string" && c.trim()) thinks.push(c.trim());
        } else {
          const c = part.text ?? part.content ?? part.value ?? "";
          if (typeof c === "string" && c.trim()) {
            const sp = splitInlineThink(c);
            if (sp.text) texts.push(sp.text);
            if (sp.thinkText) thinks.push(sp.thinkText);
          }
        }
      }
    }
    return { text: texts.join("\n").trim(), thinkText: thinks.join("\n").trim() };
  }
  if (typeof val === "object") {
    if (Array.isArray(val.parts)) return extractTextFromAnyContent(val.parts);
    if (Array.isArray(val.thoughts)) {
      const th = val.thoughts.map((t) => t?.content || t?.summary || "").filter(Boolean).join("\n").trim();
      return { text: "", thinkText: th };
    }
    if (typeof val.text === "string") return splitInlineThink(val.text);
    if (typeof val.content === "string") return splitInlineThink(val.content);
  }
  return { text: "", thinkText: "" };
}

/**
 * 判断数组是否是“平铺消息列表”（而不是“会话列表”）
 */
function looksLikeFlatMessageArray(arr) {
  if (!Array.isArray(arr) || !arr.length) return false;
  let msgLike = 0;
  const sample = arr.slice(0, Math.min(8, arr.length));
  for (const x of sample) {
    if (!x || typeof x !== "object") continue;
    const isSession = Boolean(
      x.mapping || x.chat_messages || x.messages || x.history?.messages || x.chat?.history || x.chat?.messages
    );
    if (isSession) return false;
    const hasRoleMsg =
      ("role" in x || "sender" in x || "author" in x || "from" in x) &&
      ("content" in x || "text" in x || "message" in x || "value" in x || "fragments" in x);
    const hasPair = ("prompt" in x || "question" in x || "input" in x) && ("response" in x || "answer" in x || "output" in x);
    if (hasRoleMsg || hasPair) msgLike++;
  }
  return msgLike > 0;
}

function normalizeRoot(raw, sourceName = "") {
  if (Array.isArray(raw)) {
    if (looksLikeFlatMessageArray(raw)) {
      return [{ title: sourceName || "导出的对话记录", messages: raw }];
    }
    return raw;
  }

  if (raw && typeof raw === "object") {
    // 常见外层容器字段（官方导出 / LobeChat / Cherry Studio / ChatBox / NextChat / 插件）
    const listKeys = [
      "conversations",
      "chat_sessions",
      "sessions",
      "chats",
      "topics",
      "data",
      "history",
      "records",
      "items",
      "dialogues",
      "list",
      "chatList",
      "qa_list",
    ];
    for (const k of listKeys) {
      if (Array.isArray(raw[k]) && raw[k].length) {
        if (looksLikeFlatMessageArray(raw[k])) {
          return [{ title: raw.title || raw.name || sourceName || "导出的对话记录", messages: raw[k], created_at: raw.created_at || raw.create_time || raw.inserted_at }];
        }
        return raw[k];
      }
    }

    // Cherry Studio / IndexedDB 导出：{ data: { topics: [...], messages: [...] } }
    if (raw.data && typeof raw.data === "object") {
      return normalizeRoot(raw.data, sourceName);
    }

    // 单场会话对象（含 OpenWebUI chat.history.messages）
    if (
      raw.mapping ||
      raw.chat_messages ||
      raw.messages ||
      raw.chat?.history?.messages ||
      raw.chat?.messages ||
      raw.history?.messages
    ) {
      return [raw];
    }
  }

  throw new Error("未识别的 JSON 结构，请确认上传的是 AI 对话导出文件（支持 DeepSeek / ChatGPT / Claude / Kimi / 豆包 / 浏览器插件导出）。");
}

function detectSessionPlatform(item, sourceName = "") {
  if (!item || typeof item !== "object") return "generic";
  const hint = `${sourceName} ${item.model || ""} ${item.platform || ""} ${item.source || ""}`.toLowerCase();

  if (Array.isArray(item.chat_messages)) return "claude";

  if (item.mapping && typeof item.mapping === "object") {
    const nodes = Object.values(item.mapping);
    for (const n of nodes) {
      if (n?.message && Array.isArray(n.message.fragments)) return "deepseek";
      if (n?.message?.model && String(n.message.model).toLowerCase().includes("deepseek")) return "deepseek";
      if (n?.message?.author && n?.message?.content) return "chatgpt";
    }
    if ("inserted_at" in item) return "deepseek";
    if ("create_time" in item || "current_node" in item) return "chatgpt";
  }

  if (item.chat?.history?.messages || item.history?.messages) {
    if (hint.includes("deepseek")) return "deepseek";
    return "openwebui";
  }

  if (hint.includes("deepseek")) return "deepseek";
  if (hint.includes("chatgpt") || hint.includes("openai")) return "chatgpt";
  if (hint.includes("claude")) return "claude";
  if (hint.includes("gemini")) return "gemini";
  if (hint.includes("glm") || hint.includes("chatglm") || hint.includes("智谱")) return "glm";
  if (hint.includes("kimi")) return "kimi";
  if (hint.includes("doubao") || hint.includes("豆包")) return "doubao";
  if (hint.includes("qwen") || hint.includes("通义") || hint.includes("千问")) return "qwen";

  return "generic";
}

function countBranches(mapping) {
  let branches = 0;
  for (const node of Object.values(mapping || {})) {
    if (node && Array.isArray(node.children) && node.children.length > 1) {
      branches += node.children.length - 1;
    }
  }
  return branches;
}

function walkMappingTree(mapping, currentNodeId = null) {
  const keys = Object.keys(mapping || {});
  if (!keys.length) return [];

  if (currentNodeId && mapping[currentNodeId]) {
    const chain = [];
    const seen = new Set();
    let cur = currentNodeId;
    while (cur && mapping[cur] && !seen.has(cur)) {
      seen.add(cur);
      chain.push(mapping[cur]);
      cur = mapping[cur].parent;
    }
    chain.reverse();
    return chain;
  }

  const roots = keys.filter((k) => {
    const p = mapping[k]?.parent;
    return !p || !mapping[p];
  });
  const startKeys = roots.length ? roots : [keys[0]];

  const ordered = [];
  const visited = new Set();

  function dfs(nodeId) {
    if (!nodeId || visited.has(nodeId) || !mapping[nodeId]) return;
    visited.add(nodeId);
    const node = mapping[nodeId];
    ordered.push(node);
    const children = Array.isArray(node.children) ? node.children : [];
    if (children.length > 0) {
      // 主分支优先（最后一个通常是最新重生成版本）
      dfs(children[children.length - 1]);
    }
  }

  for (const r of startKeys) dfs(r);
  return ordered;
}

function parseDeepSeekSession(item, idx) {
  const mapping = item.mapping || {};
  const regenerateCount = countBranches(mapping);
  const nodes = walkMappingTree(mapping, item.current_node || null);
  const sessionCreated = parseTimestamp(item.inserted_at || item.created_at || item.create_time);
  const sessionUpdated = parseTimestamp(item.updated_at || item.update_time) || sessionCreated;
  const messages = [];

  for (const node of nodes) {
    const msg = node?.message;
    if (!msg) continue;

    const ts = parseTimestamp(msg.inserted_at || msg.created_at || msg.create_time || msg.timestamp) || sessionCreated;
    const model = String(msg.model || "deepseek");

    if (Array.isArray(msg.fragments) && msg.fragments.length) {
      const reqParts = [];
      const respParts = [];
      const thinkParts = [];
      let hasSearch = false;
      let hasFile = false;

      for (const frag of msg.fragments) {
        if (!frag) continue;
        const type = String(frag.type || "").toUpperCase();
        const content = typeof frag.content === "string" ? frag.content : "";
        if (type === "REQUEST" || type === "USER") {
          if (content.trim()) reqParts.push(content);
        } else if (type === "THINK" || type === "REASONING" || type === "THOUGHT") {
          if (content.trim()) thinkParts.push(content);
        } else if (type === "RESPONSE" || type === "ASSISTANT" || type === "TEXT") {
          const sp = splitInlineThink(content);
          if (sp.text) respParts.push(sp.text);
          if (sp.thinkText) thinkParts.push(sp.thinkText);
        } else if (type === "SEARCH" || type === "WEB_SEARCH") {
          hasSearch = true;
        } else if (type === "FILE" || type === "IMAGE" || type === "ATTACHMENT") {
          hasFile = true;
        }
      }

      if (reqParts.length || (hasFile && !respParts.length && !thinkParts.length)) {
        messages.push({
          role: "user",
          text: reqParts.join("\n").trim(),
          thinkText: "",
          timestamp: ts,
          model,
          hasSearch: false,
          hasFile,
        });
      }
      if (respParts.length || thinkParts.length) {
        messages.push({
          role: "assistant",
          text: respParts.join("\n").trim(),
          thinkText: thinkParts.join("\n").trim(),
          timestamp: ts,
          model,
          hasSearch,
          hasFile: false,
        });
      }
    } else {
      const role = normalizeRole(msg.role || msg.author?.role || msg.sender);
      if (!role) continue;
      const extracted = extractTextFromAnyContent(msg.content ?? msg.text);
      const thinkExtra = typeof msg.reasoning_content === "string" ? msg.reasoning_content.trim() : "";
      const thinkText = [thinkExtra, extracted.thinkText].filter(Boolean).join("\n");
      if (!extracted.text && !thinkText) continue;
      messages.push({
        role,
        text: extracted.text,
        thinkText,
        timestamp: ts,
        model,
        hasSearch: Boolean(msg.search_results?.length),
        hasFile: Boolean(msg.files?.length),
      });
    }
  }

  // 若是扁平数组格式的 DeepSeek 插件导出
  if (!messages.length && Array.isArray(item.messages)) {
    const gen = parseGenericSession(item, idx, "deepseek");
    return { ...gen, platform: "deepseek" };
  }

  return {
    id: String(item.id || `ds-${idx}`),
    title: String(item.title || "未命名对话").trim(),
    platform: "deepseek",
    createdAt: sessionCreated,
    updatedAt: sessionUpdated,
    regenerateCount,
    messages,
  };
}

function parseChatGptSession(item, idx) {
  const mapping = item.mapping || {};
  const regenerateCount = countBranches(mapping);
  const nodes = walkMappingTree(mapping, item.current_node);
  const sessionCreated = parseTimestamp(item.create_time || item.created_at);
  const sessionUpdated = parseTimestamp(item.update_time || item.updated_at) || sessionCreated;
  const messages = [];

  for (const node of nodes) {
    const msg = node?.message;
    if (!msg) continue;
    const roleRaw = String(msg.author?.role || "").toLowerCase();
    if (roleRaw !== "user" && roleRaw !== "assistant") continue;
    if (msg.metadata?.is_visually_hidden_from_conversation) continue;

    const ctype = String(msg.content?.content_type || "text");
    if (ctype === "user_editable_context") continue;

    const extracted = extractTextFromAnyContent(msg.content);
    if (!extracted.text && !extracted.thinkText) continue;

    const ts = parseTimestamp(msg.create_time) || sessionCreated;
    const model = String(msg.metadata?.model_slug || msg.metadata?.default_model_slug || "chatgpt");

    messages.push({
      role: roleRaw === "user" ? "user" : "assistant",
      text: extracted.text,
      thinkText: extracted.thinkText,
      timestamp: ts,
      model,
      hasSearch: ctype === "tether_browsing_display" || Boolean(msg.metadata?.search_result_groups?.length),
      hasFile: Boolean(msg.metadata?.attachments?.length),
    });
  }

  return {
    id: String(item.conversation_id || item.id || `gpt-${idx}`),
    title: String(item.title || "未命名对话").trim(),
    platform: "chatgpt",
    createdAt: sessionCreated,
    updatedAt: sessionUpdated,
    regenerateCount,
    messages,
  };
}

function parseClaudeSession(item, idx) {
  const sessionCreated = parseTimestamp(item.created_at);
  const sessionUpdated = parseTimestamp(item.updated_at) || sessionCreated;
  const rawMsgs = Array.isArray(item.chat_messages) ? item.chat_messages : [];
  const messages = [];

  for (const m of rawMsgs) {
    if (!m) continue;
    const role = normalizeRole(m.sender || m.role) || "assistant";
    const fromContent = extractTextFromAnyContent(m.content);
    const fromText = splitInlineThink(m.text || "");
    const text = fromText.text || fromContent.text;
    const thinkText = [fromContent.thinkText, fromText.thinkText].filter(Boolean).join("\n");

    if (!text && !thinkText) continue;

    messages.push({
      role,
      text,
      thinkText,
      timestamp: parseTimestamp(m.created_at) || sessionCreated,
      model: "claude",
      hasSearch: false,
      hasFile: Boolean((m.attachments && m.attachments.length) || (m.files && m.files.length)),
    });
  }

  return {
    id: String(item.uuid || item.id || `claude-${idx}`),
    title: String(item.name || item.title || "未命名对话").trim(),
    platform: "claude",
    createdAt: sessionCreated,
    updatedAt: sessionUpdated,
    regenerateCount: 0,
    messages,
  };
}

function parseOpenWebUiSession(item, idx, platform = "openwebui") {
  const chatObj = item.chat || item;
  const hist = chatObj.history || {};
  const msgMap = hist.messages;
  const sessionCreated = parseTimestamp(item.created_at || chatObj.timestamp || item.timestamp);
  const messages = [];
  let regenerateCount = 0;

  if (msgMap && typeof msgMap === "object" && !Array.isArray(msgMap)) {
    for (const n of Object.values(msgMap)) {
      if (Array.isArray(n?.childrenIds) && n.childrenIds.length > 1) {
        regenerateCount += n.childrenIds.length - 1;
      }
    }
    const ordered = Object.values(msgMap).sort((a, b) => (a?.timestamp || 0) - (b?.timestamp || 0));
    for (const m of ordered) {
      const role = normalizeRole(m?.role);
      if (!role) continue;
      const ex = extractTextFromAnyContent(m.content);
      const thinkExtra = typeof m.reasoning_content === "string" ? m.reasoning_content.trim() : "";
      const thinkText = [thinkExtra, ex.thinkText].filter(Boolean).join("\n");
      if (!ex.text && !thinkText) continue;
      messages.push({
        role,
        text: ex.text,
        thinkText,
        timestamp: parseTimestamp(m.timestamp) || sessionCreated,
        model: String(m.model || platform),
        hasSearch: false,
        hasFile: Boolean(m.files?.length),
      });
    }
  } else if (Array.isArray(chatObj.messages)) {
    return parseGenericSession({ ...item, messages: chatObj.messages }, idx, platform);
  }

  return {
    id: String(item.id || `owui-${idx}`),
    title: String(item.title || chatObj.title || "未命名对话").trim(),
    platform,
    createdAt: sessionCreated,
    updatedAt: parseTimestamp(item.updated_at) || sessionCreated,
    regenerateCount,
    messages,
  };
}

function parseGenericSession(item, idx, platform = "generic") {
  const rawMsgs = Array.isArray(item.messages)
    ? item.messages
    : Array.isArray(item.items)
    ? item.items
    : Array.isArray(item.dialogues)
    ? item.dialogues
    : [];
  const sessionCreated = parseTimestamp(item.created_at || item.create_time || item.inserted_at || item.timestamp || item.date);
  const messages = [];

  for (const m of rawMsgs) {
    if (!m || typeof m !== "object") continue;

    // 兼容问答成对结构：{ prompt / question, response / answer, reasoning / think }
    if (("prompt" in m || "question" in m || "input" in m) && ("response" in m || "answer" in m || "output" in m)) {
      const ts = parseTimestamp(m.timestamp || m.created_at || m.create_time || m.time || m.date) || sessionCreated;
      const q = String(m.prompt ?? m.question ?? m.input ?? "").trim();
      const aRaw = extractTextFromAnyContent(m.response ?? m.answer ?? m.output);
      const th = [String(m.reasoning_content || m.thinking || m.think || "").trim(), aRaw.thinkText].filter(Boolean).join("\n");
      if (q) {
        messages.push({ role: "user", text: q, thinkText: "", timestamp: ts, model: String(m.model || platform), hasSearch: false, hasFile: false });
      }
      if (aRaw.text || th) {
        messages.push({ role: "assistant", text: aRaw.text, thinkText: th, timestamp: ts, model: String(m.model || platform), hasSearch: false, hasFile: false });
      }
      continue;
    }

    // 兼容 Cherry Studio / LobeChat blocks 结构
    if (Array.isArray(m.blocks) && m.blocks.length) {
      const role = normalizeRole(m.role || m.sender) || "assistant";
      const ex = extractTextFromAnyContent(m.blocks);
      if (ex.text || ex.thinkText) {
        messages.push({
          role,
          text: ex.text,
          thinkText: ex.thinkText,
          timestamp: parseTimestamp(m.createdAt || m.created_at || m.timestamp) || sessionCreated,
          model: String(m.model?.id || m.model || platform),
          hasSearch: false,
          hasFile: false,
        });
      }
      continue;
    }

    const role = normalizeRole(m.role || m.sender || m.author?.role || m.author || m.from);
    if (!role) continue;
    const ex = extractTextFromAnyContent(m.content ?? m.text ?? m.message ?? m.value);
    const thinkExtra = String(m.reasoning_content || m.thinking || m.think || m.thought || "").trim();
    const thinkText = [thinkExtra, ex.thinkText].filter(Boolean).join("\n");
    if (!ex.text && !thinkText) continue;

    messages.push({
      role,
      text: ex.text,
      thinkText,
      timestamp: parseTimestamp(m.timestamp || m.created_at || m.createdAt || m.create_time || m.inserted_at || m.time || m.date) || sessionCreated,
      model: String(m.model || platform),
      hasSearch: false,
      hasFile: Boolean(m.files?.length || m.attachments?.length),
    });
  }

  return {
    id: String(item.id || item.uuid || `gen-${idx}`),
    title: String(item.title || item.name || "未命名对话").trim(),
    platform,
    createdAt: sessionCreated,
    updatedAt: parseTimestamp(item.updated_at || item.update_time) || sessionCreated,
    regenerateCount: Number(item.regenerateCount || 0),
    messages,
  };
}

// ======================================================
// Markdown / TXT / CSV / HTML / JSONL 全格式文本解析器
// ======================================================

function guessPlatformFromText(text, sourceName = "") {
  const sample = `${sourceName}\n${text.slice(0, 2000)}`.toLowerCase();
  if (sample.includes("deepseek")) return "deepseek";
  if (sample.includes("chatgpt") || sample.includes("openai")) return "chatgpt";
  if (sample.includes("claude") || sample.includes("anthropic")) return "claude";
  if (sample.includes("gemini")) return "gemini";
  if (sample.includes("glm") || sample.includes("智谱")) return "glm";
  if (sample.includes("kimi")) return "kimi";
  if (sample.includes("doubao") || sample.includes("豆包")) return "doubao";
  if (sample.includes("qwen") || sample.includes("通义") || sample.includes("千问")) return "qwen";
  return "generic";
}

function guessTimestampFromFilename(name = "") {
  const m = String(name).match(/(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})(?:[-_ T]?(\d{2})[-_:]?(\d{2}))?/);
  if (!m) return null;
  const [, y, mo, d, h = "12", mi = "00"] = m;
  if (Number(mo) < 1 || Number(mo) > 12 || Number(d) < 1 || Number(d) > 31) return null;
  return parseTimestamp(`${y}-${mo}-${d} ${h}:${mi}:00`);
}

/**
 * 解析 Markdown / TXT 导出的聊天记录（兼容 DeepSeek/ChatGPT/Claude/Kimi/豆包 插件导出与手工复制粘贴）
 */
export function parseMarkdownOrText(rawText, sourceName = "粘贴的对话") {
  const text = String(rawText || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const platform = guessPlatformFromText(text, sourceName);
  const fileTs = guessTimestampFromFilename(sourceName);

  // 检测标题（第一个 # 标题或文件名）
  const titleMatch = text.match(/^#\s+(.+)$/m);
  const baseTitle = titleMatch ? titleMatch[1].trim() : sourceName.replace(/\.(md|markdown|txt|html|htm)$/i, "") || "导入的对话";

  // 匹配常见角色行：
  // ## User / ### Assistant / **User**: / **DeepSeek** (2026-03-14 03:22): / User: / 用户：/ 我：/ Q: / A:
  const ROLE_LINE_RE =
    /^(?:#{1,6}\s*|\*{1,2}|\[)?\s*(User|You|Human|Me|用户|我|提问|问|Q|Assistant|DeepSeek(?:-R1|-V3)?|ChatGPT|GPT(?:-\d\w*)?|Claude|Kimi|豆包|通义千问|元宝|AI|Bot|Model|助手|回答|答|A)\s*(?:\*{1,2}|\])?\s*(?:\(([^)\n]{6,32})\)|\[([^\]\n]{6,32})\])?\s*[:：]?\s*(.*)$/i;

  const lines = text.split("\n");
  const messages = [];
  let curRole = null;
  let curTs = fileTs;
  let curBuf = [];
  let pendingTs = fileTs;

  function flush() {
    if (!curRole) return;
    const rawBody = curBuf.join("\n").trim();
    curBuf = [];
    if (!rawBody) return;

    // 分离 <think> 或 Markdown 引用块 `> 思考过程`
    let { text: body, thinkText } = splitInlineThink(rawBody);
    if (!thinkText && curRole === "assistant") {
      const thinkBlockMatch = body.match(/^(?:>\s*(?:思考过程|深度思考|Thought|Thinking)[\s\S]*?(?:\n\n|$))/i);
      if (thinkBlockMatch) {
        thinkText = thinkBlockMatch[0].replace(/^>\s?/gm, "").trim();
        body = body.slice(thinkBlockMatch[0].length).trim();
      }
    }
    if (!body && !thinkText) return;

    messages.push({
      role: curRole,
      text: body,
      thinkText,
      timestamp: curTs || pendingTs,
      model: platform,
      hasSearch: false,
      hasFile: false,
    });
  }

  for (const line of lines) {
    const trimmed = line.trim();

    // 捕获独立的时间戳行（如 `2026-03-14 03:22:10` 或 `Date: 2026-03-14 03:22`）
    const tsOnly = trimmed.match(/^(?:(?:Date|Time|时间|日期)\s*[:：]\s*)?(\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)$/i);
    if (tsOnly) {
      const parsedTs = parseTimestamp(tsOnly[1]);
      if (parsedTs) {
        pendingTs = parsedTs;
        if (!curBuf.length) curTs = parsedTs;
        continue;
      }
    }

    const m = trimmed.match(ROLE_LINE_RE);
    // 防止普通句子以 Q/A/我 开头误判：单字中文/字母必须带冒号或标题/加粗格式
    let isRoleHeader = false;
    if (m) {
      const rawTag = m[1];
      const hasExplicitDelimiter =
        /^#{1,6}\s/.test(trimmed) ||
        /^\*{1,2}[^*]+\*{1,2}/.test(trimmed) ||
        /^\[[^\]]+\]/.test(trimmed) ||
        /[:：]/.test(trimmed) ||
        trimmed.toLowerCase() === rawTag.toLowerCase();
      if (hasExplicitDelimiter) {
        isRoleHeader = true;
      }
    }

    if (isRoleHeader) {
      flush();
      curRole = normalizeRole(m[1]) || "assistant";
      const inlineTs = parseTimestamp(m[2] || m[3]);
      curTs = inlineTs || pendingTs;
      if (m[4] && m[4].trim()) {
        curBuf.push(m[4].trim());
      }
      continue;
    }

    if (curRole) {
      curBuf.push(line);
    }
  }
  flush();

  if (!messages.length) {
    throw new Error(`未能从「${sourceName}」识别出对话角色（如 User/Assistant、用户/DeepSeek、问/答）。`);
  }

  return {
    id: `md-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: baseTitle,
    platform,
    createdAt: messages[0]?.timestamp || fileTs,
    updatedAt: messages[messages.length - 1]?.timestamp || fileTs,
    regenerateCount: 0,
    messages,
  };
}

/**
 * 解析 CSV（支持 RFC 4180 引号与多行单元格）
 */
export function parseCsvText(rawText, sourceName = "CSV对话记录") {
  const text = String(rawText || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    if (row.some((c) => c.trim())) rows.push(row);
  }

  if (rows.length < 2) {
    throw new Error(`CSV 文件「${sourceName}」没有足够的数据行。`);
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const findCol = (pats) => headers.findIndex((h) => pats.some((p) => h === p || h.includes(p)));

  const colRole = findCol(["role", "sender", "author", "from", "角色"]);
  const colContent = findCol(["content", "message", "text", "body", "内容"]);
  const colPrompt = findCol(["prompt", "question", "input", "提问"]);
  const colResp = findCol(["response", "answer", "output", "回复", "回答"]);
  const colThink = findCol(["think", "reason", "思考"]);
  const colTime = findCol(["time", "date", "created", "inserted", "时间", "日期"]);
  const colTitle = findCol(["title", "session", "conversation", "topic", "标题", "会话"]);

  const bySession = new Map();
  const platform = guessPlatformFromText(text.slice(0, 1500), sourceName);

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const title = colTitle >= 0 && cols[colTitle]?.trim() ? cols[colTitle].trim() : sourceName.replace(/\.csv$/i, "");
    const ts = colTime >= 0 ? parseTimestamp(cols[colTime]) : null;
    if (!bySession.has(title)) {
      bySession.set(title, { title, platform, createdAt: ts, updatedAt: ts, regenerateCount: 0, messages: [] });
    }
    const sess = bySession.get(title);
    if (ts && (!sess.createdAt || ts < sess.createdAt)) sess.createdAt = ts;
    if (ts && (!sess.updatedAt || ts > sess.updatedAt)) sess.updatedAt = ts;

    if (colPrompt >= 0 && colResp >= 0) {
      const q = (cols[colPrompt] || "").trim();
      const a = splitInlineThink(cols[colResp] || "");
      const th = [colThink >= 0 ? (cols[colThink] || "").trim() : "", a.thinkText].filter(Boolean).join("\n");
      if (q) sess.messages.push({ role: "user", text: q, thinkText: "", timestamp: ts, model: platform, hasSearch: false, hasFile: false });
      if (a.text || th) sess.messages.push({ role: "assistant", text: a.text, thinkText: th, timestamp: ts, model: platform, hasSearch: false, hasFile: false });
    } else if (colContent >= 0) {
      const role = colRole >= 0 ? normalizeRole(cols[colRole]) || "user" : r % 2 === 1 ? "user" : "assistant";
      const sp = splitInlineThink(cols[colContent] || "");
      const th = [colThink >= 0 ? (cols[colThink] || "").trim() : "", sp.thinkText].filter(Boolean).join("\n");
      if (sp.text || th) {
        sess.messages.push({ role, text: sp.text, thinkText: th, timestamp: ts, model: platform, hasSearch: false, hasFile: false });
      }
    }
  }

  const sessions = Array.from(bySession.values()).filter((s) => s.messages.length > 0);
  if (!sessions.length) {
    throw new Error(`未能从 CSV「${sourceName}」识别出对话列（需包含 role/content 或 prompt/response）。`);
  }
  return sessions;
}

/**
 * 解析 HTML（优先抽 ChatGPT chat.html 的 jsonData，其次剥离标签按对话文本解析）
 */
export function parseHtmlText(rawHtml, sourceName = "HTML对话") {
  const html = String(rawHtml || "").replace(/^\uFEFF/, "");

  // 1. ChatGPT 官方导出包里的 chat.html 含 `var jsonData = [...]`
  const m = html.match(/var\s+jsonData\s*=\s*(\[[\s\S]*?\])\s*;\s*(?:var|function|<\/script>)/);
  if (m) {
    try {
      const data = JSON.parse(m[1]);
      return { kind: "json", data };
    } catch {
      // 回退文本解析
    }
  }

  // 2. 剥离 style/script 标签后转纯文本
  const stripped = html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|br|tr|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');

  return { kind: "session", session: parseMarkdownOrText(stripped, sourceName) };
}

/**
 * 统一解析单个文本文件（自动识别 JSON / JSONL / HTML / CSV / Markdown / TXT）
 */
export function parseTextDocument(rawText, sourceName = "导入数据", extHint = "") {
  const cleaned = String(rawText || "").replace(/^\uFEFF/, "").trim();
  if (!cleaned) {
    throw new Error(`文件「${sourceName}」为空`);
  }
  const ext = (extHint || sourceName.split(".").pop() || "").toLowerCase();

  // 1. 尝试 JSON（后缀为 json 或首字符为 { / [）
  if (ext === "json" || cleaned.startsWith("{") || cleaned.startsWith("[")) {
    try {
      const obj = JSON.parse(cleaned);
      return { type: "json", data: obj, sourceName };
    } catch {
      // 如果不是完整 JSON，尝试 JSONL（每行一个 JSON）
      const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length >= 1 && lines[0].startsWith("{")) {
        const items = [];
        for (const l of lines) {
          try {
            items.push(JSON.parse(l));
          } catch {}
        }
        if (items.length) return { type: "json", data: items, sourceName };
      }
      if (ext === "json") {
        throw new Error(`JSON 文件「${sourceName}」格式损坏，无法解析。`);
      }
    }
  }

  // 2. JSONL / NDJSON
  if (ext === "jsonl" || ext === "ndjson") {
    const items = cleaned
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => JSON.parse(l));
    return { type: "json", data: items, sourceName };
  }

  // 3. HTML
  if (ext === "html" || ext === "htm" || /^<!doctype html|^<html/i.test(cleaned)) {
    const res = parseHtmlText(cleaned, sourceName);
    if (res.kind === "json") return { type: "json", data: res.data, sourceName };
    return { type: "sessions", sessions: [res.session], sourceName };
  }

  // 4. CSV
  if (ext === "csv") {
    return { type: "sessions", sessions: parseCsvText(cleaned, sourceName), sourceName };
  }

  // 5. Markdown / TXT / 粘贴对话
  return { type: "sessions", sessions: [parseMarkdownOrText(cleaned, sourceName)], sourceName };
}

const PLATFORM_NAMES = {
  deepseek: "DeepSeek",
  chatgpt: "ChatGPT",
  claude: "Claude",
  gemini: "Gemini",
  glm: "GLM",
  kimi: "Kimi",
  doubao: "豆包",
  qwen: "Qwen",
  openwebui: "OpenWebUI",
  mixed: "多平台 AI",
  generic: "AI 助手",
};

/**
 * 汇总解析多个文档（支持同时混合 JSON + ZIP 内多文件 + MD + TXT + CSV + HTML！）
 */
export function parseMixedDocuments(docs) {
  const sessions = [];
  const platformsSeen = new Set();

  for (const doc of docs) {
    if (doc.type === "sessions") {
      for (const s of doc.sessions) {
        if (s.messages?.length) {
          sessions.push({ ...s, id: s.id || `doc-${sessions.length}` });
          platformsSeen.add(s.platform || "generic");
        }
      }
    } else if (doc.type === "json") {
      const items = normalizeRoot(doc.data, doc.sourceName || "");
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item || typeof item !== "object") continue;
        const plat = detectSessionPlatform(item, doc.sourceName || "");
        let parsed;
        if (plat === "deepseek") parsed = parseDeepSeekSession(item, sessions.length);
        else if (plat === "chatgpt") parsed = parseChatGptSession(item, sessions.length);
        else if (plat === "claude") parsed = parseClaudeSession(item, sessions.length);
        else if (plat === "openwebui") parsed = parseOpenWebUiSession(item, sessions.length, plat);
        else parsed = parseGenericSession(item, sessions.length, plat);

        if (parsed.messages.length > 0) {
          sessions.push(parsed);
          platformsSeen.add(parsed.platform);
        }
      }
    }
  }

  if (!sessions.length) {
    throw new Error("解析完成，但没有找到有效的对话消息。请确认导出文件包含历史记录。");
  }

  const platform = platformsSeen.size > 1 ? "mixed" : Array.from(platformsSeen)[0] || "generic";
  const platformLabel =
    platform === "mixed"
      ? Array.from(platformsSeen)
          .map((p) => PLATFORM_NAMES[p] || p)
          .join(" + ")
      : PLATFORM_NAMES[platform] || "AI 助手";

  return {
    platform,
    platformLabel,
    platforms: Array.from(platformsSeen),
    sessions,
  };
}

/**
 * 兼容旧入口：直接传 JSON 对象/数组（或多源数组）
 */
export function parseExportData(rawList) {
  const inputs = Array.isArray(rawList) && rawList._multiSource ? rawList : [rawList];
  return parseMixedDocuments(inputs.map((data, i) => ({ type: "json", data, sourceName: `source-${i}` })));
}
