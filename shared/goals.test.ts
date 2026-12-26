import assert from "node:assert/strict";
import { test } from "node:test";
import { chosenOptions, type GoalStatus, replyFor, replyTo, summarizeGoals } from "./goals.ts";

const goals = (...statuses: GoalStatus[]) =>
  statuses.map((status, index) => ({ title: `Goal ${index + 1}`, status }));

test("the active goal is current and the first pending goal is next", () => {
  const summary = summarizeGoals(goals("done", "blocked", "active", "pending", "pending"));
  assert.equal(summary?.current?.title, "Goal 3");
  assert.equal(summary?.next?.title, "Goal 4");
  assert.deepEqual([summary?.done, summary?.total], [1, 5]);
});

test("goals in progress at the same time are all active, and next skips them", () => {
  const summary = summarizeGoals(goals("done", "active", "active", "active", "pending"));
  assert.deepEqual(summary?.active.map((goal) => goal.title), ["Goal 2", "Goal 3", "Goal 4"]);
  assert.equal(summary?.next?.title, "Goal 5");
});

test("without an active goal, a blocked goal is current, then a pending one", () => {
  assert.equal(summarizeGoals(goals("done", "pending", "blocked"))?.current?.status, "blocked");
  const pending = summarizeGoals(goals("done", "pending"));
  assert.equal(pending?.current?.title, "Goal 2");
  assert.equal(pending?.next, null);
});

test("no goal is current when all are done", () => {
  assert.equal(summarizeGoals(goals("done", "done"))?.current, null);
});

test("an empty or malformed list shows nothing", () => {
  for (const value of [undefined, null, [], "x", [{ title: "", status: "done" }], [{ title: "a", status: "?" }]]) {
    assert.equal(summarizeGoals(value), null);
  }
});

test("only blocked goals ask, and a reply names its goal when several ask", () => {
  const ask = { ask: "Approve it", options: ["Approved"] };
  const list = [
    { title: "A", status: "blocked", ...ask },
    { title: "B", status: "active", ...ask },
    { title: "C", status: "blocked" },
  ];
  const [goal, ...rest] = summarizeGoals(list)?.asking ?? [];
  assert.deepEqual([goal?.title, rest.length], ["A", 0]);
  assert.equal(replyFor(goal!, ["Approved"], [goal!]), "Approved");
  assert.equal(replyFor(goal!, ["Approved"], [goal!, goal!]), "A: Approved");
});

test("a message picks the option it names", () => {
  const goal = { title: "Print", status: "blocked" as const, options: ["Print in color", "Print in black"] };
  const other = { title: "Cover", status: "blocked" as const, options: ["Print in color"] };
  const pick = (reply: string) => chosenOptions(goal, reply, [goal, other]);
  assert.deepEqual(pick("Print in color"), ["Print in color"]);
  assert.deepEqual(pick("Print: Print in black"), ["Print in black"]);
  assert.deepEqual(pick("in color"), ["Print in color"]);
  assert.deepEqual(pick("Print in"), []);
  assert.deepEqual(pick("Print in color, Print in black"), []);
  assert.deepEqual(pick("Cover: Print in color"), []);
  assert.deepEqual(pick("What is left?"), []);
  const short = { title: "Send", status: "blocked" as const, options: ["Yes", "No"] };
  assert.deepEqual(chosenOptions(short, "No", [short]), ["No"]);
  assert.deepEqual(chosenOptions(short, "Not yet", [short]), []);
});

test("a goal can take several options in one message", () => {
  const options = ["CI", "Fix the login", "Fix the login page", "Tax, 2026"];
  const goal = { title: "Next", status: "blocked" as const, options, multiple: true };
  const other = { title: "Cover", status: "blocked" as const, options: ["CI"] };
  for (const asking of [[goal], [goal, other]]) {
    for (const picked of [["CI"], ["CI", "Fix the login page"], ["Fix the login", "Fix the login page"], options]) {
      assert.deepEqual(chosenOptions(goal, replyFor(goal, picked, asking), asking), picked);
    }
  }
  assert.equal(replyFor(goal, ["CI", "Fix the login"], [goal]), "- CI\n- Fix the login");
  assert.deepEqual(chosenOptions(goal, "Which: CI, Fix the login page", [goal]), ["CI", "Fix the login page"]);
  assert.deepEqual(chosenOptions(goal, "CI, Fix the login page", [goal]), ["CI", "Fix the login page"]);
  for (const picked of [["CI"], ["CI", "Fix the login"]]) {
    assert.deepEqual(chosenOptions(other, replyFor(goal, picked, [goal, other]), [goal, other]), []);
  }
  assert.deepEqual(chosenOptions(goal, "What is left?", [goal]), []);
});

test("every option that is sent picks itself, also a short one with the goal name", () => {
  const list = [
    { title: "Send", status: "blocked" as const, options: ["Yes", "No"] },
    { title: "Send: Copy", status: "blocked" as const, options: ["Yes", "No", "Send: Copy: A", "Send: Copy: AB"] },
    { title: "배포", status: "blocked" as const, options: ["네", "보류"] },
  ];
  for (const asking of [list, list.slice(0, 1), list.slice(1, 2)]) {
    for (const goal of asking) {
      for (const option of goal.options) {
        const sent = replyFor(goal, [option], asking);
        for (const other of asking) {
          assert.deepEqual(chosenOptions(other, sent, asking), other === goal ? [option] : [], `${other.title} < ${sent}`);
        }
      }
    }
  }
});

test("a reply is the last message that is not for another goal", () => {
  const [a, b] = [
    { title: "A", status: "blocked" as const },
    { title: "B", status: "blocked" as const },
  ];
  assert.equal(replyTo(a, [], [a, b]), null);
  assert.equal(replyTo(a, ["B: Yes"], [a, b]), null);
  assert.equal(replyTo(a, ["A: Yes", "B: No"], [a, b]), "A: Yes");
  assert.equal(replyTo(b, ["A: Yes", "B: No"], [a, b]), "B: No");
  assert.equal(replyTo(a, ["A: Yes", "Wait"], [a, b]), "Wait");
});
