(function () {
  "use strict";

  const raw = window.EMBEDDED_PLAN_RAW;
  if (!raw) throw new Error("计划数据未加载");

  const pad = (value) => String(value).padStart(2, "0");
  const toDate = (value) => {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  };
  const formatDate = (date) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const addDays = (date, amount) => {
    const next = new Date(date);
    next.setDate(next.getDate() + amount);
    return next;
  };
  const WEEKDAY_NAMES = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  const start = toDate(raw.meta.startDate);
  const phaseMap = new Map(raw.phases.map((phase) => [phase.id, phase]));

  const task = (id, duration, kind, title, text, extra = {}) => ({
    id,
    duration,
    kind,
    title,
    text,
    ...extra,
  });

  let dayCursor = start;
  let dayOffset = 0;
  const days = raw.weeks.flatMap((week) => {
    return week.days.map((source, dayIndex) => {
      const offset = dayOffset;
      const dateObj = dayCursor;
      dayOffset += 1;
      dayCursor = addDays(dayCursor, 1);
      const date = formatDate(dateObj);
      const phase = phaseMap.get(week.phase);
      const isWeekday = source.type === "weekday";
      const tasks = [];

      if (isWeekday) {
        tasks.push(
          task(`${date}:commute:0`, 25, "read", "地铁精读", source.read),
          task(`${date}:commute:1`, 20, "recall", "闭眼复述", source.recall),
          task(
            `${date}:commute:2`,
            15,
            "cards",
            "关键词闪卡",
            `只凭关键词回忆定义、反例或使用场景：${source.terms.join(" · ")}。想不起来的词记入错题卡，晚上回看。`
          ),
          task(
            `${date}:computer:0`,
            5,
            "warmup",
            "启动与检查",
            `先在纸质/脑内回放昨天的错误清单，再确认今天唯一交付：${source.output}`
          )
        );

        source.lab.forEach(([duration, text], index) => {
          const isHardware = text.startsWith("硬件实验");
          tasks.push(
            task(
              `${date}:computer:${index + 1}`,
              duration,
              isHardware ? "hardware" : "lab",
              isHardware ? "硬件实验" : index === 0 ? "主实作" : "延展实作",
              text
            )
          );
        });

        tasks.push(
          task(`${date}:computer:close`, 10, "close", "收尾与记录", source.close),
          task(
            `${date}:reflection`,
            5,
            "reflection",
            "每日感悟",
            "把今天最真实的一条收获、卡点或证据写下来。"
          )
        );
      } else if (source.type === "saturday") {
        tasks.push(
          task(
            `${date}:test`,
            40,
            "test",
            source.test.title,
            "先闭卷限时完成，不边看答案边做；提交后展开核对要点，并把错误分为概念、边界、表达或证据缺口。",
            { questions: source.test.questions, checks: source.test.checks }
          ),
          task(
            `${date}:correction`,
            15,
            "review",
            "核对与错题归档",
            "只对照要点检查：把错题缩成可复习的问答卡；若测验低于门槛，明确周日优先补的两个洞。"
          )
        );

        source.lab.forEach(([duration, text], index) => {
          tasks.push(
            task(
              `${date}:computer:${index + 1}`,
              duration,
              "lab",
              index === 0 ? "周末主项目" : "项目延展",
              text
            )
          );
        });

        tasks.push(
          task(
            `${date}:close`,
            5,
            "close",
            "提交与决策记录",
            `保存今天的可复现证据，并写下来源与限制：${source.output}`
          ),
          task(
            `${date}:reflection`,
            5,
            "reflection",
            "每日感悟",
            "把本周测验暴露的最重要问题、修正行动和真实感受写下来。"
          )
        );
      } else if (source.type === "rest") {
        tasks.push(
          task(
            `${date}:rest`,
            5,
            "rest",
            "休息与充电",
            "今天不补课、不写代码、不做测验。可以花 5 分钟轻松回看本周，也可以完全不打开学习内容。"
          )
        );
      } else {
        source.lab.forEach(([duration, text], index) => {
          tasks.push(
            task(
              `${date}:computer:${index + 1}`,
              duration,
              "lab",
              "周日项目冲刺",
              text
            )
          );
        });

        const nextWeek = raw.weeks[raw.weeks.indexOf(week) + 1];
        tasks.push(
          task(
            `${date}:weekly-review`,
            25,
            "review",
            "本周复盘",
            "对照验收标准核对证据；统计测验错因、完成任务、投入时间与未解决问题。只保留下周最重要的三个改进点。"
          ),
          task(
            `${date}:preview`,
            15,
            "preview",
            "下周预览",
            nextWeek
              ? `阅读第 ${nextWeek.number} 周主题「${nextWeek.theme}」，只预习关键词：${nextWeek.keywords.join("、")}；写下你预计最难的一点。`
              : "把结业后的第一周排成可持续节奏：投递、跟进、口试和项目小改进各安排固定时段。"
          ),
          task(
            `${date}:buffer`,
            5,
            "buffer",
            "缓冲与归档",
            "处理一个积压小项或整理桌面/仓库；确认没有把真实密钥、隐私录音和账号信息提交到公开仓库。"
          ),
          task(
            `${date}:reflection`,
            5,
            "reflection",
            "每日感悟",
            "回看整周：最值得保留的工作方式是什么？下周要停止做什么？"
          )
        );
      }

      const commuteMinutes = tasks
        .filter((item) => item.id.includes(":commute:"))
        .reduce((sum, item) => sum + item.duration, 0);
      const computerMinutes = tasks
        .filter((item) => !item.id.includes(":commute:"))
        .reduce((sum, item) => sum + item.duration, 0);

      return {
        id: date,
        date,
        dateObj,
        weekday: WEEKDAY_NAMES[dateObj.getDay()],
        isWeekend: source.type === "saturday",
        isRest: source.type === "rest",
        type: source.type,
        title: source.title,
        goal: source.goal,
        output: source.output,
        terms: source.terms || week.keywords,
        weekNumber: week.number,
        weekTheme: week.theme,
        weekQuestion: week.question,
        phaseId: week.phase,
        phase,
        dayIndex: offset + 1,
        dayInWeek: dayIndex + 1,
        reflectionPrompt:
          source.type === "rest"
            ? "休息日不要求打卡。如果愿意，只写一句：这周最需要保留或停止的一件事是什么？"
            : raw.reflectionPrompts[week.phase][(offset + week.phase) % raw.reflectionPrompts[week.phase].length],
        tasks,
        commuteMinutes,
        computerMinutes,
        totalMinutes: commuteMinutes + computerMinutes,
        test: source.test || null,
      };
    });
  });

  const daysByDate = new Map(days.map((day) => [day.date, day]));
  let weekCursor = 0;
  const weeks = raw.weeks.map((week) => {
    const weekDays = days.slice(weekCursor, weekCursor + week.days.length);
    weekCursor += week.days.length;
    return {
      ...week,
      days: weekDays,
      startDate: weekDays[0].date,
      endDate: weekDays[weekDays.length - 1].date,
      phaseInfo: phaseMap.get(week.phase),
    };
  });

  const phases = raw.phases.map((phase) => {
    const phaseDays = days.filter((day) => day.phaseId === phase.id);
    return {
      ...phase,
      days: phaseDays,
      startDate: phaseDays[0].date,
      endDate: phaseDays[phaseDays.length - 1].date,
      totalMinutes: phaseDays.reduce((sum, day) => sum + day.totalMinutes, 0),
    };
  });

  window.EmbeddedPlan = {
    meta: raw.meta,
    prompts: raw.reflectionPrompts,
    phases,
    days,
    weeks,
    daysByDate,
    startDate: raw.meta.startDate,
    endDate: days[days.length - 1].date,
    helpers: { toDate, formatDate, addDays, WEEKDAY_NAMES },
  };
})();
