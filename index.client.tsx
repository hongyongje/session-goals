import type { PluginClientContext } from "@getpaseo/plugin/client";
import { GoalsLine, GoalsPill } from "./client/goals";
import { messages } from "./client/messages";

export default function contribute(client: PluginClientContext) {
  client.addComposerPillItem({ id: "goals", title: messages.message("title"), Component: GoalsPill });
  client.addChatFooterItem({ id: "goals", Component: GoalsLine });
  return () => {};
}
