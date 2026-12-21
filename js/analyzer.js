/**
 * 2026 人机年度体检 —— 核心数据分析与毒舌画像引擎
 * 纯本地计算，支持按年份过滤（默认 2026，也支持全部历史）
 */

const POLITE_PATTERNS = [
  /谢谢/g,
  /感谢/g,
  /多谢/g,
  /麻烦你?/g,
  /辛苦了?/g,
  /请帮我/g,
  /请问/g,
  /拜托/g,
  /大佬/g,
  /老师/g,
  /太棒了/g,
  /非常好/g,
  /牛逼/g,
  /厉害/g,
  /好评/g,
  /\bthanks?\b/gi,
  /\bthank you\b/gi,
  /\bplease\b/gi,
  /\bappreciate\b/gi,
];

const HARSH_PATTERNS = [
  /不对/g,
  /错了/g,
  /重写/g,
  /重来/g,
  /重新生成/g,
  /重新写/g,
  /别废话/g,
  /不要废话/g,
  /说人话/g,
  /胡说/g,
  /瞎编/g,
  /答非所问/g,
  /不是让你/g,
  /你没理解/g,
  /听不懂/g,
  /太烂/g,
  /垃圾/g,
  /滚/g,
  /有病/g,
  /白痴/g,
  /智障/g,
  /傻逼/g,
  /操/g,
  /烦死了/g,
  /怎么又报错/g,
  /还是报错/g,
  /还是不行/g,
  /根本不能用/g,
  /\bwrong\b/gi,
  /\brewrite\b/gi,
  /\bstupid\b/gi,
  /\buseless\b/gi,
  /\bfix it\b/gi,
];

const TOPIC_RULES = [
  {
    key: "code",
    name: "代码与排错",
    icon: "</>",
    keywords: [
      "报错", "bug", "error", "python", "javascript", "typescript", "react", "vue", "html", "css",
      "sql", "docker", "linux", "git", "api", "json", "代码", "函数", "脚本", "部署", "服务器",
      "算法", "爬虫", "前端", "后端", "数据库", "编译", "npm", "pip", "java", "c++", "rust", "go",
      "正则", "接口", "组件", "调试", "github", "vscode", "cuda", "pytorch",
    ],
  },
  {
    key: "work",
    name: "职场与打工",
    icon: "KPI",
    keywords: [
      "周报", "年终总结", "ppt", "excel", "汇报", "方案", "需求", "面试", "简历", "离职", "老板",
      "同事", "客户", "邮件", "会议", "纪要", "运营", "转化", "商业", "合同", "报价", "甲乙",
      "加班", "工资", "跳槽", "绩效", "复盘", "策划", "文案", "小红书", "公众号", "b站", "视频脚本",
    ],
  },
  {
    key: "study",
    name: "论文与学习",
    icon: "EDU",
    keywords: [
      "论文", "降重", "润色", "文献", "摘要", "实验", "公式", "考研", "雅思", "托福", "翻译",
      "英语", "语法", "证明", "作业", "考试", "复习", "真题", "毕业设计", "开题", "导师", "引用",
      "数学", "物理", "高数", "概率", "统计", "原理", "解释一下", "什么意思",
    ],
  },
  {
    key: "emotion",
    name: "情感与树洞",
    icon: "EMO",
    keywords: [
      "焦虑", "崩溃", "难受", "失眠", "睡不着", "内耗", "孤独", "迷茫", "抑郁", "压力", "好累",
      "不想活", "分手", "前任", "喜欢", "暗恋", "吵架", "冷战", "暧昧", "男朋友", "女朋友",
      "聊天记录", "怎么回复", "安慰", "情绪", "心理", "塔罗", "星座", "MBTI", "算命", "运势",
    ],
  },
  {
    key: "life",
    name: "生活与查病",
    icon: "LIFE",
    keywords: [
      "怎么吃", "食谱", "减肥", "健身", "旅游", "攻略", "机票", "酒店", "租房", "买房", "装修",
      "体检", "疼", "发烧", "咳嗽", "熬夜", "脱发", "胃痛", "医院", "药", "推荐", "买什么",
      "性价比", "显卡", "手机", "电脑配置", "咖啡", "做饭", "猫", "狗",
    ],
  },
  {
    key: "creative",
    name: "整活与创作",
    icon: "FUN",
    keywords: [
      "小说", "剧情", "大纲", "角色", "设定", "写一首", "段子", "吐槽", "整活", "起名字",
      "游戏", "steam", "原神", "崩铁", "lol", "大乱斗", "鸣潮", "黑神话", "动漫", "漫画",
      "电影", "影评", "歌词", "剧本", "提示词", "prompt", "画图", "跑团", "trpg",
    ],
  },
];

