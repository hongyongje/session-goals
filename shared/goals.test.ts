import assert from "node:assert/strict";
import { test } from "node:test";
import { chosenOption, type GoalStatus, replyFor, summarizeGoals } from "./goals.ts";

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
  assert.equal(replyFor(goal!, "Approved", [goal!]), "Approved");
  assert.equal(replyFor(goal!, "Approved", [goal!, goal!]), "A: Approved");
});

test("a message picks the option it names", () => {
  const goal = { title: "Print", status: "blocked" as const, options: ["Print in color", "Print in black"] };
  const other = { title: "Cover", status: "blocked" as const, options: ["Print in color"] };
  const pick = (reply: string) => chosenOption(goal, reply, [goal, other]);
  assert.equal(pick("Print in color"), "Print in color");
  assert.equal(pick("Print: Print in black"), "Print in black");
  assert.equal(pick("in color"), "Print in color");
  assert.equal(pick("Print in"), null);
  assert.equal(pick("Cover: Print in color"), null);
  assert.equal(pick("What is left?"), null);
  const short = { title: "Send", status: "blocked" as const, options: ["Yes", "No"] };
  assert.equal(chosenOption(short, "No", [short]), "No");
  assert.equal(chosenOption(short, "Not yet", [short]), null);
});
