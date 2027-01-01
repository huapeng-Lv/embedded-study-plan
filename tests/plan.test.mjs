import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";

const root = path.resolve(import.meta.dirname, "..");
const context = { window: {} };
context.window = context;
vm.createContext(context);

for (const file of [
  "plan/core.js",
  "plan/weeks-01-13.js",
  "plan/weeks-14-19.js",
  "plan/weeks-20-26.js",
  "plan/accelerator.js",
  "plan-data.js",
  "lecture-notes.js",
]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}

const plan = context.EmbeddedPlan;
const lectures = context.EMBEDDED_LECTURES;

test("plan contains a 5-day kickoff, 15 complete accelerator weeks and 110 days", () => {
  const mainWeeks = plan.weeks.filter((week) => week.number > 0);
  const kickoff = plan.weeks.find((week) => week.number === 0);
  assert.equal(mainWeeks.length, 15);
  assert.equal(kickoff.days.length, 5);
  assert.equal(plan.days.length, 110);
  assert.equal(plan.phases.length, 6);
  for (const week of mainWeeks) assert.equal(week.days.length, 7, `week ${week.number}`);
});

test("date range is continuous and starts tomorrow, Wednesday", () => {
  assert.equal(plan.startDate, "2026-12-30");
  assert.equal(plan.endDate, "2027-04-18");
  assert.equal(plan.days[0].weekday, "星期三");
  assert.equal(plan.days[5].date, "2027-01-04");
  assert.equal(plan.days[5].weekday, "星期一");
  for (let index = 1; index < plan.days.length; index += 1) {
    const previous = plan.days[index - 1].dateObj;
    const current = plan.days[index].dateObj;
    assert.equal(current - previous, 24 * 60 * 60 * 1000);
  }
});

test("daily workload matches the intensified pre-application schedule", () => {
  for (const day of plan.days) {
    const computerMinutes = day.tasks
      .filter((task) => !task.id.includes(":commute:"))
      .reduce((sum, task) => sum + task.duration, 0);
    if (day.type === "weekday") {
      assert.equal(day.commuteMinutes, 60, `${day.date} commute`);
      const expected = day.weekNumber >= 1 && day.weekNumber <= 8 ? 105 : 90;
      assert.equal(computerMinutes, expected, `${day.date} computer`);
    } else if (day.type === "saturday") {
      assert.equal(day.commuteMinutes, 0, `${day.date} should have no commute`);
      const expected = day.weekNumber >= 1 && day.weekNumber <= 8 ? 240 : 180;
      assert.equal(computerMinutes, expected, `${day.date} Saturday`);
    } else {
      assert.equal(day.type, "rest", `${day.date} Sunday must be a real rest day`);
      assert.equal(day.commuteMinutes, 0, `${day.date} rest commute`);
      assert.equal(computerMinutes, 5, `${day.date} optional reflection only`);
    }
    assert.equal(
      day.tasks.filter((task) => task.kind === "reflection").length,
      day.isRest ? 0 : 1
    );
  }
});

test("every Sunday is a real rest day with no lessons, coding, tests or commute tasks", () => {
  const restDays = plan.days.filter((day) => day.type === "rest");
  assert.equal(restDays.length, 16);
  assert.equal(restDays.every((day) => day.weekday === "星期日"), true);
  for (const day of restDays) {
    assert.equal(day.tasks.length, 1, `${day.date} rest task count`);
    assert.equal(day.tasks[0].kind, "rest");
    assert.equal(day.tasks[0].duration, 5);
    assert.equal(day.test, null);
    assert.match(day.goal, /不安排地铁阅读、代码、测验或项目补课/);
    assert.equal(day.tasks.some((task) => task.kind === "hardware" || task.kind === "lab"), false);
  }
  const totalHours = plan.days.reduce((sum, day) => sum + day.totalMinutes, 0) / 60;
  assert.ok(totalHours > 262 && totalHours < 263, `rest-aware total hours ${totalHours}`);
});

test("weekdays integrate learning, work, and closure without empty tasks", () => {
  for (const day of plan.days) {
    for (const task of day.tasks) {
      assert.ok(task.title.trim().length > 0, `${day.date} task title`);
      assert.ok(task.text.trim().length >= 8, `${day.date} task text`);
      assert.ok(task.duration > 0, `${day.date} task duration`);
    }
    assert.ok(day.output.trim().length >= 6, `${day.date} output`);
    assert.ok(day.reflectionPrompt.trim().length >= 8, `${day.date} reflection`);
  }
});

test("every weekend includes or belongs to a weekly assessment cycle", () => {
  const saturdayTests = plan.days.filter((day) => day.type === "saturday");
  assert.equal(saturdayTests.length, 16);
  for (const day of saturdayTests) {
    assert.ok(day.test, `${day.date} test`);
    assert.ok(day.test.questions.length >= 8, `${day.date} questions`);
    assert.ok(day.test.checks.length >= 2, `${day.date} checks`);
  }
});

