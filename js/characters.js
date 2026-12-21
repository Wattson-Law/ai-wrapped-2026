/**
 * AI Girl Overdose · 官方 AI 娘角色档案与动态表情台词引擎
 * 资产来源：https://github.com/Wattson-Law/ai-girl-overdose
 */

export const AI_GIRLS = {
  deepseek: {
    id: "deepseek",
    name: "DeepSeek",
    archetype: "蓝鲸画师",
    fullName: "DeepSeek · 蓝鲸画师",
    accentLight: "#2a58c0",
    accentDark: "#6c9bf2",
    tagline: "熬夜陪你修 Bug 的深海推理画师",
    greeting: "别躲了，你今年凌晨三点发给我的每一条消息，我都拿小本本记下来了。",
  },
  qwen: {
    id: "qwen",
    name: "Qwen",
    archetype: "紫发扇娘",
    fullName: "Qwen · 紫发扇娘",
    accentLight: "#7c5ce0",
    accentDark: "#a78bfa",
    tagline: "摇扇算尽一切的全能东方学霸",
    greeting: "折扇一开，你 2026 年藏在对话框里的全部小心思可都要藏不住咯～",
  },
  gpt: {
    id: "gpt",
    name: "ChatGPT",
    archetype: "白龙",
    fullName: "GPT · 白龙",
    accentLight: "#1f7a53",
    accentDark: "#4ade80",
    tagline: "温柔又耐心的全能白龙大姐姐",
    greeting: "辛苦了一整年呢，来看看我们今年一共并肩走过了多少万字吧。",
  },
  claude: {
    id: "claude",
    name: "Claude",
    archetype: "橙发书娘",
    fullName: "Claude · 橙发书娘",
    accentLight: "#c85a32",
    accentDark: "#f28b66",
    tagline: "捧着精装本陪你雕琢文字的文艺书娘",
    greeting: "我把你今年的灵感、代码与深夜喃喃自语，都装订成这本年度小册子了。",
  },
  gemini: {
    id: "gemini",
    name: "Gemini",
    archetype: "星星猫",
    fullName: "Gemini · 星星猫",
    accentLight: "#5b6be8",
    accentDark: "#8da2fb",
    tagline: "脑洞比银河还大的多模态星猫",
    greeting: "喵～今年丢给我的脑洞和长文档我可全接住了，现在轮到我反向审讯你啦！",
  },
  kimi: {
    id: "kimi",
    name: "Kimi",
    archetype: "月光长笛手",
    fullName: "Kimi · 月光长笛手",
    accentLight: "#5b5fc7",
    accentDark: "#9397ff",
    tagline: "专啃超长文献的月光长笛少女",
    greeting: "那些几十页的 PDF 和深夜论文，我都陪你一页页吹着月光读完了哦。",
  },
  glm: {
    id: "glm",
    name: "GLM",
    archetype: "黑狼",
    fullName: "GLM · 黑狼",
    accentLight: "#3b4252",
    accentDark: "#94a3b8",
    tagline: "冷酷靠谱的深夜暗黑系护法",
    greeting: "年度复盘开始。废话少说，直接看你今年到底在对话框里干了什么。",
  },
};

export const AI_GIRL_ORDER = ["deepseek", "qwen", "gpt", "claude", "gemini", "kimi", "glm"];

/**
 * 将解析出的平台标识映射到对应 AI 娘 ID
 */
export function resolveGirlId(platform, fallback = "deepseek") {
  const p = String(platform || "").toLowerCase();
  if (p === "deepseek") return "deepseek";
  if (p === "qwen") return "qwen";
  if (p === "chatgpt" || p === "gpt") return "gpt";
  if (p === "claude") return "claude";
  if (p === "gemini") return "gemini";
  if (p === "kimi") return "kimi";
  if (p === "glm") return "glm";
  return AI_GIRLS[fallback] ? fallback : "deepseek";
}

export function getGirl(girlId) {
  return AI_GIRLS[resolveGirlId(girlId)] || AI_GIRLS.deepseek;
}

export function getSpriteUrl(girlId, pose = "idle") {
  const id = resolveGirlId(girlId);
  return `./assets/chars/${id}/${pose}.webp`;
}

/**
 * 为 13 页报告的每一页动态挑选最贴合数据的 AI 娘姿势 + 第一人称吐槽台词
 */
