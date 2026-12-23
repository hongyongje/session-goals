import {
  type PluginChatFooterItemProps,
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
  useAgent,
  useTranslation,
} from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { Text, View } from "react-native";
import {
  type GoalStatus,
  type GoalSummary,
  METADATA_KEY,
  summarizeGoals,
} from "../shared/goals";
import { messages } from "./messages";

type Colors = PluginChatFooterItemProps["theme"]["colors"];

// Themes have no "in progress" color, and accent looks like the warning color in orange themes.
const ACTIVE_COLOR = "#4a94dc";

const STATUS_ICON: Record<GoalStatus, string> = {
  pending: "Circle",
  active: "CircleDot",
  blocked: "CircleAlert",
  done: "CircleCheck",
};

function statusColor(colors: Colors, status: GoalStatus): string {
  if (status === "done") return colors.statusSuccess;
  if (status === "blocked") return colors.statusWarning;
  return status === "active" ? ACTIVE_COLOR : colors.foregroundMuted;
}

function useGoals(agentId: string): GoalSummary | null {
  const value = useAgent(agentId, (agent) => agent.metadata[METADATA_KEY]);
  return useMemo(() => summarizeGoals(value), [value]);
}

function ringSvg({ done, total, current }: GoalSummary, colors: Colors): string {
  const length = 2 * Math.PI * 5.5;
  const color = statusColor(colors, current ? (current.status === "blocked" ? "blocked" : "active") : "done");
  const mark = !current
    ? '<path d="m4.4 7.2 1.8 1.8 3.4-3.8" stroke-width="1.6"/>'
    : current.status === "blocked"
      ? '<path d="M7 4.2v3.4M7 9.6v.2" stroke-width="1.6"/>'
      : "";
  const arc =
    done > 0
      ? `<circle cx="7" cy="7" r="5.5" stroke-width="2" stroke-linecap="butt" stroke-dasharray="${(length * done) / total} ${length}" transform="rotate(-90 7 7)"/>`
      : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" fill="none" stroke="${color}" stroke-linecap="round"><circle cx="7" cy="7" r="5.5" stroke="${colors.foregroundMuted}" stroke-opacity="0.35" stroke-width="2"/>${arc}${mark}</svg>`;
}

function GoalsPopover({ agentId, theme }: PluginComposerPillPopoverProps) {
  const summary = useGoals(agentId);
  const { t } = useTranslation(messages);
  const { colors, fontSize } = theme;
  if (!summary) return null;
  return (
    <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 14, gap: 10 }}>
      <Text style={{ color: colors.foreground, fontSize: fontSize?.base ?? 14, fontWeight: "600" }}>
        {t("heading", { done: summary.done, total: summary.total })}
      </Text>
      {summary.goals.map((goal, index) => (
        <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Icon name={STATUS_ICON[goal.status]} size={15} color={statusColor(colors, goal.status)} />
          <Text
            style={{
              flex: 1,
              color: goal.status === "done" ? colors.foregroundMuted : colors.foreground,
              fontSize: fontSize?.base ?? 14,
              fontWeight: goal === summary.current ? "600" : "400",
            }}
          >
            {goal.title}
          </Text>
          <Text
            style={{
              color: goal.status === "pending" ? colors.foregroundMuted : statusColor(colors, goal.status),
              fontSize: fontSize?.sm ?? 12,
            }}
          >
            {t(goal.status)}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

export function GoalsPill({ agentId, theme, openPopover }: PluginComposerPillItemProps) {
  const summary = useGoals(agentId);
  const { t } = useTranslation(messages);
  const { colors } = theme;
  const icon = useMemo(() => (summary ? { svg: ringSvg(summary, colors) } : null), [summary, colors]);
  if (!summary || !icon) return null;
  const { done, total, current } = summary;
  const name = current?.title ?? t("allDone");
  return (
    <ComposerPill
      icon={icon}
      label={`${done}/${total} ${name}`}
      title={`${t("heading", { done, total })} · ${current ? `${t(current.status)}: ` : ""}${name}`}
      onPress={() => openPopover(GoalsPopover)}
    />
  );
}

export function GoalsLine({ agentId, theme, layout }: PluginChatFooterItemProps) {
  const summary = useGoals(agentId);
  const { t } = useTranslation(messages);
  if (!summary) return null;
  const { colors, fontSize } = theme;
  const { goals, done, total, current, next } = summary;
  const size = fontSize?.sm ?? 12;
  const fixed = { flexShrink: 0, fontSize: size };
  const muted = { ...fixed, color: colors.foregroundMuted };
  const lead = t(!current ? "done" : current.status === "blocked" ? "blocked" : "now");
  const leadColor = statusColor(colors, !current ? "done" : current.status === "blocked" ? "blocked" : "active");
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
        minHeight: 38,
        marginTop: 10,
        paddingHorizontal: 4,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.border,
      }}
    >
      <Text style={{ ...fixed, color: leadColor }}>{lead}</Text>
      <Text
        numberOfLines={1}
        style={{ flexShrink: 1, color: colors.foreground, fontSize: size, fontWeight: "600" }}
      >
        {current?.title ?? t("allDoneLine", { total })}
      </Text>
      {next && !layout.compact ? (
        <>
          <Text style={{ ...muted, marginLeft: 12 }}>{t("next")}</Text>
          <Text numberOfLines={1} style={{ ...muted, flexShrink: 1 }}>
            {next.title}
          </Text>
        </>
      ) : null}
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: "row", flexShrink: 0, gap: 2 }}>
        {goals.map((goal, index) => (
          <View
            key={index}
            style={{
              width: goals.length > 7 ? 6 : 11,
              height: 5,
              backgroundColor: statusColor(colors, goal.status),
              opacity: goal.status === "pending" ? 0.35 : 1,
            }}
          />
        ))}
      </View>
      <Text style={muted}>
        {done}/{total}
      </Text>
    </View>
  );
}
