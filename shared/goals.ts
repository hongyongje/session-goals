import { z } from "zod";

export const METADATA_KEY = "session-goals.goals";
export const MAX_GOALS = 12;

export const goalsSchema = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(80),
      status: z.enum(["pending", "active", "blocked", "done"]),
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
    next: goals.find((goal) => goal.status === "pending" && goal !== current) ?? null,
  };
}