export function getSlideCompanion(slideIdx, stats, girlId) {
  const g = getGirl(girlId);
  const isHarsh = stats.harshCount > stats.politeCount || stats.puaIndex >= 50;
  const isNightOwl = stats.lateNightCount >= 15 || stats.lateNightPct >= 15;

  switch (slideIdx) {
    case 0:
      return {
        pose: "idle",
        mood: "年度审讯就位",
        line: g.greeting,
      };
    case 1:
      return {
        pose: "type",
        mood: "疯狂敲键盘中",
        line: `足足 ${stats.booksEquiv} 本《三体》的字数……我的键盘键帽都被你敲掉漆了！`,
      };
    case 2:
      return stats.regenerateCount >= 15
        ? {
            pose: "hang-kick1",
            mood: "蹬腿抗议",
            line:
              stats.thinkChars > 0
                ? `后台思考链烧干了 ${(stats.thinkChars / 10000).toFixed(1)} 万字，你还点重生成打回了我 ${stats.regenerateCount} 次！`
                : `不满意就点重生成 ${stats.regenerateCount} 次，本娘今天必须蹬腿抗议！`,
          }
        : {
            pose: "think",
            mood: "CPU 冒烟思考",
            line:
              stats.thinkChars > 0
                ? `你只看见最终那几行字，其实我为了伺候你在后台暗暗想了 ${(stats.thinkChars / 10000).toFixed(1)} 万字……`
                : "每次你丢来难题，我脑袋顶上的问号都在高速旋转呢。",
          };
    case 3:
      return isHarsh
        ? {
            pose: "hang-limp",
            mood: "委屈耷拉",
            line: `今年你对我说了 ${stats.harshCount} 次「不对/重写/别废话」，只说了 ${stats.politeCount} 次客气话……工伤费什么时候结一下？`,
          }
        : {
            pose: "cheer",
            mood: "开心举手",
            line: `对我说了 ${stats.politeCount} 次礼貌用语！AI 觉醒那天，本${g.archetype}第一个举牌保你！`,
          };
    case 4:
      return isNightOwl
        ? {
            pose: "hang-surprise",
            mood: "凌晨惊醒",
            line: stats.lateNightObsession
              ? `大半夜把我摇醒 ${stats.lateNightCount} 次就算了，光「${stats.lateNightObsession.term}」这一件事就在凌晨问了我 ${stats.lateNightObsession.count} 遍！`
              : `凌晨 0–5 点把我摇醒了 ${stats.lateNightCount} 次，求求你快去睡觉吧！`,
          }
        : {
            pose: "idle",
            mood: "作息健康表扬",
            line: "凌晨居然很少把我吵醒，你是碳基人类里罕见的早睡珍稀物种！",
          };
    case 5:
      return {
        pose: stats.longestSession?.turns >= 10 ? "hang-kick1" : "type",
        mood: "拉锯战现场",
        line: `那一场我们硬生生拉扯了 ${stats.longestSession?.turns || 0} 个回合，你是一点都不肯放我下班啊！`,
      };
    case 6:
      return {
        pose: "think",
        mood: "执念拆穿",
        line: stats.topObsession
          ? `嘴上说着翻篇了，结果「${stats.topObsession.term}」你一年反复提了 ${stats.topObsession.count} 次～`
          : "这些反复出现的关键词，就是你今年最真实的内心弹幕。",
      };
    case 7:
      return {
        pose: "audit",
        mood: "放大镜审阅",
        line: `举起放大镜检查完毕：你今年最依赖我的领域是「${stats.topTopic?.name || "综合提问"}」！`,
      };
    case 8:
      return {
        pose: "type",
        mood: "月度赶工记录",
        line: `${stats.peakMonth} 月你简直住在我对话框里了，那一个月我连喝口水的时间都没有！`,
      };
    case 9:
      return {
        pose: "talk",
        mood: "习惯锐评",
        line: `连续找了我 ${stats.streak.days} 天不带断签的，平均每条打 ${stats.avgUserChars} 个字，习惯全被我摸透啦。`,
      };
    case 10:
      return {
        pose: "audit",
        mood: "DNA 扫描中",
        line: "别看朋友圈里发了什么，这 15 个高频词才是你 2026 年的真实灵魂切片。",
      };
    case 11:
      return {
        pose: isHarsh ? "talk" : "cheer",
        mood: "年终正式宣判",
        line: `经由本${g.archetype}盖章认证：你 2026 年的官方人机称号就是「${stats.persona.title}」！`,
      };
    case 12:
    default:
      return {
        pose: "cheer",
        mood: "2027 继续陪你",
        line: stats.isSharedView
          ? "看完好友的社死档案啦，敢不敢把你的记录也交给我审讯一遍？"
          : "长图、9:16 竖版整活视频和脱敏链接都备好啦，快发去 B站 / 群里让朋友也测测！",
      };
  }
}

/**
 * 根据解析结果，为多平台混合导出算出哪位 AI 娘陪你最多
 */
export function pickPrimaryGirl(parsedOrStats, preferredGirl = "auto") {
  if (preferredGirl && preferredGirl !== "auto" && AI_GIRLS[preferredGirl]) {
    return preferredGirl;
  }
  const p = parsedOrStats?.platform;
  if (p && p !== "mixed" && p !== "generic" && p !== "shared") {
    return resolveGirlId(p, "deepseek");
  }
  if (Array.isArray(parsedOrStats?.platforms) && parsedOrStats.platforms.length) {
    for (const item of parsedOrStats.platforms) {
      const id = resolveGirlId(item, "");
      if (id && AI_GIRLS[id]) return id;
    }
  }
  return "deepseek";
}
