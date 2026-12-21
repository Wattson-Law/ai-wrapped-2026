/**
 * 零依赖浏览器端 ZIP 解压器（支持 Store=0 与 Deflate=8）
 * 升级版：同时提取压缩包内的 .json、.md、.txt、.csv、.html 对话文件（兼容官方导出包与插件批量导出的多文件压缩包）
 * 利用现代浏览器原生 DecompressionStream('deflate-raw')，纯本地运行，绝不上传任何文件。
 */

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;

const IGNORED_JSON_RE =
  /(^|\/)(user|users|projects|shared_conversations|message_feedback|model_comparisons|memories|settings|metadata|manifest|package)\.json$/i;

function readUint16(view, offset) {
  return view.getUint16(offset, true);
}

function readUint32(view, offset) {
  return view.getUint32(offset, true);
}

async function inflateRaw(compressedBytes) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("当前浏览器不支持原生 ZIP 解压，请先解压出对话文件（.json / .md / .txt）后直接拖入。");
  }
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  writer.write(compressedBytes);
  writer.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

/**
 * 从 ArrayBuffer 解析 ZIP 文件条目清单
 */
export function listZipEntries(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const minOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (readUint32(view, i) === EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("不是有效的 ZIP 压缩包");
  }

  const cdCount = readUint16(view, eocdOffset + 10);
  const cdOffset = readUint32(view, eocdOffset + 16);

  const decoder = new TextDecoder("utf-8");
  const entries = [];
  let ptr = cdOffset;

  for (let i = 0; i < cdCount; i++) {
    if (ptr + 46 > bytes.length || readUint32(view, ptr) !== CD_SIG) {
      break;
    }
    const method = readUint16(view, ptr + 10);
    const compressedSize = readUint32(view, ptr + 20);
    const uncompressedSize = readUint32(view, ptr + 24);
    const nameLen = readUint16(view, ptr + 28);
    const extraLen = readUint16(view, ptr + 30);
    const commentLen = readUint16(view, ptr + 32);
    const localHeaderOffset = readUint32(view, ptr + 42);

    const nameBytes = bytes.subarray(ptr + 46, ptr + 46 + nameLen);
    const name = decoder.decode(nameBytes);

    entries.push({
      name,
      method,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });

    ptr += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

/**
 * 读取指定 ZIP 条目为 UTF-8 文本（自动剥离 UTF-8 BOM）
 */
export async function extractZipEntryText(buffer, entry) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const off = entry.localHeaderOffset;
  if (readUint32(view, off) !== LOCAL_SIG) {
    throw new Error(`ZIP 条目损坏: ${entry.name}`);
  }
  const localNameLen = readUint16(view, off + 26);
  const localExtraLen = readUint16(view, off + 28);
  const dataStart = off + 30 + localNameLen + localExtraLen;
  const compressed = bytes.subarray(dataStart, dataStart + entry.compressedSize);

  let raw;
  if (entry.method === 0) {
    raw = compressed;
  } else if (entry.method === 8) {
    raw = await inflateRaw(compressed);
  } else {
    throw new Error(`不支持的 ZIP 压缩方式 (${entry.method})，请先手动解压出文件再上传`);
  }

  return new TextDecoder("utf-8").decode(raw).replace(/^\uFEFF/, "");
}

/**
 * 通用提取：从 ZIP 压缩包里抽取出所有可用的对话文件（JSON / MD / TXT / CSV / HTML）
 * 返回：Array<{ name: string, ext: string, text: string }>
 */
export async function extractFilesFromZip(buffer) {
  const entries = listZipEntries(buffer).filter(
    (e) =>
      !e.name.endsWith("/") &&
      !e.name.includes("__MACOSX") &&
      !e.name.split("/").pop().startsWith(".")
  );

  if (!entries.length) {
    throw new Error("压缩包为空，请确认导出文件是否正确。");
  }

  const jsonEntries = entries.filter((e) => /\.json$/i.test(e.name));
  // 1. 若存在主文件 conversations.json（DeepSeek / ChatGPT / Claude 标准包），优先提取它，避免同时把 chat.html 重复算一遍
  const primaryJson = jsonEntries.find((e) => /(^|\/)conversations\.json$/i.test(e.name));
  if (primaryJson) {
    const text = await extractZipEntryText(buffer, primaryJson);
    return [{ name: primaryJson.name, ext: "json", text }];
  }

  // 2. 其他候选对话文件（.json 排除元信息文件 + .jsonl + .md + .txt + .csv + .html）
  const usefulJson = jsonEntries.filter((e) => !IGNORED_JSON_RE.test(e.name));
  const otherTextEntries = entries.filter((e) => /\.(jsonl|ndjson|md|markdown|txt|csv|html|htm)$/i.test(e.name));

  // 如果存在有意义的 json（如 chat_sessions/*.json），优先只读 json 避免把同包自带的 html/readme 混入
  const chosen = usefulJson.length
    ? usefulJson
    : otherTextEntries.length
    ? otherTextEntries
    : jsonEntries;

  if (!chosen.length) {
    throw new Error("压缩包内未找到可识别的对话文件（支持 .json / .jsonl / .md / .txt / .csv / .html）。");
  }

  const results = [];
  for (const entry of chosen) {
    try {
      const text = await extractZipEntryText(buffer, entry);
      if (text && text.trim()) {
        const ext = (entry.name.split(".").pop() || "").toLowerCase();
        results.push({ name: entry.name, ext, text });
      }
    } catch {
      // 单条损坏跳过，不阻断整个压缩包
    }
  }

  if (!results.length) {
    throw new Error("未能从压缩包中读取出有效的对话文本，请先手动解压后再拖入。");
  }
  return results;
}

/**
 * 兼容旧 API：从 ZIP 提取解析后的对话 JSON
 */
export async function extractConversationsFromZip(buffer) {
  const files = await extractFilesFromZip(buffer);
  const jsonFiles = files.filter((f) => f.ext === "json");
  if (jsonFiles.length === 1) {
    return { filename: jsonFiles[0].name, data: JSON.parse(jsonFiles[0].text) };
  }
  if (jsonFiles.length > 1) {
    const merged = [];
    for (const f of jsonFiles) {
      try {
        const parsed = JSON.parse(f.text);
        if (Array.isArray(parsed)) merged.push(...parsed);
        else if (parsed && typeof parsed === "object") merged.push(parsed);
      } catch {}
    }
    return { filename: `${jsonFiles.length} 个 JSON 文件`, data: merged };
  }
  throw new Error("压缩包中未包含 JSON 文件，请改用全格式解析入口。");
}