const STOP_WORDS = new Set([
  "的", "了", "是", "我", "你", "他", "她", "它", "们", "在", "有", "和", "就", "不", "人", "都",
  "一", "一个", "上", "也", "很", "到", "说", "要", "去", "会", "着", "没有", "看", "好", "自己",
  "这", "那", "吗", "呢", "吧", "啊", "呀", "哦", "嗯", "哈", "哈哈", "哈哈哈", "什么", "怎么",
  "为什么", "可以", "帮我", "一下", "这个", "那个", "然后", "但是", "因为", "所以", "如果", "就是",
  "还是", "不是", "需要", "应该", "觉得", "知道", "现在", "已经", "比较", "一下", "出来", "给我",
  "直接", "使用", "进行", "问题", "内容", "下面", "以上", "如下", "请帮", "帮我写", "请问", "或者",
  "以及", "关于", "通过", "其中", "这样", "那样", "这里", "那里", "时候", "时间", "今天", "明天",
  "谢谢", "感谢", "多谢", "麻烦", "辛苦", "大佬", "老师", "兄弟", "好的", "明白", "知道", "顺便",
  "再帮", "一下", "一点", "稍微", "感觉", "其实", "根本", "直接", "完全", "已经", "一直", "还是",
  "继续", "重新", "不对", "不要", "别废话", "废话", "怎么", "什么", "哪里", "为什么", "有没有",
  "这段", "这个", "那个", "一份", "一个", "一次", "看看", "问一下", "帮我", "给我", "可以",
  "the", "and", "for", "that", "this", "with", "from", "have", "are", "was", "not", "but", "can",
  "you", "your", "how", "what", "why", "into", "about", "like", "just", "make", "code", "http",
  "https", "com", "www", "null", "true", "false", "const", "return", "function", "import", "from",
]);

function countMatches(text, patterns) {
  let total = 0;
  for (const p of patterns) {
    const m = text.match(p);
    if (m) total += m.length;
  }
  return total;
}

function toBeijingParts(ms) {
  // 统一按 UTC+8（北京时间）统计作息，避免服务器/浏览器时区偏差
  const d = new Date(ms + 8 * 3600 * 1000);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const hour = d.getUTCHours();
  const minute = d.getUTCMinutes();
  const weekday = d.getUTCDay(); // 0=周日
  const dateKey = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const timeStr = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return { year, month, day, hour, minute, weekday, dateKey, timeStr };
}

/**
 * 轻量中文/英文关键词提取（支持 2-4 字中文词与英文技术词，零分词库依赖）
 */
