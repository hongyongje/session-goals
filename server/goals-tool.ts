import { defineAgentTool } from "@getpaseo/plugin/server";
import { z } from "zod";
import { goalsSchema, METADATA_KEY } from "../shared/goals";

export const goalsTool = defineAgentTool({
  name: "goals_set",
  title: "Record session goals",
  description:
    "Record this session's goals for the user, who sees the goals in progress, the next goal and the progress above the message box. Call it at every change of a goal, not once at the end. Each call replaces the whole list, so always send every goal in order. Pass an empty list to clear it.",
  input: z.object({
    goals: goalsSchema.describe(
      "Goals in order. title: the outcome in the user's language, ideally 10 characters or fewer in Korean (about 20 in English), because the pill is narrow. status: pending, active (being worked on right now; more than one only when they really run at the same time), blocked (cannot go on without the user or something outside), or done. For a blocked goal add ask: one short sentence that says what you need from the user or what you are waiting for. When the user can unblock it with a reply, add options: 2 to 4 short replies in the user's own words, such as \"I approved it\" or \"Submit without npm\". A tap sends the option to you as the user's message, so offer only replies you can act on and make each one clear on its own. Set multiple to true when the user may want more than one of them, such as which tasks to do next or which files to include: the user ticks several, up to 8 offered, and sends them as one message. Leave it out when the options exclude each other. When your message also offers choices, such as buttons, send the same text from both, so that a choice made in the message shows as chosen here.",
    ),
  }),
  async execute({ goals }, { agent, paseo }) {
    await paseo.agents.ref(agent.id).setMetadata({ [METADATA_KEY]: goals.length > 0 ? goals : null });
    const done = goals.filter((goal) => goal.status === "done").length;
    return { text: goals.length > 0 ? `Goals recorded: ${done}/${goals.length} done.` : "Goals cleared." };
  },
});

// Claude Code lists attached tools as deferred. Without loading steps, the agent skips the tool.
export const GOALS_INSTRUCTIONS = [
  "The user follows this session's goals in Paseo, above the message box. When a request needs three or more steps, or will take more than a couple of minutes, your first action is to call goals_set with 2 to 7 short goals, even if the steps are simple. If goals_set is only listed as a deferred tool, load it first with ToolSearch, query \"select:mcp__paseo__goals_set\".",
  "Keep the list live. The moment a goal is finished, call goals_set to mark it done and the next one active before you start on the next goal; you can send that call in parallel with the next goal's first tool call. Never save up several finished goals for one update at the end: the user would see no progress until the work is over. Work that runs in parallel, such as subagents or background commands, is several goals and not one: give each piece its own goal, mark all of them active together, and mark each one done as soon as it finishes. Also call it as soon as a goal is blocked, unblocked, added or dropped (a blocked goal says what it needs in ask and, when a reply can unblock it, offers the replies in options, worded exactly like the choices in your message, with multiple set to true when more than one can apply), and once more before your final reply so the list matches what really happened.",
  "When the user moves to a different job, replace the old list. Skip it for quick questions and small edits. Do not mention the tool in your replies.",
].join("\n\n");
