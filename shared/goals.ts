import { z } from "zod";

export const METADATA_KEY = "session-goals.goals";
export const MAX_GOALS = 12;

export const goalsSchema = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(80),
      status: z.enum(["pending", "active", "blocked", "done"]),
      ask: z.string().trim().min(1).max(200).optional(),
      options: z.array(z.string().trim().min(1).max(60)).max(4).optional(),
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

/** The message an option sends. It names the goal when the option alone could belong to another one. */
export function replyFor(goal: Goal, option: string, asking: Goal[]): string {
  return asking.length > 1 ? `${goal.title}: ${option}` : option;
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