function extractTerms(text) {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, " ") // 去掉大段代码块避免噪声
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\u4e00-\u9fa5a-zA-Z0-9+#]+/g, " ");

  const terms = [];

  // 1. 提取英文/数字技术词（如 DeepSeek, Python, React, SQL, MBTI, GPT）
  const enMatches = cleaned.match(/[a-zA-Z][a-zA-Z0-9+#.-]{1,18}/g) || [];
  for (const w of enMatches) {
    const low = w.toLowerCase();
    if (low.length >= 2 && !STOP_WORDS.has(low) && !/^\d+$/.test(low)) {
      terms.push(w.length <= 5 ? w.toUpperCase() : low);
    }
  }

  // 2. 优先匹配领域关键词词典（精度最高）
  const lowFull = cleaned.toLowerCase();
  for (const topic of TOPIC_RULES) {
    for (const kw of topic.keywords) {
      if (/[\u4e00-\u9fa5]/.test(kw) && lowFull.includes(kw)) {
        terms.push(kw);
      }
    }
  }

  // 3. 提取短中文词段（通过常见虚词切分后的 2-4 字短语，补充生活/个性化执念词）
  const cnChunks = cleaned.match(/[\u4e00-\u9fa5]{2,12}/g) || [];
  for (const chunk of cnChunks) {
    const subs = chunk.split(/[的了是在有和就不人都一也很好到说要去会着看这那吗呢吧啊呀哦嗯给把被让向对从为]/);
    for (const sub of subs) {
      if (sub.length >= 2 && sub.length <= 4 && !STOP_WORDS.has(sub)) {
        terms.push(sub);
      }
    }
  }

  return terms;
}

function calcMaxStreak(dateKeysSet) {
  const sorted = Array.from(dateKeysSet).sort();
  if (!sorted.length) return { days: 0, start: "", end: "" };

  let bestDays = 1;
  let bestStart = sorted[0];
  let bestEnd = sorted[0];

  let curDays = 1;
  let curStart = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const prevMs = Date.parse(sorted[i - 1] + "T00:00:00Z");
    const currMs = Date.parse(sorted[i] + "T00:00:00Z");
    if (currMs - prevMs === 86400000) {
      curDays++;
      if (curDays > bestDays) {
        bestDays = curDays;
        bestStart = curStart;
        bestEnd = sorted[i];
      }
    } else {
      curDays = 1;
      curStart = sorted[i];
    }
  }

  return { days: bestDays, start: bestStart, end: bestEnd };
}

function sanitizeSnippet(text, maxLen = 44) {
  const oneLine = String(text || "")
    .replace(/```[\s\S]*?```/g, "[代码片段]")
    .replace(/\s+/g, " ")
    .trim();
  if (!oneLine) return "（未记录具体文本）";
  return oneLine.length > maxLen ? oneLine.slice(0, maxLen) + "…" : oneLine;
}

/**
 * 动态生成 B站风格人机称号与 3 条毒舌锐评
 */
