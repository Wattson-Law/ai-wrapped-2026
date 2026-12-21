/**
 * 内置一份极具 B站 真实感的 2026 DeepSeek 示例数据集
 * 作用：
 * 1. 访客点「看一份示例」零门槛体验完整 13 页互动报告 + 竖版视频效果
 * 2. 站长可直接用来录屏拍 B站宣传视频，或对照真实数据结构调试
 */

export function buildDemoExport() {
  const templates = [
    {
      title: "Python 爬虫报错 403 怎么解决",
      month: 1,
      day: 14,
      hour: 2,
      min: 38,
      regenerates: 3,
      turns: [
        ["帮我看看这段 Python 代码为什么一直报 403，急着交差", "你漏了 User-Agent 请求头，建议加上浏览器 UA 并控制请求频率。"],
        ["加了还是报错啊，不对，根本不能用，重新写一个", "抱歉，目标站可能校验 Referer 和 Cookie，我改用 Session 完整模拟。"],
        ["别废话直接给能跑的完整代码", "好的，以下是可直接运行的完整版本……"],
        ["跑通了，谢谢大佬！", "不客气，随时找我！"],
      ],
    },
    {
      title: "凌晨三点睡不着，感觉自己好焦虑",
      month: 2,
      day: 19,
      hour: 3,
      min: 14,
      regenerates: 0,
      turns: [
        ["凌晨三点又失眠了，一想到明年毕业找工作就特别焦虑，完全睡不着怎么办", "深夜大脑皮层活跃会放大对不确定性的恐惧，我们先做个 4-7-8 呼吸把心率降下来。"],
        ["道理都懂但还是内耗，感觉同龄人都好厉害，只有我在原地打转", "你在拿别人的高光切片对比自己的幕后焦虑，把明早要做的最小一件事写下来就好。"],
        ["好一点了，谢谢你当我的赛博树洞", "晚安，明天醒来天就亮了。"],
      ],
    },
    {
      title: "毕业论文降重润色：深度学习方向",
      month: 3,
      day: 27,
      hour: 23,
      min: 42,
      regenerates: 5,
      turns: [
        ["麻烦帮我把这段论文摘要润色一下，学术一点，降重到 10% 以下", "好的，这是学术表达优化后的版本……"],
        ["太AI味了！导师一眼看出来，说人话重写！", "明白，我去掉套话连接词，改为更紧凑的实证表述。"],
        ["这里公式推导不对，错了，重新检查一遍第三行", "确实是我符号写反了，已修正为标准拉格朗日形式。"],
        ["这次不错，辛苦了，再帮我把英文 Abstract 也翻一下", "没问题，翻译如下……"],
      ],
    },
    {
      title: "B站整活视频脚本：测了100个Steam吃灰账号",
      month: 5,
      day: 8,
      hour: 1,
      min: 22,
      regenerates: 2,
      turns: [
        ["帮我想 10 个 B站爆款标题，主题是写工具测 Steam 吃灰冤大头，要扎心搞笑", "1.《花了两天写了个工具，测出我今年在 Steam 白花 2400 块吃灰》……"],
        ["第一个有点意思，继续按这个风格展开 45 秒短视频脚本，前 3 秒必须留人", "黄金前 3 秒直接甩出『吃灰金额 2480 元』的红色大字配警报音效……"],
        ["节奏还是太慢，别废话把铺垫全删了重写", "已压缩成高密度快剪版，每 3 秒一个反差数据。"],
      ],
    },
    {
      title: "周报润色与年终总结怎么吹得体面",
      month: 6,
      day: 21,
      hour: 19,
      min: 5,
      regenerates: 1,
      turns: [
        ["这周其实就修了两行 CSS 和开了三个没用的会，怎么写周报看起来像干了大事？", "可以包装为：『主导核心页面视觉体验升级，深度协同跨部门需求对齐，推进项目里程碑落地』。"],
        ["哈哈哈哈太牛逼了，顺便帮我把老板画的饼翻译成人话", "翻译结果：『这个季度预算没有，但活你要多干』。"],
      ],
    },
    {
      title: "海克斯大乱斗 AP 寒冰到底出什么装备",
      month: 7,
      day: 11,
      hour: 0,
      min: 48,
      regenerates: 0,
      turns: [
        ["海克斯大乱斗随机到寒冰，拿了回归基本功和秘术冲拳，出 AP 还是 AD？", "这两个海克斯配合帝国指令+面具的 W 技能压制力极强，但队友缺持续输出时别硬出 AP。"],
        ["不管了快乐就完事了，再问一下对面有个钢化你心塔姆怎么打", "必须补鬼书或大穿甲，不然根本打不动。"],
      ],
    },
    {
      title: "React Canvas 导出高清视频卡顿排查（年度最长拉锯战）",
      month: 8,
      day: 29,
      hour: 3,
      min: 47,
      regenerates: 7,
      turns: Array.from({ length: 18 }, (_, i) => [
        i % 3 === 0
          ? `第 ${i + 1} 次改完还是报错！MediaRecorder 录出来的视频没有声音，到底哪里错了？`
          : i % 3 === 1
          ? `还是不行啊，怎么又报错了，把 AudioContext 混流那段重写，不要废话`
          : `麻烦再看一下帧率掉帧问题，这一段代码是不是哪里内存泄漏了？`,
        `排查第 ${i + 1} 轮：需要将 MediaStreamAudioDestinationNode 的 audioTrack 合并进 canvas.captureStream(30)，并在暂停时释放定时帧。`,
      ]),
    },
    {
      title: "胃痛熬夜外卖吃什么不伤胃",
      month: 9,
      day: 15,
      hour: 2,
      min: 11,
      regenerates: 0,
      turns: [
        ["连续熬夜一周刚刚喝完冰美式胃好痛，现在凌晨两点点什么外卖稍微养胃一点？", "建议优先温热清淡的南瓜小米粥、蒸蛋，避免烧烤辛辣和冰饮，长期胃痛请尽快去医院。"],
        ["知道了，下次一定早睡（虽然我上周也这么说）", "先喝点温水，今晚尽量早点躺下。"],
      ],
    },
    {
      title: "国庆旅游攻略：预算 3000 不想人挤人",
      month: 9,
      day: 28,
      hour: 21,
      min: 30,
      regenerates: 1,
      turns: [
        ["帮我做一份国庆 4 天小众旅游攻略，预算 3000，高铁直达、好吃且别全是人头", "推荐景德镇+婺源错峰线或泉州周边小城慢游……"],
        ["不错，请帮我把每天的交通和必吃清单排成表格，谢谢！", "已整理成按时间轴排列的行程与美食清单。"],
      ],
    },
    {
      title: "前端性能优化与 Cloudflare Pages 部署",
      month: 10,
      day: 22,
      hour: 15,
      min: 18,
      regenerates: 2,
      turns: [
        ["我想把纯前端网页零成本部署上线，国内访问快一点，Cloudflare Pages 和 Vercel 哪个合适？", "纯静态站优先考虑 Cloudflare Pages 或国内 EdgeOne Pages，自带免费全球节点与 HTTPS。"],
        ["给我一份最简部署步骤和防盗刷思路，谢谢老师", "好的，这是 3 分钟零成本部署清单……"],
      ],
    },
    {
      title: "双十一显卡和显示器怎么选性价比最高",
      month: 11,
      day: 9,
      hour: 0,
      min: 19,
      regenerates: 1,
      turns: [
        ["预算 4500 想买一张既能跑本地大模型又能 2K 玩黑神话的显卡，推荐哪张？", "优先看显存容量，16GB 显存起步才能兼顾本地推理与高画质游戏。"],
        ["谢了，顺便问一下现在买 4K 160Hz 显示器是不是当冤大头？", "如果不追求 OLED，MiniLED 分区背光目前性价比已经非常成熟。"],
      ],
    },
    {
      title: "12月冲刺：用两天做一个 2026 年度报告工具",
      month: 12,
      day: 18,
      hour: 1,
      min: 52,
      regenerates: 3,
      turns: [
        ["帮我复盘一下 5 块钱一份卖了 4000 份的个人数据报告商业模式，核心护城河在哪？", "核心是免费工具蓄水 + 低决策门槛定价 + 强社交裂变分享页 + 竖版短视频载体。"],
        ["太对了！帮我把 DeepSeek 导出 JSON 的解析逻辑写稳一点，顺便把 THINK 思考链字数也统计出来！", "收到！DeepSeek 导出采用 mapping 树和 fragments 数组，解析 THINK 块能做出极炸裂的『脑细胞烧干指数』。"],
        ["牛逼，今晚通宵把它肝出来，辛苦了兄弟！", "祝你第一条 B站视频直接起飞！"],
      ],
    },
  ];

  // 扩展生成 2026 全年分布更丰富的 78 个会话（模拟真实重度用户的全年数据）
  const sessions = [];
  let sid = 1;

  function makeDeepSeekSession(title, baseMs, turns, regenerates = 0) {
    const mapping = {};
    const rootId = `root-${sid}`;
    mapping[rootId] = { id: rootId, parent: null, children: [], message: null };
    let prevId = rootId;
    let curMs = baseMs;

    turns.forEach(([q, a], idx) => {
      const uId = `u-${sid}-${idx}`;
      const aId = `a-${sid}-${idx}`;
      const thinkLen = 580 + ((sid * 173 + idx * 211) % 1100);
      const thinkSample =
        "嗯，用户在这里核心想解决的是" +
        title.slice(0, 10) +
        "，我需要从边界条件、情绪安抚、报错堆栈与可执行代码四个层面反复推导验证，确保不出现幻觉并覆盖常见坑点……".repeat(
          Math.max(8, Math.round(thinkLen / 52))
        );

      mapping[prevId].children.push(uId);
      mapping[uId] = {
        id: uId,
        parent: prevId,
        children: [aId],
        message: {
          model: "deepseek-reasoner",
          inserted_at: new Date(curMs).toISOString(),
          fragments: [{ type: "REQUEST", content: q }],
        },
      };

      // 模拟重生成分支
      const extraBranches = idx === 0 ? regenerates : 0;
      for (let b = 0; b < extraBranches; b++) {
        const altId = `alt-${sid}-${idx}-${b}`;
        mapping[uId].children.unshift(altId);
        mapping[altId] = {
          id: altId,
          parent: uId,
          children: [],
          message: {
            model: "deepseek-reasoner",
            inserted_at: new Date(curMs + 3000).toISOString(),
            fragments: [{ type: "RESPONSE", content: a }],
          },
        };
      }

      curMs += 15000;
      mapping[aId] = {
        id: aId,
        parent: uId,
        children: [],
        message: {
          model: "deepseek-reasoner",
          inserted_at: new Date(curMs).toISOString(),
          fragments: [
            { type: "THINK", content: thinkSample },
            {
              type: "RESPONSE",
              content:
                a +
                "\n\n" +
                "详细排查与落地步骤：1）先核对输入数据结构与编码格式；2）补充边界条件兜底与重试退避机制；3）在本地跑一遍最小可复现用例确认无误后再推上线。如果还有报错请直接把完整日志贴给我。".repeat(
                  14
                ),
            },
          ],
        },
      };
      prevId = aId;
      curMs += 45000;
    });

    const isoStart = new Date(baseMs).toISOString();
    const isoEnd = new Date(curMs).toISOString();
    return {
      id: `demo-ds-${sid++}`,
      title,
      inserted_at: isoStart,
      updated_at: isoEnd,
      mapping,
    };
  }

  // 先写入核心故事模板
  for (const t of templates) {
    // 转为 UTC 时间戳（北京时间减 8 小时）
    const utcMs = Date.UTC(2026, t.month - 1, t.day, t.hour - 8, t.min, 0);
    sessions.push(makeDeepSeekSession(t.title, utcMs, t.turns, t.regenerates));
  }

  // 生成全年日常高频记录，覆盖连续打卡 19 天 + 多月曲线 + 高频执念词（报错 / 脚本 / 论文 / 焦虑）
  const extraPrompts = [
    ["Python 脚本运行报错 KeyError 帮我看看怎么修", "检查字典键是否存在，改用 .get() 或打印原始数据结构。"],
    ["这段代码还是报错，不对，再重新写一遍", "我刚定位到异步时序冲突，以下是修复后的版本。"],
    ["帮我润色一下今天要交的周报和方案PPT大纲，谢谢！", "已按『背景-核心动作-量化成果』三段式重新整理。"],
    ["凌晨失眠睡不着，好焦虑，陪我聊两句", "深呼吸，把大脑里循环的想法拆成明天能解决和暂时不用管的两堆。"],
    ["这个报错怎么又出现了？别废话直接告诉我改哪一行", "第 42 行变量作用域被覆盖了，改成 const 即可。"],
    ["帮我把这段英文文献摘要翻译成中文并提炼创新点，辛苦了", "核心创新在于提出了一种低开销的注意力稀疏化策略。"],
    ["写一个 B站短视频的爆款开头，主题是 AI 整活工具", "开头 3 秒直接亮出反差数据，不要自我介绍。"],
    ["帮我算一下这个商业模式客单价 5 元卖 4000 份的毛利率", "扣除 8% 平台费与极低服务器成本，综合毛利约 88%。"],
  ];

  // 制造 11 月连续 19 天高强度打卡
  for (let d = 1; d <= 19; d++) {
    const pair = extraPrompts[d % extraPrompts.length];
    const hour = d % 4 === 0 ? 1 : 10 + (d % 12);
    const utcMs = Date.UTC(2026, 10, d, hour - 8, (d * 7) % 55, 0);
    sessions.push(
      makeDeepSeekSession(
        `日常高频求助 #${d}：${pair[0].slice(0, 12)}`,
        utcMs,
        [pair, ["好的谢谢，再帮我优化一下边界情况", "已补充异常处理与空值兜底逻辑。"]],
        d % 3 === 0 ? 1 : 0
      )
    );
  }

  // 补充 1-12 月各月散落对话（制造明显月度起伏：3月毕业季、8月暑期开发、11月冲刺最高）
  const monthDistribution = [6, 5, 11, 4, 7, 8, 6, 13, 7, 9, 8, 12];
  monthDistribution.forEach((count, mIdx) => {
    for (let k = 0; k < count; k++) {
      const day = Math.min(28, 2 + ((k * 3) % 26));
      const hour = k % 5 === 0 ? (k % 3) + 1 : 9 + ((k * 2 + mIdx) % 14);
      const utcMs = Date.UTC(2026, mIdx, day, hour - 8, (k * 11) % 58, 0);
      const p1 = extraPrompts[(mIdx + k) % extraPrompts.length];
      const p2 = extraPrompts[(mIdx + k + 3) % extraPrompts.length];
      sessions.push(
        makeDeepSeekSession(
          `${mIdx + 1}月记录：${p1[0].slice(0, 14)}`,
          utcMs,
          [p1, p2],
          k % 4 === 0 ? 1 : 0
        )
      );
    }
  });

  return sessions;
}