test("the final phase contains job-search actions and no unfinished placeholders", () => {
  const text = JSON.stringify(plan.days);
  for (const forbidden of ["TODO", "Lorem ipsum", "stats.costume", "undefined"]) {
    assert.equal(text.includes(forbidden), false, forbidden);
  }
  const finalWeeks = plan.weeks.filter((week) => week.phase === 5);
  assert.equal(finalWeeks.length, 2);
  assert.match(JSON.stringify(finalWeeks), /投递|简历|模拟面试/);
});

test("applications begin on Feb 26 only after both projects have been released", () => {
  const applicationDay = plan.daysByDate.get(plan.meta.applicationStartDate);
  assert.equal(plan.meta.applicationStartDate, "2027-02-26");
  assert.equal(applicationDay.weekday, "星期五");
  assert.match(applicationDay.title, /首批投递/);
  const closeTask = applicationDay.tasks.find((task) => task.kind === "close");
  assert.match(closeTask.text, /首批投递日/);
  const evidenceBefore = plan.days
    .filter((day) => day.date < applicationDay.date)
    .map((day) => `${day.title} ${day.output} ${day.tasks.map((task) => task.text).join(" ")}`)
    .join(" ");
  assert.match(evidenceBefore, /项目一|工业/);
  assert.match(evidenceBefore, /机器人/);
  assert.match(evidenceBefore, /v1\.0/);
});

test("every study day has a substantive offline metro lecture with self-check answers", () => {
  assert.equal(Object.keys(lectures).length, plan.days.length);
  for (const day of plan.days) {
    const lecture = lectures[day.date];
    assert.ok(lecture, `${day.date} lecture missing`);
    assert.ok(lecture.title.trim().length >= 4, `${day.date} title`);
    assert.ok(lecture.lead.trim().length >= 12, `${day.date} lead`);
    assert.ok(lecture.minutes >= 10, `${day.date} minutes`);
    assert.ok(lecture.points.length >= 3, `${day.date} points`);
    assert.ok(lecture.pitfalls.length >= 2, `${day.date} pitfalls`);
    assert.ok(lecture.quiz.length >= 2, `${day.date} quiz`);
    assert.ok(lecture.plain.trim().length >= 20, `${day.date} plain-language explanation`);
    assert.ok(Array.isArray(lecture.glossary), `${day.date} glossary`);
    for (const question of lecture.quiz) {
      assert.ok(question.question.trim().length > 4, `${day.date} quiz question`);
      assert.ok(question.answer.trim().length > 3, `${day.date} quiz answer`);
    }
  }
});

test("the kickoff and first week use the zero-base rewrite with plain language and term cards", () => {
  for (const date of [
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
    "2027-01-04",
    "2027-01-05",
    "2027-01-06",
    "2027-01-07",
    "2027-01-08",
  ]) {
    const lecture = lectures[date];
    assert.equal(lecture.plain.startsWith("先抓住这一句："), false, `${date} has custom plain rewrite`);
    assert.ok(lecture.glossary.length >= 3, `${date} term cards`);
  }
  assert.match(lectures["2026-12-30"].title, /电脑到底怎么运行/);
  assert.match(lectures["2026-12-30"].plain, /你写 hello\.c.*机器能懂/);
  const day2 = lectures["2026-12-31"];
  assert.equal(day2.syntax.length, 3);
  assert.match(day2.syntax[0].line, /%d/);
  assert.match(day2.syntax[1].line, /%\.2f/);
  assert.match(day2.syntax[2].line, /%zu.*sizeof\(int\)/);
  for (const term of ["%d", "%f", "%.2f", "%zu", "sizeof", "\\n", "size_t"]) {
    assert.ok(day2.glossary.some((item) => item.term === term), `day 2 glossary contains ${term}`);
  }
});

test("the intensive first eight weeks replace generic drills with breadboard hardware labs", () => {
  const hardwareTasks = plan.days.flatMap((day) =>
    day.tasks.filter((task) => task.kind === "hardware").map((task) => ({ ...task, date: day.date }))
  );
  assert.equal(hardwareTasks.length, 40);
  assert.equal(hardwareTasks.every((task) => task.duration === 15), true);
  assert.equal(hardwareTasks.every((task) => task.title === "硬件实验"), true);
  for (const weekNumber of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const week = plan.weeks.find((item) => item.number === weekNumber);
    const count = week.days
      .slice(0, 5)
      .reduce((sum, day) => sum + day.tasks.filter((task) => task.kind === "hardware").length, 0);
    assert.equal(count, 5, `week ${weekNumber} has one hardware lab per weekday`);
  }
  const hardwareText = hardwareTasks.map((task) => task.text).join("\n");
  for (const keyword of ["面包板", "LED", "万用表", "上拉", "USB-TTL", "I2C", "RS485", "ESP32", "共地"]) {
    assert.match(hardwareText, new RegExp(keyword), keyword);
  }
  assert.equal(plan.days.find((day) => day.weekNumber === 9).tasks.some((task) => task.kind === "hardware"), false);
});
