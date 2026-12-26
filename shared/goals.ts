import { z } from "zod";

export const METADATA_KEY = "session-goals.goals";
export const MAX_GOALS = 12;

export const goalsSchema = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(80),
      status: z.enum(["pending", "active", "blocked", "done"]),
      ask: z.string().trim().min(1).max(200).optional(),
      options: z.array(z.string().trim().min(1).max(60)).max(8).optional(),
      multiple: z.boolean().optional(),
    }),
  )
  .max(MAX_GOALS);

export type Goal = z.infer<typeof goalsSchema>[number];
export type GoalStatus = Goal["status"];

export interface GoalSummary {
  goals: Goal[];
  done: number;
  total: number;
  /** null when every goal is done */
  current: Goal | null;
  /** goals in progress at the same time, in order */
  active: Goal[];
  next: Goal | null;
  /** blocked goals that say what they need, in order */
  asking: AskingGoal[];
}

export type AskingGoal = Goal & { ask: string };

/** The message that picked options send. It names the goal when an option alone could belong to another one. */
export function replyFor(goal: Goal, picked: string[], asking: Goal[]): string {
  const list = picked.length > 1 ? `\n${picked.map((option) => `- ${option}`).join("\n")}` : ` ${picked.join()}`;
  return (asking.length > 1 ? `${goal.title}:${list}` : list).trim();
}

/** Length of the goal name that a message starts with, as replyFor writes it. */
function nameLength(goal: Goal, message: string): number {
  const name = `${goal.title}:`;
  return message.startsWith(name) && /\s/.test(message.charAt(name.length)) ? name.length + 1 : 0;
}

/** The longest name counts: "Print: Cover: Yes" is for the goal "Print: Cover", not for "Print". */
function namesOther(goal: Goal, message: string, asking: Goal[]): boolean {
  return asking.some((other) => nameLength(other, message) > nameLength(goal, message));
}

/** The last message that is not for another goal. */
export function replyTo(goal: Goal, sent: string[], asking: Goal[]): string | null {
  return sent.filter((message) => !namesOther(goal, message, asking)).at(-1) ?? null;
}

/** The options that a message from the user picks, also when the message words them a little differently. */
export function chosenOptions(goal: Goal, reply: string, asking: Goal[]): string[] {
  if (namesOther(goal, reply, asking)) return [];
  const options = goal.options ?? [];
  const text = reply.slice(nameLength(goal, reply)).trim();
  const same = [reply.trim(), text].find((it) => options.includes(it));
  if (same !== undefined) return [same];
  // Short options such as "No" must match exactly: "Not yet" contains one.
  const long = (value: string) => value.length > 3;
  if (goal.multiple) {
    const parts = text.split(/[\n,:]/).map((part) => part.replace(/^\s*[-*]\s+/, "").trim());
    const exact = (option: string) => parts.includes(option);
    const found = options.filter((option) => exact(option) || (long(option) && text.includes(option)));
    if (found.length > 0) {
      return found.filter((option) => exact(option) || !found.some((other) => other !== option && other.includes(option)));
    }
  }
  const near = options.filter(
    (option) => long(option) && long(text) && (text.includes(option) || option.includes(text)),
  );
  return near.length === 1 ? near : [];
}

export function summarizeGoals(value: unknown): GoalSummary | null {
  const parsed = goalsSchema.safeParse(value);
  if (!parsed.success || parsed.data.length === 0) return null;
  const goals = parsed.data;
  const find = (status: GoalStatus) => goals.find((goal) => goal.status === status);
  const active = goals.filter((goal) => goal.status === "active");
  const current = active[0] ?? find("blocked") ?? find("pending") ?? null;
  return {
    goals,
    done: goals.filter((goal) => goal.status === "done").length,
    total: goals.length,
    current,
    active,
    asking: goals.filter((goal): goal is AskingGoal => goal.status === "blocked" && goal.ask !== undefined),
    next: goals.find((goal) => goal.status === "pending" && goal !== current) ?? null,
  };
}
