import type { PluginServerContext } from "@getpaseo/plugin/server";
import { GOALS_INSTRUCTIONS, goalsTool } from "./server/goals-tool";

export default function contribute(server: PluginServerContext) {
  server.addHook("agent.open.before", async ({ request }) => {
    const { tools, disabledTools, appendSystemPrompt } = request.capabilities;
    if (request.background || !tools || disabledTools.includes(goalsTool.name)) return;
    return {
      ...request,
      tools: [...request.tools, goalsTool],
      ...(appendSystemPrompt
        ? { appendSystemPrompt: [...(request.appendSystemPrompt ?? []), GOALS_INSTRUCTIONS] }
        : {}),
    };
  });
  return () => {};
}