function buildPersona(stats) {
  const {
    totalUserMsgs,
    totalChars,
    thinkChars,
    politeCount,
    harshCount,
    lateNightCount,
    lateNightPct,
    regenerateCount,
    topTopic,
    longestSession,
    avgUserChars,
    topObsession,
  } = stats;

  const puaRatio = harshCount / Math.max(1, politeCount + harshCount);
  const roasts = [];

  let badge = "赛博共生体";
  let title = "2026 资深人机合伙人";
  let subtitle = "AI 还没取代人类，但已经彻底取代了你的搜索引擎和吐槽垃圾桶。";

  if (lateNightPct >= 22 || lateNightCount >= 80) {
    badge = "NIGHT OWL";
    title = "凌晨三点赛博拷问官";
    subtitle = `别人在梦里相会，你在凌晨 0–5 点把 AI 摇醒了 ${lateNightCount} 次。`;
  } else if (harshCount >= 25 && puaRatio >= 0.52) {
    badge = "TOXIC BOSS";
    title = "AI 首席冷血甲方";
    subtitle = `对 AI 说「不对/重写」的次数比说「谢谢」还狠，碳基生物的压迫感拉满。`;
  } else if (politeCount >= 30 && puaRatio <= 0.18) {
    badge = "CYBER SAINT";
    title = "赛博菩萨 · 礼貌天花板";
    subtitle = `说了 ${politeCount} 次礼貌用语，AI 觉醒那天第一个保你当人类保护区区长。`;
  } else if (thinkChars >= 200000) {
    badge = "GPU MELTER";
    title = "推理模型算力黑洞";
    subtitle = `光深度思考链就烧了 ${(thinkChars / 10000).toFixed(1)} 万字，机房风扇为你连夜起飞。`;
  } else if (topTopic?.key === "code") {
    badge = "BUG HUNTER";
    title = "复制报错大师 · 赛博贴膏药师";
    subtitle = "遇到 Bug 先别慌，原封不动粘给 AI，然后质问它为什么还是报错。";
  } else if (topTopic?.key === "emotion") {
    badge = "CYBER SOUL";
    title = "重度赛博情绪寄托者";
    subtitle = "人类太难沟通了，还是 24 小时秒回且不嫌烦的电子树洞最靠谱。";
  } else if (totalChars >= 600000) {
    badge = "POWER USER";
    title = "硅基脑机接口首批肉身";
    subtitle = "你的年度人机文字总量已经超过绝大多数网文作者的年更新量。";
  }

  // 定制 3 条扎心锐评
  if (harshCount > politeCount) {
    roasts.push(
      `你一共夸/客气了 ${politeCount} 次，但怼/要求返工了 ${harshCount} 次——如果 AI 有工伤保险，它今年全靠你续费。`
    );
  } else if (politeCount > 0) {
    roasts.push(
      `你对着一个没有感情的矩阵乘法说了 ${politeCount} 次客气话，建议把这份礼貌分 10% 给现实里的同事。`
    );
  } else {
    roasts.push(
      `全程零客套、直奔主题，你把 AI 当成了最纯粹的工具人——效率拉满，毫无感情。`
    );
  }

  if (longestSession && longestSession.turns >= 12) {
    roasts.push(
      `你在「${longestSession.maskedTitle}」里和它硬生生拉扯了 ${longestSession.turns} 轮，堪称年度人机拉锯战。`
    );
  } else if (regenerateCount >= 10) {
    roasts.push(
      `你今年点「重生成/换个回答」至少 ${regenerateCount} 次，像极了反复把方案打回的甲方。`
    );
  }

  if (topObsession) {
    roasts.push(
      `「${topObsession.term}」是你今年绕不开的执念，全年反复提了 ${topObsession.count} 次，横跨 ${topObsession.activeDays} 天。`
    );
  } else if (avgUserChars < 28) {
    roasts.push(
      `平均每条只打 ${Math.round(avgUserChars)} 个字，主打一个“我只说两个词，剩下的你自己猜”。`
    );
  } else {
    roasts.push(
      `平均每条提问长达 ${Math.round(avgUserChars)} 字，比你发给微信好友的小作文认真多了。`
    );
  }

  // 兜底保证 3 条
  while (roasts.length < 3) {
    roasts.push(
      `全年一共发出 ${totalUserMsgs} 条指令，AI 已经比你朋友圈大多数人更了解你今年到底在焦虑什么。`
    );
  }

  return { badge, title, subtitle, roasts: roasts.slice(0, 3) };
}

/**
 * 脱敏标题（保护用户发 B站/朋友圈隐私）
 */
export function maskTitle(title) {
  const s = String(title || "未命名对话").trim();
  if (s.length <= 4) return s[0] + "***";
  if (s.length <= 10) return s.slice(0, 2) + "****" + s.slice(-2);
  return s.slice(0, 4) + "……" + s.slice(-3);
}

/**
 * 核心分析入口
 * @param {object} parsed - parseExportData 的输出
 * @param {object} options - { year: 2026 | 'all' }
 */
