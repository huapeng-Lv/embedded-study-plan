(function () {
  "use strict";

  const P = window.EmbeddedPlan;
  if (!P) throw new Error("计划数据未加载");
  const { formatDate, toDate } = P.helpers;
  const STORAGE_KEY = "embed26.state.v1";
  const SYNC_KEY = "embed26.sync.v1";
  const READER_FONT_KEY = "embed26.readerFont.v1";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const emptyState = () => ({
    version: 1,
    completions: {},
    notes: {},
    scores: {},
    readings: {},
    updatedAt: 0,
  });

  let state = loadJson(STORAGE_KEY, emptyState());
  state = { ...emptyState(), ...state };
  state.readings = state.readings || {};
  let syncConfig = loadJson(SYNC_KEY, null);
  const now = new Date();
  const nowKey = formatDate(now);
  const initialDate = P.daysByDate.has(nowKey)
    ? nowKey
    : now < P.days[0].dateObj
      ? P.startDate
      : P.endDate;
  const ui = {
    selectedDate: initialDate,
    viewYear: P.daysByDate.get(initialDate).dateObj.getFullYear(),
    viewMonth: P.daysByDate.get(initialDate).dateObj.getMonth(),
    modalOpen: false,
    readerOpen: false,
    readerFont: Math.min(2, Math.max(0, Number(loadJson(READER_FONT_KEY, 1)) || 0)),
    saveTimer: null,
    syncTimer: null,
    syncing: false,
    noteRenderTimer: null,
  };

  const icons = {
    read: "读",
    recall: "忆",
    cards: "卡",
    warmup: "启",
    lab: "码",
    close: "记",
    review: "核",
    preview: "览",
    buffer: "缓",
    test: "测",
    hardware: "硬",
    rest: "休",
    reflection: "悟",
  };

  function loadJson(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function getDay(date = ui.selectedDate) {
    return P.daysByDate.get(date);
  }

  function getNote(date) {
    return state.notes[date] || { text: "", updatedAt: 0 };
  }

  function isTaskDone(day, task) {
    if (task.kind === "rest") return true;
    if (task.kind === "reflection") return getNote(day.date).text.trim().length > 0;
    return Boolean(state.completions[task.id]);
  }

  function dayStats(day) {
    let done = 0;
    let minutes = 0;
    for (const task of day.tasks) {
      if (isTaskDone(day, task)) {
        done += 1;
        minutes += task.duration;
      }
    }
    return {
      done,
      total: day.tasks.length,
      minutes,
      percent: Math.round((done / day.tasks.length) * 100),
      complete: done === day.tasks.length,
      active: done > 0,
    };
  }

  function aggregateDays(days) {
    let total = 0;
    let done = 0;
    let minutes = 0;
    let totalMinutes = 0;
    for (const day of days) {
      const stats = dayStats(day);
      total += stats.total;
      done += stats.done;
      minutes += stats.minutes;
      totalMinutes += day.totalMinutes;
    }
    return {
      total,
      done,
      minutes,
      totalMinutes,
      percent: total ? Math.round((done / total) * 100) : 0,
    };
  }

  function totalStats() {
    const result = aggregateDays(P.days);
    result.reflections = P.days.filter((day) => getNote(day.date).text.trim()).length;
    return result;
  }

  function getStreak() {
    if (now < P.days[0].dateObj) return 0;
    let cursor = now > P.days[P.days.length - 1].dateObj ? P.days[P.days.length - 1].dateObj : new Date(now);
    let streak = 0;
    for (let i = 0; i < P.days.length; i += 1) {
      const key = formatDate(cursor);
      const day = P.daysByDate.get(key);
      if (!day) break;
      const active = dayStats(day).active;
      if (!active) {
        if (i === 0 && nowKey === key) {
          cursor = new Date(cursor);
          cursor.setDate(cursor.getDate() - 1);
          continue;
        }
        break;
      }
      streak += 1;
      cursor = new Date(cursor);
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function referenceWeek() {
    const referenceKey = P.daysByDate.has(nowKey)
      ? nowKey
      : now < P.days[0].dateObj
        ? P.startDate
        : P.endDate;
    return P.daysByDate.get(referenceKey).weekNumber;
  }

  function formatMinutes(minutes) {
    if (minutes < 60) return `${minutes} 分钟`;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest ? `${hours} 小时 ${rest} 分钟` : `${hours} 小时`;
  }

  function formatHours(minutes) {
    return `${(minutes / 60).toFixed(minutes < 600 ? 1 : 0)}h`;
  }

  function dateLabel(date) {
    const d = toDate(date);
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }

  function weekLabel(weekNumber) {
    return weekNumber === 0 ? "开营启动营" : `第 ${weekNumber} 周`;
  }

  function toast(message, tone = "default") {
    const element = $("#toast");
    element.textContent = message;
    element.dataset.tone = tone;
    element.classList.add("is-visible");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => element.classList.remove("is-visible"), 3200);
  }

  function persistSoon() {
    clearTimeout(ui.saveTimer);
    ui.saveTimer = setTimeout(() => {
      state.updatedAt = Date.now();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (error) {
        toast("浏览器本地存储写入失败，请立即导出备份。", "danger");
      }
    }, 160);
    scheduleSync();
  }

  function renderOverview() {
    const stats = totalStats();
    const week = P.weeks.find((item) => item.number === referenceWeek()) || P.weeks[0];
    const weekStats = aggregateDays(week.days);
    const streak = getStreak();
    const start = P.days[0].dateObj;
    const end = P.days[P.days.length - 1].dateObj;
    let eyebrow = "";
    let title = "";
    let subtitle = "";

    if (now < start) {
      const daysToStart = Math.ceil((start - new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)) / 86400000);
      eyebrow = `TIANJIN · EMBEDDED · ${P.meta.totalWeeks} WEEKS`;
      title = `距离开营还有 <em>${Math.max(0, daysToStart)}</em> 天`;
      subtitle = `第 1 天从 ${dateLabel(P.startDate)} 开始：先完成 5 天启动营，再进入 ${P.meta.totalWeeks} 周加速主线；${dateLabel(P.meta.applicationStartDate)} 开始首批投递。`;
    } else if (now <= end) {
      const day = P.daysByDate.get(nowKey);
      eyebrow = `${weekLabel(day.weekNumber)} · ${day.phase.name}`;
      title = `第 <em>${day.dayIndex}</em> 天，把知识练成证据。`;
      subtitle = day.weekQuestion;
    } else {
      eyebrow = "BUILD · DOCUMENT · INTERVIEW";
      title = `${P.meta.totalWeeks} 周加速计划已收官，继续<em>投递与复盘</em>。`;
      subtitle = "用面试反馈决定下一轮学习；保持每日投递、每周口试与项目输出。";
    }

    $("#heroEyebrow").textContent = eyebrow;
    $("#heroTitle").innerHTML = title;
    $("#heroSubtitle").textContent = subtitle;
    $("#statsGrid").innerHTML = `
      <article class="stat-card stat-card--ember">
        <span class="stat-label">连续学习</span>
        <strong>${streak}<small>天</small></strong>
        <span class="stat-note">${streak ? "今天也留下证据" : "从第一项任务开始"}</span>
      </article>
      <article class="stat-card stat-card--teal">
        <span class="stat-label">本周完成</span>
        <strong>${weekStats.percent}<small>%</small></strong>
        <span class="stat-note">${weekLabel(week.number)} · ${weekStats.done}/${weekStats.total} 项</span>
      </article>
      <article class="stat-card stat-card--gold">
        <span class="stat-label">已投入</span>
        <strong>${Math.floor(stats.minutes / 60)}<small>小时</small></strong>
        <span class="stat-note">计划总计 ${Math.round(stats.totalMinutes / 60)} 小时</span>
      </article>
      <article class="stat-card stat-card--blue">
        <span class="stat-label">每日感悟</span>
        <strong>${stats.reflections}<small>/ ${P.days.length}</small></strong>
        <span class="stat-note">把直觉变成可复盘的文字</span>
      </article>
    `;
  }

  function phaseProgress(phase) {
    const stats = aggregateDays(phase.days);
    const active =
      now >= phase.days[0].dateObj &&
      now <= phase.days[phase.days.length - 1].dateObj;
    const completed = now > phase.days[phase.days.length - 1].dateObj;
    return { ...stats, active, completed };
  }

  function renderSidebar() {
    const stats = totalStats();
    $("#overallRing").style.setProperty("--value", `${stats.percent * 3.6}deg`);
    $("#overallPercent").textContent = `${stats.percent}%`;
    $("#overallFraction").textContent = `${stats.done} / ${stats.total} 项`;
    $("#overallHours").textContent = `${Math.floor(stats.minutes / 60)}h 已投入`;
    $("#totalHoursHint").textContent = `全程约 ${Math.round(stats.totalMinutes / 60)} 小时`;

    const selected = getDay();
    $("#phaseList").innerHTML = P.phases
      .map((phase) => {
        const progress = phaseProgress(phase);
        return `
          <button class="phase-item ${selected.phaseId === phase.id ? "is-selected" : ""} ${progress.active ? "is-active" : ""}"
            type="button" data-phase="${phase.id}" style="--phase:${phase.color};--phase-soft:${phase.soft}">
            <span class="phase-index">${String(phase.id).padStart(2, "0")}</span>
            <span class="phase-copy">
              <strong>${escapeHtml(phase.name)}</strong>
              <small>${phase.range} · ${progress.percent}%</small>
            </span>
            <span class="phase-dot" aria-hidden="true"></span>
          </button>
        `;
      })
      .join("");

    const status = syncStatus();
    $("#sidebarSyncDot").className = `sync-dot is-${status.tone}`;
    $("#sidebarSyncText").textContent = status.label;
  }

  function renderPhaseStrip() {
    const selected = getDay();
    $("#phaseStrip").innerHTML = P.phases
      .map((phase) => {
        const progress = phaseProgress(phase);
        return `
          <button type="button" class="phase-pill ${selected.phaseId === phase.id ? "is-selected" : ""}"
            data-phase="${phase.id}" style="--phase:${phase.color};--phase-soft:${phase.soft}">
            <span>${phase.shortName}</span><small>${progress.percent}%</small>
          </button>
        `;
      })
      .join("");
  }

  function renderCalendar() {
    const year = ui.viewYear;
    const month = ui.viewMonth;
    const first = new Date(year, month, 1, 12);
    const offset = (first.getDay() + 6) % 7;
    const gridStart = new Date(year, month, 1 - offset, 12);
    const todayKey = nowKey;

    $("#monthTitle").textContent = `${year}年 ${month + 1}月`;
    $("#monthSubtitle").textContent = `第 ${ui.viewMonth + 1} 月 · 点击日期查看任务`;
    const cells = [];
    for (let index = 0; index < 42; index += 1) {
      const cellDate = new Date(gridStart);
      cellDate.setDate(gridStart.getDate() + index);
      const key = formatDate(cellDate);
      const day = P.daysByDate.get(key);
      const outMonth = cellDate.getMonth() !== month;
      if (!day) {
        cells.push(`<div class="calendar-cell is-empty ${outMonth ? "is-out" : ""}" aria-hidden="true"><span>${cellDate.getDate()}</span></div>`);
        continue;
      }
      const stats = dayStats(day);
      const stateClass = stats.complete ? "is-complete" : stats.active ? "is-partial" : "";
      const score = state.scores[day.date]?.score;
      cells.push(`
        <button type="button" class="calendar-cell phase-cell ${stateClass} ${day.date === ui.selectedDate ? "is-selected" : ""} ${day.date === todayKey ? "is-today" : ""} ${outMonth ? "is-out" : ""} ${day.isWeekend ? "is-weekend" : ""}"
          data-date="${day.date}" style="--phase:${day.phase.color};--phase-soft:${day.phase.soft}"
          aria-label="${dateLabel(day.date)} ${day.weekday}，${escapeHtml(day.title)}，完成 ${stats.percent}%">
          <span class="cell-top">
            <span class="cell-number">${cellDate.getDate()}</span>
            <span class="cell-status">${stats.complete ? "✓" : stats.active ? `${stats.done}/${stats.total}` : `<i></i>`}</span>
          </span>
          <span class="cell-title">${escapeHtml(day.title)}</span>
          <span class="cell-meta">
            <span>${day.phase.shortName}</span>
            <span>${score != null ? `${score}分` : `${Math.round(stats.percent)}%`}</span>
          </span>
          <span class="cell-progress"><i style="width:${stats.percent}%"></i></span>
          ${day.date === todayKey ? `<span class="today-flag">今天</span>` : ""}
        </button>
      `);
    }
    $("#calendarGrid").innerHTML = cells.join("");
  }

  function renderTask(day, task) {
    const done = isTaskDone(day, task);
    const checked = done ? "checked" : "";
    const test = task.kind === "test" ? renderTestPaper(day) : "";
    return `
      <label class="task-row kind-${task.kind} ${done ? "is-done" : ""}" data-task-row="${task.id}">
        <input type="checkbox" data-task-id="${task.id}" ${checked}>
        <span class="checkmark" aria-hidden="true"></span>
        <span class="task-glyph" aria-hidden="true">${icons[task.kind] || "·"}</span>
        <span class="task-copy">
          <span class="task-heading"><strong>${escapeHtml(task.title)}</strong><em>${task.duration}′</em></span>
          <span class="task-text">${escapeHtml(task.text)}</span>
        </span>
      </label>
      ${test}
    `;
  }

  function renderTestPaper(day) {
    const score = state.scores[day.date]?.score;
    return `
      <div class="test-paper">
        <div class="test-paper__head">
          <span class="mini-label">CLOSED BOOK · 40 MIN</span>
          <span class="test-score-badge ${score != null ? "is-set" : ""}">${score != null ? `${score} 分` : "尚未评分"}</span>
        </div>
        <ol class="test-questions">
          ${day.test.questions.map((question) => `<li>${escapeHtml(question)}</li>`).join("")}
        </ol>
        <details class="answer-key">
          <summary>交卷后展开：核对要点</summary>
          <div class="answer-list">
            ${day.test.checks.map((check, index) => `<p><b>${index + 1}</b><span>${escapeHtml(check)}</span></p>`).join("")}
          </div>
        </details>
        <div class="score-entry">
          <label for="scoreInput">本次自评得分</label>
          <div class="score-controls">
            <input id="scoreInput" type="number" min="0" max="100" inputmode="numeric" placeholder="0–100" value="${score ?? ""}">
            <button class="button button--small button--dark" type="button" data-action="save-score">保存成绩</button>
            <span>80 分以上再进入下一阶段实作；低于门槛优先在周日补洞。</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderDayPanel(preserveScroll = false) {
    const panel = $("#dayPanel");
    const previousScroll = preserveScroll ? $(".day-panel__scroll", panel)?.scrollTop || 0 : 0;
    const day = getDay();
    if (!day) return;
    const stats = dayStats(day);
    const note = getNote(day.date);
    const commute = day.tasks.filter((task) => task.id.includes(":commute:"));
    const computer = day.tasks.filter(
      (task) =>
        !task.id.includes(":commute:") &&
        task.kind !== "reflection" &&
        task.kind !== "rest"
    );
    const score = state.scores[day.date]?.score;
    const lecture = window.EMBEDDED_LECTURES?.[day.date];
    const lectureRead = Boolean(state.readings[day.date]);
    const prevDay = P.days[day.dayIndex - 2];
    const nextDay = P.days[day.dayIndex];
    const phase = day.phase;

    panel.innerHTML = `
      <div class="day-panel__scroll" id="dayScroll">
        <div class="day-panel__top">
          <div class="day-panel__topline">
            <span class="day-date">${dateLabel(day.date)} <i>·</i> ${day.weekday}</span>
            <button class="icon-button day-close" type="button" data-action="close-day" aria-label="关闭详情">×</button>
          </div>
          <div class="day-tags">
            <span class="phase-tag" style="--phase:${phase.color};--phase-soft:${phase.soft}">${phase.shortName} · ${phase.name}</span>
            <span class="week-tag">${weekLabel(day.weekNumber)}</span>
            ${day.date === nowKey ? `<span class="today-tag">今天</span>` : ""}
          </div>
          <h2>${escapeHtml(day.title)}</h2>
          <p class="day-goal">${escapeHtml(day.goal)}</p>
          <div class="day-time-row">
            ${
              day.isRest
                ? `<span><i class="time-icon rest">休</i> 完整休息日</span><span><i class="time-icon total">悟</i> 可选 5 分钟回看</span>`
                : `${commute.length ? `<span><i class="time-icon metro">M</i> 地铁 ${day.commuteMinutes}′</span>` : `<span><i class="time-icon rest">休</i> 周末无通勤作业</span>`}
                   <span><i class="time-icon desk">⌘</i> ${day.isWeekend ? "上机" : "电脑"} ${day.computerMinutes}′</span>
                   <span><i class="time-icon total">Σ</i> 合计 ${formatMinutes(day.totalMinutes)}</span>`
            }
          </div>
          <div class="day-progress">
            <div class="day-progress__labels"><span>今日进度</span><strong>${stats.done} / ${stats.total} 项 · ${stats.percent}%</strong></div>
            <div class="progress-track"><i style="width:${stats.percent}%;--phase:${phase.color}"></i></div>
          </div>
        </div>

        <div class="day-panel__body">
          ${
            lecture && !day.isRest
              ? `
                <button class="lecture-entry ${lectureRead ? "is-read" : ""}" type="button" data-action="open-lecture">
                  <span class="lecture-entry__badge">M</span>
                  <span class="lecture-entry__copy">
                    <small>地铁讲义 · 约 ${lecture.minutes} 分钟 · 已缓存离线可读</small>
                    <strong>${escapeHtml(lecture.title)}</strong>
                    <em>${lectureRead ? "已读 · 点开复习" : "概念 · 图示/代码 · 易错点 · 自测答案"}</em>
                  </span>
                  <span class="lecture-entry__arrow">↗</span>
                </button>
              `
              : ""
          }
          ${
            day.isRest
              ? `<div class="rest-note"><span>休息日</span><strong>今天不补课、不写代码、不做测验。</strong><small>休息是计划的一部分。可以关掉网页去散步、运动或陪家人；不必用额外学习补偿。</small></div>`
              : ""
          }
          ${
            day.isWeekend
              ? `<div class="weekend-note"><span>周末模式</span><strong>通勤任务已取消，改为一套闭卷周测 + 项目冲刺。</strong><small>${day.weekday}共 ${day.computerMinutes} 分钟，仍包含每日感悟。</small></div>`
              : ""
          }
          ${
            commute.length
              ? `
                <section class="task-section">
                  <div class="section-heading">
                    <div><span class="mini-label">ON THE METRO</span><h3>地铁通勤</h3></div>
                    <span class="section-time">${day.commuteMinutes} 分钟</span>
                  </div>
                  <div class="task-list task-list--commute">${commute.map((task) => renderTask(day, task)).join("")}</div>
                </section>
              `
              : ""
          }
          ${
            computer.length
              ? `
                <section class="task-section">
                  <div class="section-heading">
                    <div><span class="mini-label">${day.isWeekend ? "WEEKEND LAB" : "DEEP WORK"}</span><h3>${day.isWeekend ? "周末上机" : "电脑实操"}</h3></div>
                    <span class="section-time">${day.computerMinutes} 分钟</span>
                  </div>
                  <div class="task-list">${computer.map((task) => renderTask(day, task)).join("")}</div>
                </section>
              `
              : ""
          }

          <section class="output-card" style="--phase:${phase.color};--phase-soft:${phase.soft}">
            <span class="output-kicker">${day.isRest ? "REST PRINCIPLE" : "TODAY'S OUTPUT"}</span>
            <h3>${day.isRest ? "休息日不设交付物" : "今天必须留下的证据"}</h3>
            <p>${escapeHtml(day.output)}</p>
            ${day.isRest ? "" : `<button class="text-button" type="button" data-action="export-day">导出今日 Markdown <span>↗</span></button>`}
          </section>

          <section class="reflection-card ${note.text.trim() ? "is-done" : ""}" id="reflectionCard">
            <div class="reflection-head">
              <div class="reflection-title">
                <span class="reflection-glyph">悟</span>
                <div><span class="mini-label">DAILY REFLECTION · 5 MIN</span><h3>每日感悟</h3></div>
              </div>
              <span class="reflection-state" id="reflectionState">${note.text.trim() ? "已写下" : "等待落笔"}</span>
            </div>
            <p class="reflection-prompt">${escapeHtml(day.reflectionPrompt)}</p>
            <textarea id="reflectionInput" maxlength="3000" placeholder="不用写得漂亮。写清发生了什么、你看到了什么证据、下一步改什么。"></textarea>
            <div class="reflection-foot"><span id="reflectionCount">${note.text.length} / 3000 字</span><span>输入即自动保存${syncConfig ? "，并同步到加密云端" : ""}</span></div>
          </section>

          <section class="week-brief" style="--phase:${phase.color}">
            <div class="week-brief__label">${day.weekNumber === 0 ? "KICKOFF" : `WEEK ${String(day.weekNumber).padStart(2, "0")}`}</div>
            <div>
              <strong>${escapeHtml(day.weekTheme)}</strong>
              <p>${escapeHtml(day.weekQuestion)}</p>
              <div class="keyword-row">${day.terms.map((term) => `<span>${escapeHtml(term)}</span>`).join("")}</div>
            </div>
          </section>
        </div>

        <div class="day-panel__footer">
          <button class="day-step" type="button" data-nav-day="${prevDay?.date || ""}" ${prevDay ? "" : "disabled"}>
            <span>←</span><small>上一天</small><strong>${prevDay ? dateLabel(prevDay.date) : "已到起点"}</strong>
          </button>
          <button class="day-step day-step--next" type="button" data-nav-day="${nextDay?.date || ""}" ${nextDay ? "" : "disabled"}>
            <small>下一天</small><strong>${nextDay ? dateLabel(nextDay.date) : "计划结束"}</strong><span>→</span>
          </button>
        </div>
      </div>
    `;
    const input = $("#reflectionInput", panel);
    if (input) input.value = note.text;
    if (preserveScroll) {
      const scroller = $("#dayScroll", panel);
      if (scroller) scroller.scrollTop = previousScroll;
    }
  }

  function renderGlobal() {
    renderOverview();
    renderSidebar();
    renderPhaseStrip();
    renderCalendar();
    if (ui.modalOpen) renderSettings();
  }

  function renderAll() {
    renderGlobal();
    renderDayPanel();
  }

  function getLecture(date = ui.selectedDate) {
    return window.EMBEDDED_LECTURES?.[date] || null;
  }

  function applyReaderFont() {
    const surface = $(".reader__surface");
    if (!surface) return;
    surface.dataset.fontSize = String(ui.readerFont);
    $$(".reader-font-tools [data-font]").forEach((button) => {
      button.classList.toggle("is-active", Number(button.dataset.font) === ui.readerFont);
    });
    try {
      localStorage.setItem(READER_FONT_KEY, JSON.stringify(ui.readerFont));
    } catch (error) {
      /* Reader font preference is optional. */
    }
  }

  function renderLecture(date) {
    const lecture = getLecture(date);
    const day = getDay(date);
    if (!lecture || !day) return;
    state.readings[date] = { updatedAt: Date.now() };
    persistSoon();
    const previous = P.days[day.dayIndex - 2];
    const next = P.days[day.dayIndex];
    const hasPrevious = previous && getLecture(previous.date);
    const hasNext = next && getLecture(next.date);
    const reader = $("#lectureReader");
    reader.dataset.date = date;
    $("#readerScroll").innerHTML = `
      <article class="lecture-article">
        <header class="lecture-hero">
          <div class="lecture-hero__tags">
            <span class="phase-tag" style="--phase:${day.phase.color};--phase-soft:${day.phase.soft}">${escapeHtml(day.phase.name)}</span>
            <span>${dateLabel(day.date)} · ${day.weekday}</span>
            <span>${escapeHtml(lecture.chapterTitle)}</span>
          </div>
          <span class="mini-label">${lecture.kind === "lesson" ? "METRO LESSON" : lecture.kind === "review" ? "WEEKLY QUICK REVIEW" : "PROJECT FIELD GUIDE"} · ${lecture.minutes} MIN</span>
          <h1 id="readerTitle">${escapeHtml(lecture.title)}</h1>
          <p class="lecture-lead">${escapeHtml(lecture.lead)}</p>
          <div class="lecture-hero__meta">
            <span><i></i> ${escapeHtml(weekLabel(day.weekNumber))}</span>
            <span><i></i> 离线缓存在 Service Worker</span>
            <span><i></i> 地铁里不用找资料</span>
          </div>
        </header>

        <section class="lecture-plain">
          <span>先听人话版 · 不要求现在记住术语</span>
          <p>${escapeHtml(lecture.plain || lecture.lead)}</p>
        </section>

        ${
          lecture.glossary?.length
            ? `
              <section class="lecture-glossary">
                <div class="lecture-glossary__head">
                  <span>TERM CARDS</span>
                  <h2>看不懂的词，先查这里</h2>
                  <p>这些词会在下面的讲解里出现，先知道“它大概在干什么”就够了。</p>
                </div>
                <dl>
                  ${lecture.glossary.map((item) => `<div><dt>${escapeHtml(item.term)}</dt><dd>${escapeHtml(item.definition)}</dd></div>`).join("")}
                </dl>
              </section>
            `
            : ""
        }

        <section class="lecture-section">
          <div class="lecture-section__head"><span>01</span><div><small>CORE IDEAS</small><h2>先把这几个点想明白</h2></div></div>
          <div class="lecture-points">
            ${lecture.points.map((point, index) => `<div class="lecture-point"><b>${String(index + 1).padStart(2, "0")}</b><p>${escapeHtml(point)}</p></div>`).join("")}
          </div>
        </section>

        ${
          lecture.diagram
            ? `<section class="lecture-section"><div class="lecture-section__head"><span>02</span><div><small>MENTAL MODEL</small><h2>画在脑子里的图</h2></div></div><pre class="lecture-diagram">${escapeHtml(lecture.diagram)}</pre></section>`
            : ""
        }

        ${
          lecture.code
            ? `<section class="lecture-section"><div class="lecture-section__head"><span>${lecture.diagram ? "03" : "02"}</span><div><small>CODE / FORMULA</small><h2>抄写一遍，再合上重写</h2></div></div><pre class="lecture-code"><code>${escapeHtml(lecture.code)}</code></pre></section>`
            : ""
        }

        ${
          lecture.syntax?.length
            ? `
              <section class="lecture-section lecture-syntax-section">
                <div class="lecture-section__head"><span>⌘</span><div><small>READ CODE WORD BY WORD</small><h2>把这一行拆开读</h2></div></div>
                <p class="lecture-syntax-intro">不要一眼扫过去。一个符号一个符号地问：它叫什么、负责什么、少了它会怎样。</p>
                <div class="lecture-syntax-list">
                  ${lecture.syntax.map((item) => `
                    <article class="lecture-syntax-item">
                      <pre><code>${escapeHtml(item.line)}</code></pre>
                      <dl>
                        ${item.parts.map(([token, meaning]) => `<div><dt>${escapeHtml(token)}</dt><dd>${escapeHtml(meaning)}</dd></div>`).join("")}
                      </dl>
                    </article>
                  `).join("")}
                </div>
              </section>
            `
            : ""
        }

        <section class="lecture-section">
          <div class="lecture-section__head"><span>!</span><div><small>COMMON TRAPS</small><h2>最容易错在哪里</h2></div></div>
          <div class="lecture-traps">
            ${lecture.pitfalls.map((item) => `<div><span>×</span><p>${escapeHtml(item)}</p></div>`).join("")}
          </div>
        </section>

        <section class="lecture-section">
          <div class="lecture-section__head"><span>?</span><div><small>SELF CHECK</small><h2>合上讲义，先说答案</h2></div></div>
          <div class="lecture-quiz">
            ${lecture.quiz.map((item, index) => `<details class="lecture-quiz__item"><summary><b>${index + 1}</b><span>${escapeHtml(item.question)}</span><i>看答案</i></summary><p>${escapeHtml(item.answer)}</p></details>`).join("")}
          </div>
        </section>

        ${
          lecture.bridge
            ? `<aside class="lecture-bridge"><span>BRIDGE TO TODAY'S LAB</span><strong>把阅读变成证据</strong><p>${escapeHtml(lecture.bridge)}</p></aside>`
            : ""
        }
      </article>
    `;
    $("#readerPrev").disabled = !hasPrevious;
    $("#readerNext").disabled = !hasNext;
    $("#readerPrev").dataset.date = hasPrevious ? previous.date : "";
    $("#readerNext").dataset.date = hasNext ? next.date : "";
    $("#readerStatus").textContent = `已读 · ${dateLabel(date)}`;
    $("#readerProgress").style.width = "0%";
    $("#readerScroll").scrollTop = 0;
    applyReaderFont();
  }

  function openLecture(date = ui.selectedDate) {
    const lecture = getLecture(date);
    if (!lecture) {
      toast("这一天暂时没有讲义。", "default");
      return;
    }
    ui.readerOpen = true;
    renderLecture(date);
    const reader = $("#lectureReader");
    reader.classList.add("is-open");
    reader.setAttribute("aria-hidden", "false");
    document.body.classList.add("reader-open");
    setTimeout(() => $("#readerClose")?.focus(), 80);
  }

  function closeReader() {
    ui.readerOpen = false;
    const reader = $("#lectureReader");
    reader.classList.remove("is-open");
    reader.setAttribute("aria-hidden", "true");
    document.body.classList.remove("reader-open");
    renderGlobal();
    renderDayPanel(true);
  }

  function updateReaderProgress() {
    const scroller = $("#readerScroll");
    const progress = $("#readerProgress");
    if (!scroller || !progress) return;
    const max = scroller.scrollHeight - scroller.clientHeight;
    const percent = max > 0 ? Math.min(100, Math.max(0, (scroller.scrollTop / max) * 100)) : 0;
    progress.style.width = `${percent}%`;
  }

  function selectDay(date, openSheet = true) {
    const day = getDay(date);
    if (!day) return;
    ui.selectedDate = date;
    if (day.dateObj.getMonth() !== ui.viewMonth || day.dateObj.getFullYear() !== ui.viewYear) {
      ui.viewYear = day.dateObj.getFullYear();
      ui.viewMonth = day.dateObj.getMonth();
    }
    renderCalendar();
    renderDayPanel();
    if (openSheet && window.matchMedia("(max-width: 1180px)").matches) {
      $("#dayPanel").classList.add("is-open");
      $("#dayBackdrop").classList.add("is-open");
      document.body.classList.add("sheet-open");
    }
  }

  function closeDaySheet() {
    $("#dayPanel").classList.remove("is-open");
    $("#dayBackdrop").classList.remove("is-open");
    document.body.classList.remove("sheet-open");
  }

  function changeMonth(delta) {
    const next = new Date(ui.viewYear, ui.viewMonth + delta, 1, 12);
    ui.viewYear = next.getFullYear();
    ui.viewMonth = next.getMonth();
    renderCalendar();
  }

  function selectPhase(phaseId) {
    const phase = P.phases.find((item) => item.id === Number(phaseId));
    if (!phase) return;
    const target =
      now >= phase.days[0].dateObj && now <= phase.days[phase.days.length - 1].dateObj
        ? nowKey
        : phase.startDate;
    selectDay(target, true);
    toast(`${phase.name} · ${phase.range}，已定位到 ${dateLabel(target)}`, "default");
  }

  function onTaskChange(taskId, checked) {
    if (!taskId.includes(":reflection")) {
      if (checked) state.completions[taskId] = Date.now();
      else delete state.completions[taskId];
      persistSoon();
      const day = getDay();
      renderGlobal();
      renderDayPanel(true);
      if (checked && dayStats(day).complete) toast("今天的闭环完成，漂亮。", "success");
    }
  }

  function onNoteInput(event) {
    const day = getDay();
    const text = event.target.value;
    state.notes[day.date] = { text, updatedAt: Date.now() };
    const count = $("#reflectionCount");
    if (count) count.textContent = `${text.length} / 3000 字`;
    const card = $("#reflectionCard");
    const stateLabel = $("#reflectionState");
    if (card) card.classList.toggle("is-done", text.trim().length > 0);
    if (stateLabel) stateLabel.textContent = text.trim() ? "已写下" : "等待落笔";
    clearTimeout(ui.noteRenderTimer);
    ui.noteRenderTimer = setTimeout(() => {
      renderOverview();
      renderSidebar();
      renderCalendar();
    }, 260);
    persistSoon();
  }

  function saveScore() {
    const day = getDay();
    const input = $("#scoreInput");
    if (!input) return;
    const value = Number(input.value);
    if (!Number.isFinite(value) || value < 0 || value > 100 || input.value.trim() === "") {
      toast("请输入 0–100 的自评分数。", "danger");
      input.focus();
      return;
    }
    state.scores[day.date] = { score: Math.round(value), updatedAt: Date.now() };
    if (!state.completions[`${day.date}:test`]) state.completions[`${day.date}:test`] = Date.now();
    persistSoon();
    renderGlobal();
    renderDayPanel(true);
    toast(`已记录：${Math.round(value)} 分`, value >= 80 ? "success" : "default");
  }

  function downloadFile(filename, content, type = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function exportJson() {
    downloadFile(
      `embed26-backup-${formatDate(new Date())}.json`,
      JSON.stringify({ app: "EMBED26", exportedAt: new Date().toISOString(), state }, null, 2),
      "application/json;charset=utf-8"
    );
    toast("完整学习档案已导出。", "success");
  }

  function dayMarkdown(day) {
    const stats = dayStats(day);
    const lines = [
      `# ${day.date} · ${day.weekday}｜${day.title}`,
      "",
      `- 阶段：${day.phase.name}`,
      `- ${weekLabel(day.weekNumber)}：${day.weekTheme}`,
      `- 目标：${day.goal}`,
      `- 完成：${stats.done}/${stats.total}（${stats.percent}%）`,
      `- 投入：${formatMinutes(stats.minutes)}`,
      "",
      "## 今日任务",
      "",
    ];
    for (const task of day.tasks.filter((item) => item.kind !== "reflection")) {
      lines.push(`- [${isTaskDone(day, task) ? "x" : " "}] **${task.title}**（${task.duration} 分钟）：${task.text}`);
    }
    if (state.scores[day.date]) lines.push(`- 本周测验得分：${state.scores[day.date].score}`);
    lines.push("", "## 今日产出", "", day.output, "", "## 每日感悟", "", getNote(day.date).text.trim() || "（未填写）", "");
    return lines.join("\n");
  }

  function exportCurrentDay() {
    const day = getDay();
    downloadFile(`embedded-log-${day.date}.md`, dayMarkdown(day), "text/markdown;charset=utf-8");
    toast("今日 Markdown 已导出，可提交到 GitHub。", "success");
  }

  function exportAllMarkdown() {
    const activeDays = P.days.filter((day) => dayStats(day).active);
    const content = [
      `# EMBED/26 学习记录`,
      "",
      `导出日期：${formatDate(new Date())}`,
      `已留下记录的日期：${activeDays.length} 天`,
      "",
      ...activeDays.map((day) => `${dayMarkdown(day)}\n---\n`),
    ].join("\n");
    downloadFile(`embed26-learning-archive-${formatDate(new Date())}.md`, content, "text/markdown;charset=utf-8");
    toast(activeDays.length ? "学习档案已导出为 Markdown。" : "还没有可导出的学习记录。", activeDays.length ? "success" : "default");
  }

  function mergeStates(local, remote) {
    const merged = emptyState();
    const newer = (a, b) => ((a || 0) >= (b || 0) ? a : b);
    const keys = new Set([
      ...Object.keys(local.completions || {}),
      ...Object.keys(remote.completions || {}),
    ]);
    for (const key of keys) {
      const localValue = local.completions?.[key] || 0;
      const remoteValue = remote.completions?.[key] || 0;
      const value = Math.max(localValue, remoteValue);
      if (value) merged.completions[key] = value;
    }
    for (const bucket of ["notes", "scores", "readings"]) {
      const allKeys = new Set([
        ...Object.keys(local[bucket] || {}),
        ...Object.keys(remote[bucket] || {}),
      ]);
      for (const key of allKeys) {
        const localItem = local[bucket]?.[key];
        const remoteItem = remote[bucket]?.[key];
        const chosen =
          (localItem?.updatedAt || 0) >= (remoteItem?.updatedAt || 0) ? localItem : remoteItem;
        if (chosen) merged[bucket][key] = chosen;
      }
    }
    merged.updatedAt = newer(local.updatedAt, remote.updatedAt);
    return merged;
  }

  function importJson(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const incoming = parsed.state || parsed;
        if (!incoming || typeof incoming !== "object" || !incoming.completions) {
          throw new Error("invalid");
        }
        state = mergeStates(state, incoming);
        persistSoon();
        renderAll();
        toast("备份已合并到当前档案。", "success");
      } catch (error) {
        toast("无法导入：这不是有效的 EMBED/26 备份文件。", "danger");
      }
    };
    reader.readAsText(file);
  }

  function bytesToBase64Url(bytes) {
    let binary = "";
    bytes.forEach((byte) => {
      binary += String.fromCharCode(byte);
    });
    return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  }

  function base64UrlToBytes(value) {
    const padded = value.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((value.length + 3) % 4);
    const binary = atob(padded);
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  }

  async function importAesKey(rawBytes) {
    return crypto.subtle.importKey("raw", rawBytes, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
  }

  function syncStatus() {
    if (!syncConfig) return { tone: "local", label: "仅保存在这台设备" };
    if (syncConfig.awaitingVerification) return { tone: "pending", label: "云档案等待邮箱验证" };
    if (syncConfig.lastError) return { tone: "error", label: "云同步失败 · 点此检查" };
    if (syncConfig.lastSync) {
      const date = new Date(syncConfig.lastSync);
      return { tone: "ok", label: `已加密同步 · ${pad2(date.getHours())}:${pad2(date.getMinutes())}` };
    }
    return { tone: "pending", label: "云同步等待首次写入" };
  }

  function pad2(value) {
    return String(value).padStart(2, "0");
  }

  async function createCloudVault(email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("请输入可收信的邮箱地址。");
    }
    const response = await fetch("https://kvdb.io/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ email }),
    });
    const text = (await response.text()).trim();
    if (!response.ok) {
      if (text.includes("email required")) throw new Error("服务未接受邮箱，请稍后再试。");
      throw new Error("免费云档案创建失败，请稍后再试。");
    }
    const bucketId = text.split("/").filter(Boolean).pop();
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(bucketId)) throw new Error("云服务返回了意外结果。");
    const keyBytes = crypto.getRandomValues(new Uint8Array(32));
    const code = `EMB1.${bucketId}.${bytesToBase64Url(keyBytes)}`;
    syncConfig = {
      provider: "kvdb",
      bucketId,
      key: bytesToBase64Url(keyBytes),
      code,
      email,
      awaitingVerification: true,
      lastSync: 0,
      lastError: "",
    };
    localStorage.setItem(SYNC_KEY, JSON.stringify(syncConfig));
    toast("云档案已创建；点击邮箱里的激活链接后再同步。", "success");
    renderGlobal();
    renderSettings();
  }

  function joinCloudVault(code) {
    const match = /^EMB1\.([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9_-]{40,50})$/.exec(code.trim());
    if (!match) throw new Error("同步码格式不正确。");
    syncConfig = {
      provider: "kvdb",
      bucketId: match[1],
      key: match[2],
      code: code.trim(),
      awaitingVerification: false,
      lastSync: 0,
      lastError: "",
    };
    localStorage.setItem(SYNC_KEY, JSON.stringify(syncConfig));
    syncNow(true);
  }

  function disconnectCloud() {
    syncConfig = null;
    localStorage.removeItem(SYNC_KEY);
    renderGlobal();
    renderSettings();
    toast("已断开云同步；本地记录不会被删除。", "default");
  }

  async function encryptState(payload) {
    const key = await importAesKey(base64UrlToBytes(syncConfig.key));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes);
    return JSON.stringify({ v: 1, iv: bytesToBase64Url(iv), data: bytesToBase64Url(new Uint8Array(cipher)) });
  }

  async function decryptState(envelope) {
    const key = await importAesKey(base64UrlToBytes(syncConfig.key));
    const iv = base64UrlToBytes(envelope.iv);
    const cipher = base64UrlToBytes(envelope.data);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
    return JSON.parse(new TextDecoder().decode(plain));
  }

  async function syncNow(showMessage = false) {
    if (!syncConfig || ui.syncing) return;
    ui.syncing = true;
    const status = syncStatus();
    $("#sidebarSyncText").textContent = "正在加密同步…";
    try {
      const url = `https://kvdb.io/${encodeURIComponent(syncConfig.bucketId)}/state`;
      const response = await fetch(url, { cache: "no-store" });
      let outgoing = state;
      if (response.ok) {
        const raw = await response.text();
        if (raw) {
          const envelope = JSON.parse(raw);
          const remote = await decryptState(envelope);
          outgoing = mergeStates(state, remote);
        }
      } else if (response.status !== 404) {
        throw new Error((await response.text()) || `HTTP ${response.status}`);
      }
      const encrypted = await encryptState({
        completions: outgoing.completions,
        notes: outgoing.notes,
        scores: outgoing.scores,
        readings: outgoing.readings,
        updatedAt: outgoing.updatedAt || Date.now(),
      });
      const upload = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "text/plain" },
        body: encrypted,
      });
      if (!upload.ok) throw new Error((await upload.text()) || `HTTP ${upload.status}`);
      const localChanged =
        JSON.stringify({ c: state.completions, n: state.notes, s: state.scores, r: state.readings }) !==
        JSON.stringify({ c: outgoing.completions, n: outgoing.notes, s: outgoing.scores, r: outgoing.readings });
      state = outgoing;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      syncConfig.awaitingVerification = false;
      syncConfig.lastError = "";
      syncConfig.lastSync = Date.now();
      localStorage.setItem(SYNC_KEY, JSON.stringify(syncConfig));
      if (localChanged) renderAll();
      if (showMessage) toast("加密云同步完成。", "success");
    } catch (error) {
      const message = String(error?.message || error);
      if (/verified|activate|email/i.test(message)) {
        syncConfig.awaitingVerification = true;
        syncConfig.lastError = "";
      } else {
        syncConfig.lastError = message.slice(0, 180);
      }
      localStorage.setItem(SYNC_KEY, JSON.stringify(syncConfig));
      if (showMessage) toast("同步失败：请检查邮箱验证或网络。", "danger");
    } finally {
      ui.syncing = false;
      renderSidebar();
      if (ui.modalOpen) renderSettings();
    }
  }

  function scheduleSync(delay = 2400) {
    if (!syncConfig || syncConfig.awaitingVerification) return;
    clearTimeout(ui.syncTimer);
    ui.syncTimer = setTimeout(() => syncNow(false), delay);
  }

  function renderSyncCard() {
    if (!syncConfig) {
      return `
        <div class="sync-current sync-current--local">
          <div class="sync-illustration">◎</div>
          <div><strong>当前仅保存在这台设备</strong><p>无需账号即可使用。若要在手机与电脑间共享打卡、成绩和感悟，创建或加入一个端到端加密云档案。</p></div>
        </div>
        <div class="sync-actions-grid">
          <form class="sync-form" id="createVaultForm">
            <span class="mini-label">NEW VAULT</span>
            <h3>在电脑上创建</h3>
            <p>输入可收信邮箱。免费存储只保存加密后的密文，感悟正文不会以明文上传。</p>
            <label for="vaultEmail">邮箱（仅用于激活）</label>
            <input id="vaultEmail" name="email" type="email" autocomplete="email" placeholder="name@example.com" required>
            <button class="button button--dark" type="submit">创建加密云档案</button>
          </form>
          <form class="sync-form" id="joinVaultForm">
            <span class="mini-label">EXISTING VAULT</span>
            <h3>在手机上加入</h3>
            <p>把电脑端生成的同步码粘贴进来。同步码同时包含档案 ID 与本地密钥，请勿发给别人。</p>
            <label for="syncCode">同步码</label>
            <textarea id="syncCode" name="code" rows="3" placeholder="EMB1.…" spellcheck="false" required></textarea>
            <button class="button button--dark" type="submit">连接并合并记录</button>
          </form>
        </div>
      `;
    }
    const status = syncStatus();
    return `
      <div class="sync-current sync-current--active">
        <div class="sync-illustration">${syncConfig.awaitingVerification ? "✉" : "↻"}</div>
        <div>
          <strong>${status.label}</strong>
          <p>${syncConfig.awaitingVerification
            ? `请打开 <b>${escapeHtml(syncConfig.email || "")}</b> 收到的 KVdb 登录/激活邮件并点击链接，然后返回这里点“立即同步”。同步码不要在公开仓库或聊天群中泄露。`
            : syncConfig.lastError
              ? `最近错误：${escapeHtml(syncConfig.lastError)}`
              : "数据在浏览器内用 AES-GCM 加密，再上传到免费存储；合并按每项更新的时间先后处理。"}</p>
        </div>
      </div>
      <div class="sync-code-panel">
        <div class="sync-code-panel__head"><div><span class="mini-label">SYNC CODE</span><h3>在另一台设备输入此同步码</h3></div><button class="button button--small button--ghost" type="button" data-sync-action="copy-code">复制同步码</button></div>
        <code id="vaultCode">${escapeHtml(syncConfig.code)}</code>
        <p>同步码是访问和解密云档案的唯一钥匙，服务器与页面代码都看不到你的感悟正文。</p>
      </div>
      <div class="sync-buttons">
        <button class="button button--blue" type="button" data-sync-action="sync-now">${ui.syncing ? "同步中…" : "立即加密同步"}</button>
        <button class="button button--ghost" type="button" data-sync-action="disconnect">断开云同步</button>
      </div>
    `;
  }

  function renderSettings() {
    const stats = totalStats();
    $("#settingsBody").innerHTML = `
      <section class="settings-section">
        <div class="settings-section__head">
          <div><span class="mini-label">LOCAL-FIRST · E2E ENCRYPTED</span><h3>手机与电脑同步</h3></div>
          <span class="sync-status-pill tone-${syncStatus().tone}"><i></i>${syncStatus().label}</span>
        </div>
        ${renderSyncCard()}
      </section>
      <section class="settings-section">
        <div class="settings-section__head">
          <div><span class="mini-label">YOUR ARCHIVE</span><h3>备份、迁移与 Git</h3></div>
          <span class="section-meta">${stats.done}/${stats.total} 项 · ${stats.reflections} 篇感悟</span>
        </div>
        <div class="archive-grid">
          <button class="archive-card" type="button" data-archive="export-json">
            <span>01</span><strong>导出完整备份</strong><small>JSON 可随时导入恢复或合并</small>
          </button>
          <button class="archive-card" type="button" data-archive="export-md">
            <span>02</span><strong>导出学习档案</strong><small>Markdown，适合提交到 GitHub</small>
          </button>
          <button class="archive-card" type="button" data-archive="import-json">
            <span>03</span><strong>导入并合并</strong><small>选择先前导出的 JSON 备份</small>
          </button>
          <button class="archive-card" type="button" data-archive="reset-confirm">
            <span>04</span><strong>重置本机记录</strong><small>先导出备份，再清空此浏览器数据</small>
          </button>
        </div>
        <input id="importFile" type="file" accept="application/json,.json" hidden>
        <div class="privacy-note"><span>隐私说明</span><p>网页是纯静态文件，没有自建账号服务器。本地数据可在浏览器里离线读写；开启云同步后只上传 AES-GCM 密文。每日 Markdown 只有在你自己点击导出并提交时才会进入 GitHub。</p></div>
      </section>
    `;
  }

  function openSettings() {
    ui.modalOpen = true;
    renderSettings();
    const modal = $("#settingsModal");
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    setTimeout(() => $(".modal__close", modal)?.focus(), 50);
  }

  function closeSettings() {
    ui.modalOpen = false;
    const modal = $("#settingsModal");
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
  }

  function bindEvents() {
    $("#brandHome").addEventListener("click", () => selectDay(initialDate, true));
    $("#todayBtn").addEventListener("click", () => selectDay(initialDate, true));
    $("#openTodayBtn").addEventListener("click", () => selectDay(initialDate, true));
    $("#prevMonth").addEventListener("click", () => changeMonth(-1));
    $("#nextMonth").addEventListener("click", () => changeMonth(1));
    $("#calendarGrid").addEventListener("click", (event) => {
      const button = event.target.closest("[data-date]");
      if (button) selectDay(button.dataset.date, true);
    });
    const phaseHandler = (event) => {
      const button = event.target.closest("[data-phase]");
      if (button) selectPhase(button.dataset.phase);
    };
    $("#phaseList").addEventListener("click", phaseHandler);
    $("#phaseStrip").addEventListener("click", phaseHandler);
    $("#dayPanel").addEventListener("change", (event) => {
      if (event.target.matches("[data-task-id]")) {
        onTaskChange(event.target.dataset.taskId, event.target.checked);
      }
    });
    $("#dayPanel").addEventListener("input", (event) => {
      if (event.target.id === "reflectionInput") onNoteInput(event);
    });
    $("#dayPanel").addEventListener("click", (event) => {
      const action = event.target.closest("[data-action]")?.dataset.action;
      if (action === "save-score") saveScore();
      if (action === "export-day") exportCurrentDay();
      if (action === "open-lecture") openLecture(ui.selectedDate);
      if (action === "close-day") closeDaySheet();
      const nav = event.target.closest("[data-nav-day]");
      if (nav?.dataset.navDay) selectDay(nav.dataset.navDay, true);
    });
    $("#dayBackdrop").addEventListener("click", closeDaySheet);
    $("#readerClose").addEventListener("click", closeReader);
    $$(".reader-font-tools [data-font]").forEach((button) => {
      button.addEventListener("click", () => {
        ui.readerFont = Number(button.dataset.font);
        applyReaderFont();
      });
    });
    $("#readerPrev").addEventListener("click", (event) => {
      if (event.currentTarget.dataset.date) renderLecture(event.currentTarget.dataset.date);
    });
    $("#readerNext").addEventListener("click", (event) => {
      if (event.currentTarget.dataset.date) renderLecture(event.currentTarget.dataset.date);
    });
    $("#readerScroll").addEventListener("scroll", updateReaderProgress, { passive: true });
    $("#settingsBtn").addEventListener("click", openSettings);
    $("#syncQuickBtn").addEventListener("click", openSettings);
    $("#sidebarSyncBtn").addEventListener("click", openSettings);
    $$(".modal__close, [data-close-modal]").forEach((button) => button.addEventListener("click", closeSettings));
    $("#settingsModal").addEventListener("click", (event) => {
      if (event.target === event.currentTarget) closeSettings();
    });
    $("#settingsModal").addEventListener("submit", (event) => {
      event.preventDefault();
      if (event.target.id === "createVaultForm") {
        const button = $("button[type=submit]", event.target);
        button.disabled = true;
        button.textContent = "正在创建…";
        createCloudVault($("#vaultEmail", event.target).value.trim()).catch((error) => {
          toast(error.message, "danger");
          button.disabled = false;
          button.textContent = "创建加密云档案";
        });
      }
      if (event.target.id === "joinVaultForm") {
        try {
          joinCloudVault($("#syncCode", event.target).value);
        } catch (error) {
          toast(error.message, "danger");
        }
      }
    });
    $("#settingsModal").addEventListener("click", (event) => {
      const syncAction = event.target.closest("[data-sync-action]")?.dataset.syncAction;
      if (syncAction === "sync-now") syncNow(true);
      if (syncAction === "disconnect" && confirm("确定断开此设备与云档案的连接吗？本地记录会保留。")) disconnectCloud();
      if (syncAction === "copy-code") {
        navigator.clipboard.writeText(syncConfig.code)
          .then(() => toast("同步码已复制，请粘贴到另一台设备。", "success"))
          .catch(() => toast("复制失败，请手动选择同步码。", "danger"));
      }
      const archive = event.target.closest("[data-archive]")?.dataset.archive;
      if (archive === "export-json") exportJson();
      if (archive === "export-md") exportAllMarkdown();
      if (archive === "import-json") $("#importFile").click();
      if (archive === "reset-confirm") {
        if (confirm("这会清空当前浏览器的勾选、感悟和成绩，且无法撤销。确定继续吗？")) {
          state = emptyState();
          localStorage.removeItem(STORAGE_KEY);
          renderAll();
          renderSettings();
          toast("本机学习记录已重置。", "default");
        }
      }
    });
    $("#settingsModal").addEventListener("change", (event) => {
      if (event.target.id === "importFile") importJson(event.target.files[0]);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (ui.readerOpen) closeReader();
        else if (ui.modalOpen) closeSettings();
        else closeDaySheet();
      }
      if (ui.readerOpen || ui.modalOpen) return;
      if (event.target.matches("input, textarea, select")) return;
      const day = getDay();
      if (event.key === "ArrowLeft" && P.days[day.dayIndex - 2]) selectDay(P.days[day.dayIndex - 2].date, true);
      if (event.key === "ArrowRight" && P.days[day.dayIndex]) selectDay(P.days[day.dayIndex].date, true);
    });
    window.addEventListener("online", () => {
      if (syncConfig) syncNow(false);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && syncConfig && !syncConfig.awaitingVerification) syncNow(false);
    });
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  function initialize() {
    bindEvents();
    renderAll();
    registerServiceWorker();
    if (syncConfig && !syncConfig.awaitingVerification) syncNow(false);
    setInterval(() => {
      if (syncConfig && !syncConfig.awaitingVerification && document.visibilityState === "visible") {
        syncNow(false);
      }
    }, 60000);
  }

  initialize();
})();