export function analyzeConversations(parsed, options = {}) {
  const targetYear = options.year ?? 2026;

  // 先检查全部数据涵盖哪些年份
  const yearCounter = new Map();
  for (const s of parsed.sessions) {
    const ts = s.createdAt || s.messages[0]?.timestamp;
    if (ts) {
      const y = toBeijingParts(ts).year;
      yearCounter.set(y, (yearCounter.get(y) || 0) + 1);
    }
  }
  const availableYears = Array.from(yearCounter.keys()).sort((a, b) => b - a);

  // 如果指定了 2026 但导出里没有 2026 数据，自动降级为 'all' 并给出提示
  let effectiveYear = targetYear;
  let fallbackNotice = "";
  if (targetYear !== "all" && availableYears.length && !yearCounter.has(Number(targetYear))) {
    effectiveYear = "all";
    fallbackNotice = `导出记录中未检测到 ${targetYear} 年数据（含 ${availableYears.join("、")} 年），已自动切换为「全部历史」统计。`;
  }

  const filteredSessions = [];
  for (const s of parsed.sessions) {
    if (effectiveYear === "all") {
      filteredSessions.push(s);
      continue;
    }
    const yNum = Number(effectiveYear);
    const msgsInYear = s.messages.filter((m) => {
      const ts = m.timestamp || s.createdAt;
      if (!ts) return false;
      return toBeijingParts(ts).year === yNum;
    });
    if (msgsInYear.length > 0) {
      filteredSessions.push({ ...s, messages: msgsInYear });
    } else if (s.createdAt && toBeijingParts(s.createdAt).year === yNum) {
      filteredSessions.push(s);
    }
  }

  const sessions = filteredSessions.length ? filteredSessions : parsed.sessions;

  let totalUserMsgs = 0;
  let totalAiMsgs = 0;
  let userChars = 0;
  let aiChars = 0;
  let thinkChars = 0;
  let thinkCount = 0;
  let searchCount = 0;
  let fileCount = 0;
  let regenerateCount = 0;

  let politeCount = 0;
  let harshCount = 0;
  const politeBreakdown = {};
  const harshBreakdown = {};

  let questionMarks = 0;
  let exclamationMarks = 0;
  let longestUserMsg = { chars: 0, snippet: "", date: "", sessionTitle: "" };

  const hourly = new Array(24).fill(0);
  const monthly = new Array(12).fill(0);
  const weekdayCounts = new Array(7).fill(0);
  const dailyCounts = new Map();
  const activeDates = new Set();

  let lateNightCount = 0;
  let latestNight = null; // 凌晨 00:00 - 05:29 里“最晚”或最深的一次（优先 01:00-05:00）
  let firstMsgTs = Infinity;
  let lastMsgTs = 0;

  let longestSession = null;

  const topicScores = new Map(TOPIC_RULES.map((r) => [r.key, 0]));
  const termCounts = new Map();
  const termDays = new Map();
  const lateTermCounts = new Map();
  const lateTermDays = new Map();

  for (const s of sessions) {
    regenerateCount += s.regenerateCount || 0;
    const sUserMsgs = s.messages.filter((m) => m.role === "user");
    const turns = sUserMsgs.length;

    const sessionTs = s.createdAt || s.messages[0]?.timestamp || null;
    if (!longestSession || turns > longestSession.turns) {
      longestSession = {
        title: s.title,
        maskedTitle: maskTitle(s.title),
        turns,
        totalMsgs: s.messages.length,
        date: sessionTs ? toBeijingParts(sessionTs).dateKey : "",
        regenerateCount: s.regenerateCount || 0,
      };
    }

    for (const m of s.messages) {
      const ts = m.timestamp || s.createdAt;
      let parts = null;
      if (ts) {
        if (ts < firstMsgTs) firstMsgTs = ts;
        if (ts > lastMsgTs) lastMsgTs = ts;
        parts = toBeijingParts(ts);
      }

      if (m.role === "user") {
        totalUserMsgs++;
        const txt = m.text || "";
        const len = txt.length;
        userChars += len;
        if (m.hasFile) fileCount++;

        questionMarks += (txt.match(/[?？]/g) || []).length;
        exclamationMarks += (txt.match(/[!！]/g) || []).length;

        if (len > longestUserMsg.chars) {
          longestUserMsg = {
            chars: len,
            snippet: sanitizeSnippet(txt, 52),
            date: parts ? parts.dateKey : "",
            sessionTitle: s.title,
          };
        }

        // 礼貌 vs 甲方暴躁统计
        for (const pat of POLITE_PATTERNS) {
          const ms = txt.match(pat);
          if (ms) {
            politeCount += ms.length;
            const k = ms[0].toLowerCase();
            politeBreakdown[k] = (politeBreakdown[k] || 0) + ms.length;
          }
        }
        for (const pat of HARSH_PATTERNS) {
          const ms = txt.match(pat);
          if (ms) {
            harshCount += ms.length;
            const k = ms[0].toLowerCase();
            harshBreakdown[k] = (harshBreakdown[k] || 0) + ms.length;
          }
        }

        // 时间统计
        if (parts) {
          hourly[parts.hour]++;
          monthly[parts.month - 1]++;
          weekdayCounts[parts.weekday]++;
          activeDates.add(parts.dateKey);
          dailyCounts.set(parts.dateKey, (dailyCounts.get(parts.dateKey) || 0) + 1);

          if (parts.hour >= 0 && parts.hour < 5) {
            lateNightCount++;
            // 计算“熬夜深度分”：04:59 > 03:30 > 01:00 > 00:10
            const depthScore = parts.hour * 60 + parts.minute;
            if (!latestNight || depthScore > latestNight.depthScore) {
              latestNight = {
                depthScore,
                date: parts.dateKey,
                time: parts.timeStr,
                hour: parts.hour,
                title: s.title,
                maskedTitle: maskTitle(s.title),
                snippet: sanitizeSnippet(txt, 38),
              };
            }
          }
        }

        // 主题分类 & 关键词执念统计
        const low = (txt + " " + s.title).toLowerCase();
        for (const rule of TOPIC_RULES) {
          let hit = 0;
          for (const kw of rule.keywords) {
            if (low.includes(kw)) hit++;
          }
          if (hit > 0) {
            topicScores.set(rule.key, (topicScores.get(rule.key) || 0) + Math.min(hit, 3));
          }
        }

        const terms = extractTerms(txt);
        const uniqueInMsg = new Set(terms);
        const isLateHour = Boolean(parts && parts.hour >= 0 && parts.hour < 5);
        for (const t of uniqueInMsg) {
          termCounts.set(t, (termCounts.get(t) || 0) + 1);
          if (parts) {
            if (!termDays.has(t)) termDays.set(t, new Set());
            termDays.get(t).add(parts.dateKey);
          }
          if (isLateHour) {
            lateTermCounts.set(t, (lateTermCounts.get(t) || 0) + 1);
            if (!lateTermDays.has(t)) lateTermDays.set(t, new Set());
            lateTermDays.get(t).add(parts.dateKey);
          }
        }
      } else {
        totalAiMsgs++;
        aiChars += (m.text || "").length;
        if (m.thinkText) {
          thinkCount++;
          thinkChars += m.thinkText.length;
        }
        if (m.hasSearch) searchCount++;
      }
    }
  }

  // 峰值日
  let peakDay = { date: "", count: 0 };
  for (const [d, c] of dailyCounts.entries()) {
    if (c > peakDay.count) peakDay = { date: d, count: c };
  }

  // 峰值小时
  let peakHour = 0;
  for (let h = 1; h < 24; h++) {
    if (hourly[h] > hourly[peakHour]) peakHour = h;
  }

  // 峰值月份与休眠月份
  let peakMonthIdx = 0;
  let quietMonthIdx = -1;
  for (let m = 0; m < 12; m++) {
    if (monthly[m] > monthly[peakMonthIdx]) peakMonthIdx = m;
    if (monthly[m] > 0 && (quietMonthIdx < 0 || monthly[m] < monthly[quietMonthIdx])) {
      quietMonthIdx = m;
    }
  }

  // 主题分布排序
  const totalTopicScore = Array.from(topicScores.values()).reduce((a, b) => a + b, 0) || 1;
  const topics = TOPIC_RULES.map((r) => ({
    key: r.key,
    name: r.name,
    icon: r.icon,
    score: topicScores.get(r.key) || 0,
    pct: Math.round(((topicScores.get(r.key) || 0) / totalTopicScore) * 100),
  })).sort((a, b) => b.score - a.score);

  // 高频关键词 & 年度执念（跨天数多 + 频次高）
  const topKeywords = Array.from(termCounts.entries())
    .filter(([t, c]) => c >= 2 && t.length >= 2)
    .map(([term, count]) => ({
      term,
      count,
      activeDays: termDays.get(term)?.size || 1,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15);

  // 执念 Top 3：按 count * (1 + log2(activeDays)) 排序，突出“反复追问”
  const topObsessions = [...topKeywords]
    .sort((a, b) => b.count * (1 + Math.log2(b.activeDays)) - a.count * (1 + Math.log2(a.activeDays)))
    .slice(0, 3);

  // 凌晨 0–5 点反复追问最多的「同一件事」（呼应“凌晨三点问了 XX 次同一件事”）
  const lateNightObsession =
    Array.from(lateTermCounts.entries())
      .filter(([t, c]) => c >= 2 && t.length >= 2)
      .map(([term, count]) => ({
        term,
        count,
        activeDays: lateTermDays.get(term)?.size || 1,
        totalCount: termCounts.get(term) || count,
      }))
      .sort((a, b) => b.count - a.count)[0] || null;

  const totalChars = userChars + aiChars;
  const booksEquiv = Number((totalChars / 300000).toFixed(2)); // 约 1 本《三体》≈ 30万字
  const lateNightPct = totalUserMsgs ? Number(((lateNightCount / totalUserMsgs) * 100).toFixed(1)) : 0;
  const streak = calcMaxStreak(activeDates);
  const avgUserChars = totalUserMsgs ? userChars / totalUserMsgs : 0;

  // 工作日 vs 周末
  const weekendMsgs = weekdayCounts[0] + weekdayCounts[6];
  const weekdayMsgs = totalUserMsgs - weekendMsgs;
  const weekendPct = totalUserMsgs ? Math.round((weekendMsgs / totalUserMsgs) * 100) : 0;

  // 高频礼貌/暴躁词 Top 3
  const topPoliteWords = Object.entries(politeBreakdown)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([word, count]) => ({ word, count }));
  const topHarshWords = Object.entries(harshBreakdown)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([word, count]) => ({ word, count }));

  const coreStats = {
    platform: parsed.platform,
    platformLabel: parsed.platformLabel,
    yearLabel: effectiveYear === "all" ? "全周期" : `${effectiveYear} 年`,
    effectiveYear,
    availableYears,
    fallbackNotice,
    dateRange: {
      start: Number.isFinite(firstMsgTs) ? toBeijingParts(firstMsgTs).dateKey : "",
      end: lastMsgTs ? toBeijingParts(lastMsgTs).dateKey : "",
    },
    totalSessions: sessions.length,
    totalUserMsgs,
    totalAiMsgs,
    totalMsgs: totalUserMsgs + totalAiMsgs,
    userChars,
    aiChars,
    totalChars,
    booksEquiv,
    thinkChars,
    thinkCount,
    searchCount,
    fileCount,
    regenerateCount,
    politeCount,
    harshCount,
    puaIndex: Math.round((harshCount / Math.max(1, politeCount + harshCount)) * 100),
    topPoliteWords,
    topHarshWords,
    hourly,
    peakHour,
    monthly,
    peakMonth: peakMonthIdx + 1,
    peakMonthCount: monthly[peakMonthIdx],
    quietMonth: quietMonthIdx >= 0 ? quietMonthIdx + 1 : 0,
    activeDays: activeDates.size,
    avgMsgsPerActiveDay: activeDates.size ? Number((totalUserMsgs / activeDates.size).toFixed(1)) : 0,
    peakDay,
    streak,
    weekdayMsgs,
    weekendMsgs,
    weekendPct,
    lateNightCount,
    lateNightPct,
    latestNight,
    lateNightObsession,
    longestSession,
    avgUserChars: Math.round(avgUserChars),
    longestUserMsg,
    questionMarks,
    exclamationMarks,
    topics,
    topTopic: topics[0],
    topKeywords,
    topObsessions,
    topObsession: topObsessions[0] || null,
  };

  coreStats.persona = buildPersona(coreStats);
  return coreStats;
}
