import {
  type PluginChatFooterItemProps,
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
  useAgent,
  usePaseo,
  useTranslation,
} from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Animated, Platform, Pressable, Text, View } from "react-native";
import {
  type AskingGoal,
  chosenOptions,
  type GoalStatus,
  type GoalSummary,
  METADATA_KEY,
  replyFor,
  replyTo,
  summarizeGoals,
} from "../shared/goals";
import { messages } from "./messages";
import { useFlash, useLoop, usePulse, useRun, useStill, useTween, useTweenNumber } from "./motion";
import { showLastReply } from "./web";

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

/** True while the agent works on the current goal. */
function useFlowing(agentId: string, summary: GoalSummary | null, still: boolean): boolean {
  const running = useAgent(agentId, (agent) => agent.status === "running");
  return !still && running === true && summary?.current?.status === "active";
}

const RING = 'cx="7" cy="7" r="5.5" stroke-width="2"';
const RING_LENGTH = 2 * Math.PI * 5.5;

function svg(body: string): { svg: string } {
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" fill="none" stroke-linecap="round">${body}</svg>`,
  };
}

interface RingState {
  summary: GoalSummary;
  colors: Colors;
  flowing: boolean;
  still: boolean;
}

// The host mounts the icon by component identity, so the changing values come through context.
const RingContext = createContext<RingState | null>(null);

function Ring({ size, state }: { size: number; state: RingState }) {
  const { summary, colors, flowing, still } = state;
  const { done, total, current } = summary;
  const ratio = useTweenNumber(done / total, still);
  const check = useTweenNumber(current ? 0 : 1, still);
  const color = statusColor(colors, current ? (current.status === "blocked" ? "blocked" : "active") : "done");
  const arc =
    ratio > 0
      ? `<circle ${RING} stroke="${color}" stroke-linecap="butt" stroke-dasharray="${RING_LENGTH * ratio} ${RING_LENGTH}" transform="rotate(-90 7 7)"/>`
      : "";
  const mark =
    current?.status === "blocked"
      ? `<path d="M7 4.2v3.4M7 9.6v.2" stroke="${color}" stroke-width="1.6"/>`
      : check > 0
        ? `<path d="m4.4 7.2 1.8 1.8 3.4-3.8" stroke="${color}" stroke-width="1.6" stroke-dasharray="${8 * check} 8"/>`
        : "";
  return (
    <View style={{ width: size, height: size }}>
      <Icon
        icon={svg(`<circle ${RING} stroke="${colors.foregroundMuted}" stroke-opacity="0.35"/>${arc}${mark}`)}
        size={size}
      />
      {flowing ? <RingLight size={size} color={colors.foreground} /> : null}
    </View>
  );
}

function RingLight({ size, color }: { size: number; color: string }) {
  const { ref, transform } = useLoop("rotate", 0, 360, 1500);
  const icon = useMemo(
    () => svg(`<circle ${RING} stroke="${color}" stroke-linecap="butt" stroke-dasharray="5 ${RING_LENGTH}"/>`),
    [color],
  );
  return (
    <Animated.View
      ref={ref}
      style={{
        position: "absolute",
        width: size,
        height: size,
        opacity: 0.75,
        transform,
      }}
    >
      <Icon icon={icon} size={size} />
    </Animated.View>
  );
}

function RingIcon({ size }: { size: number }) {
  const state = useContext(RingContext);
  return state ? <Ring size={size} state={state} /> : null;
}

interface GoalAskProps {
  agentId: string;
  goal: AskingGoal;
  asking: AskingGoal[];
  theme: PluginChatFooterItemProps["theme"];
  size: number;
  onSent?: () => void;
  children?: ReactNode;
}

/**
 * What the user sent while a goal asks, in order, from the chat, another plugin's buttons or this one.
 * It clears at the end of the turn: a goal that is still blocked then needs another reply.
 */
function useSent(agentId: string): [string[], Dispatch<SetStateAction<string[]>>] {
  const paseo = usePaseo();
  const running = useAgent(agentId, (agent) => agent.status === "running") === true;
  const [sent, setSent] = useState<string[]>([]);
  const wasRunning = useRef(running);
  useEffect(() => {
    if (wasRunning.current && !running) setSent([]);
    wasRunning.current = running;
  }, [running]);
  useEffect(() => {
    const { timeline } = paseo.agents.ref(agentId);
    let mounted = true;
    const stop = timeline.subscribe(({ event }) => {
      if (event.type !== "timeline" || event.item.type !== "user_message") return;
      const { text } = event.item;
      setSent((before) => [...before, text]);
    });
    // Opened during the turn that the reply started, such as on a second device.
    if (wasRunning.current) {
      timeline.refetch({ direction: "tail", limit: 1, wholeTurns: true }).then(
        ({ entries }) => {
          let texts: string[] = [];
          for (const { item } of entries) {
            if (item.type === "user_message") texts.push(item.text);
            else if (item.type === "tool_call" && item.name.endsWith("goals_set")) texts = [];
          }
          if (mounted && wasRunning.current) setSent((after) => [...texts, ...after]);
        },
        () => {},
      );
    }
    return () => {
      mounted = false;
      stop();
    };
  }, [paseo, agentId]);
  return [sent, setSent];
}

/**
 * The user's messages that wait for the turn to end, also those sent from another view or device. After
 * a stop they wait for the next message instead, so the replies open again.
 */
function useQueued(agentId: string): string[] {
  const paseo = usePaseo();
  const [queued, setQueued] = useState<string[]>([]);
  useEffect(() => {
    try {
      return paseo.agents.ref(agentId).queue.subscribe(
        ({ items }) =>
          setQueued(items.filter((item) => item.sender.kind === "user" && !item.held).map((item) => item.text)),
        { onError: () => {} },
      );
    } catch {
      // An older or disconnected host has no queue to read. The replies work without the mark.
    }
  }, [paseo, agentId]);
  return queued;
}

interface OptionButtonProps {
  option: string;
  /** Ticked in a goal that takes several options, before it is sent. */
  picked: boolean | null;
  /** The options that were sent. */
  chosen: string[];
  colors: Colors;
  size: number;
  still: boolean;
  onPress: () => void;
}

function OptionButton({ option, picked, chosen, colors, size, still, onPress }: OptionButtonProps) {
  const sent = chosen.length > 0;
  const on = chosen.includes(option);
  const marked = on || (!sent && picked === true);
  const color = on ? colors.statusSuccess : ACTIVE_COLOR;
  const opacity = useTween(sent && !on ? 0.4 : 1, still);
  const fill = useTween(marked ? 0.2 : 0, still);
  const pop = usePulse(on, still, 420);
  const scale = on ? pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 1.07, 1] }) : 1;
  const icon = on ? "Check" : picked === null || sent ? null : picked ? "SquareCheck" : "Square";
  return (
    <Animated.View style={{ maxWidth: "100%", opacity, transform: [{ scale }] }}>
      <Pressable
        accessibilityRole={picked === null ? "button" : "checkbox"}
        aria-checked={picked === null ? undefined : marked}
        aria-selected={picked === null ? on : undefined}
        aria-disabled={sent}
        disabled={sent}
        onPress={onPress}
        style={({ pressed }) => ({
          minHeight: 32,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingHorizontal: 11,
          paddingVertical: 6,
          borderRadius: 6,
          borderWidth: 1,
          overflow: "hidden",
          borderColor: marked ? color : colors.border,
          backgroundColor: colors.surface2,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Animated.View
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, opacity: fill, backgroundColor: color }}
        />
        {icon ? <Icon name={icon} size={size + 1} color={marked ? color : colors.foregroundMuted} /> : null}
        <Text style={{ flexShrink: 1, color: colors.foreground, fontSize: size }}>{option}</Text>
      </Pressable>
    </Animated.View>
  );
}

/**
 * What a blocked goal needs, and the replies that unblock it. A press sends the reply as the user. A
 * goal that takes several options collects them first and sends them as one message.
 */
function GoalAsk({ agentId, goal, asking, theme, size, onSent, children }: GoalAskProps) {
  const { colors } = theme;
  const { t } = useTranslation(messages);
  const paseo = usePaseo();
  const toast = useToast();
  const still = useStill();
  const [sent, setSent] = useSent(agentId);
  const queued = useQueued(agentId);
  const [ticked, setTicked] = useState<string[]>([]);
  const options = goal.options ?? [];
  const multiple = goal.multiple === true && options.length > 1;
  const picked = options.filter((option) => ticked.includes(option));
  const reply = replyTo(goal, sent, asking);
  const picks = (from: string[]) =>
    from.map((message) => chosenOptions(goal, message, asking)).filter((found) => found.length > 0).at(-1);
  // A waiting message can be about something else, so only one that picks an option counts. Several
  // blocked goals can get a message each, so an older one can hold the answer to this goal.
  const chosen = picks(queued) ?? picks(asking.length > 1 ? sent : reply === null ? [] : [reply]) ?? [];
  async function send(answer: string[]) {
    const text = replyFor(goal, answer, asking);
    setSent((before) => [...before, text]);
    try {
      await paseo.agents.ref(agentId).send(text, { activeTurnBehavior: "queue" });
      setTicked([]);
      onSent?.();
    } catch (error) {
      setSent((before) => before.filter((message) => message !== text));
      toast.error(error instanceof Error ? `${t("sendFailed")}: ${error.message}` : t("sendFailed"));
    }
  }
  function toggle(option: string) {
    setTicked((now) => (now.includes(option) ? now.filter((other) => other !== option) : [...now, option]));
  }
  return (
    <View style={{ gap: 7 }}>
      <Text style={{ color: colors.foreground, fontSize: size, lineHeight: size * 1.5 }}>{goal.ask}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        {options.map((option) => (
          <OptionButton
            key={option}
            option={option}
            picked={multiple ? picked.includes(option) : null}
            chosen={chosen}
            colors={colors}
            size={size}
            still={still}
            onPress={() => (multiple ? toggle(option) : void send([option]))}
          />
        ))}
        {multiple && chosen.length === 0 ? (
          <Pressable
            accessibilityRole="button"
            aria-disabled={picked.length === 0}
            disabled={picked.length === 0}
            onPress={() => void send(picked)}
            style={({ pressed }) => ({
              minHeight: 32,
              justifyContent: "center",
              paddingHorizontal: 13,
              borderRadius: 6,
              backgroundColor: colors.foreground,
              opacity: picked.length === 0 ? 0.35 : pressed ? 0.7 : 1,
            })}
          >
            <Text style={{ color: colors.surface0, fontSize: size, fontWeight: "600" }}>
              {picked.length > 0 ? t("sendCount", { n: picked.length }) : t("send")}
            </Text>
          </Pressable>
        ) : null}
        {children}
      </View>
      {reply !== null && chosen.length === 0 && asking.length === 1 ? (
        <Text numberOfLines={2} style={{ color: colors.foreground, fontSize: size, lineHeight: size * 1.5 }}>
          <Text style={{ color: colors.statusSuccess }}>{`${t("yourReply")}\u2002`}</Text>
          {reply}
        </Text>
      ) : null}
    </View>
  );
}

function GoalsPopover({ agentId, theme, close }: PluginComposerPillPopoverProps) {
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
        <View key={index} style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Icon name={STATUS_ICON[goal.status]} size={15} color={statusColor(colors, goal.status)} />
            <Text
              style={{
                flex: 1,
                color: goal.status === "done" ? colors.foregroundMuted : colors.foreground,
                fontSize: fontSize?.base ?? 14,
                fontWeight: goal === summary.current || goal.status === "active" ? "600" : "400",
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
          {summary.asking.filter((asking) => asking === goal).map((asking) => (
            <View key="ask" style={{ paddingLeft: 25 }}>
              <GoalAsk
                agentId={agentId}
                goal={asking}
                asking={summary.asking}
                theme={theme}
                size={fontSize?.sm ?? 12}
                onSent={summary.asking.length === 1 ? close : undefined}
              />
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const FILL = { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 } as const;
const FLASH_MS = 2600;
const DONE_CHECK =
  '<circle cx="7" cy="7" r="5.5" stroke-width="2"/><path d="m4.4 7.2 1.8 1.8 3.4-3.8" stroke-width="1.6"/>';

/** The light success tint that stays while every goal is done. */
function DoneTint({ on, color, still }: { on: boolean; color: string; still: boolean }) {
  const opacity = useTween(on ? 0.16 : 0, still);
  return <Animated.View style={{ ...FILL, backgroundColor: color, opacity }} />;
}

/**
 * Covers its parent with solid success color from the left, holds, then fades. `children` repeat the
 * content in a color that reads on it. The two opposite shifts keep them in place during the sweep.
 */
function DoneFlash({ color, children }: { color: string; children: ReactNode }) {
  const run = useRun(FLASH_MS);
  const slide = (from: string) =>
    run.interpolate({ inputRange: [0, 0.2, 1], outputRange: [from, "0%", "0%"] });
  const opacity = run.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] });
  return (
    <Animated.View
      style={{ ...FILL, overflow: "hidden", opacity, transform: [{ translateX: slide("-100%") }] }}
    >
      <Animated.View
        style={{ ...FILL, backgroundColor: color, transform: [{ translateX: slide("100%") }] }}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
}

/** Draws over the host pill, which has no color props. The pill below keeps the press and the label. */
function PillDone({ label, colors, size, still }: { label: string; colors: Colors; size: number; still: boolean }) {
  const [on, setOn] = useState(still);
  useEffect(() => setOn(true), []);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      pointerEvents="none"
      style={{ ...FILL, borderRadius: 999, borderWidth: 1, borderColor: colors.statusSuccess, overflow: "hidden" }}
    >
      <DoneTint on={on} color={colors.statusSuccess} still={still} />
      {label ? (
        <DoneFlash color={colors.statusSuccess}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <Icon icon={svg(`<g stroke="${colors.surface0}">${DONE_CHECK}</g>`)} size={14} />
            <Text numberOfLines={1} style={{ color: colors.surface0, fontSize: size }}>
              {label}
            </Text>
          </View>
        </DoneFlash>
      ) : null}
    </View>
  );
}

export function GoalsPill({ agentId, theme, openPopover }: PluginComposerPillItemProps) {
  const summary = useGoals(agentId);
  const { t } = useTranslation(messages);
  const { colors, fontSize } = theme;
  const still = useStill();
  const flowing = useFlowing(agentId, summary, still);
  const ring = useMemo(
    () => (summary ? { summary, colors, flowing, still } : null),
    [summary, colors, flowing, still],
  );
  const allDone = summary !== null && !summary.current;
  const flash = useFlash(allDone, still, FLASH_MS);
  if (!summary) return null;
  const { done, total, current, active } = summary;
  const name = active.length > 1 ? t("activeCount", { n: active.length }) : (current?.title ?? t("allDone"));
  const detail = active.length > 1 ? active.map((goal) => goal.title).join(", ") : name;
  const label = `${done}/${total} ${name}`;
  return (
    <RingContext.Provider value={ring}>
      <View>
        <ComposerPill
          icon={RingIcon}
          label={label}
          title={`${t("heading", { done, total })} · ${current ? `${t(current.status)}: ` : ""}${detail}`}
          onPress={() => openPopover(GoalsPopover)}
        />
        {allDone ? (
          <PillDone label={flash ? label : ""} colors={colors} size={fontSize?.sm ?? 12} still={still} />
        ) : null}
      </View>
    </RingContext.Provider>
  );
}

const LIGHT_WIDTH = 7;

function Fill({ on, color, still }: { on: boolean; color: string; still: boolean }) {
  const scaleX = useTween(on ? 1 : 0, still);
  return (
    <Animated.View
      style={{ ...FILL, backgroundColor: color, transformOrigin: "left", transform: [{ scaleX }] }}
    />
  );
}

function SegmentLight({ width }: { width: number }) {
  const { ref, transform } = useLoop("translateX", -LIGHT_WIDTH, width, 1500);
  return (
    <Animated.View
      ref={ref}
      style={{
        ...FILL,
        right: undefined,
        width: LIGHT_WIDTH,
        backgroundColor: "#fff",
        opacity: 0.6,
        transform,
      }}
    />
  );
}

interface SegmentProps {
  status: GoalStatus;
  index: number;
  narrow: boolean;
  flowing: boolean;
  still: boolean;
  colors: Colors;
  hop?: boolean;
}

function Segment({ status, index, narrow, flowing, still, colors, hop = false }: SegmentProps) {
  const wide = narrow ? 16 : 24;
  const width = useTween(flowing ? wide : narrow ? 6 : 11, still, true);
  const jump = usePulse(hop, still, 400, 550 + index * 80);
  const translateY = jump.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, -5, 0] });
  return (
    <Animated.View style={{ transform: [{ translateY }] }}>
      <Animated.View style={{ width, height: 5, overflow: "hidden" }}>
        <View style={{ ...FILL, backgroundColor: colors.foregroundMuted, opacity: 0.35 }} />
        <Fill
          on={status !== "pending"}
          color={statusColor(colors, status === "blocked" ? "blocked" : "active")}
          still={still}
        />
        <Fill on={status === "done"} color={colors.statusSuccess} still={still} />
        {flowing ? <SegmentLight width={wide} /> : null}
      </Animated.View>
    </Animated.View>
  );
}

/** Names of goals in progress on the line. The rest become "+1". */
const LINE_NAMES = 2;

interface LineRowProps {
  summary: GoalSummary;
  title: string;
  lead: string;
  leadColor: string;
  nextLabel: string | null;
  colors: Colors;
  size: number;
  flowing: boolean;
  still: boolean;
  hop?: boolean;
}

function LineRow(props: LineRowProps) {
  const { summary, title, lead, leadColor, nextLabel, colors, size, flowing, still, hop } = props;
  const { goals, done, total, active, next } = summary;
  const more = active.length - LINE_NAMES;
  const slide = usePulse(title, still, 300);
  const fixed = { flexShrink: 0, fontSize: size };
  const muted = { ...fixed, color: colors.foregroundMuted };
  return (
    <View style={{ minHeight: 36, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 8 }}>
      <Text style={{ ...fixed, color: leadColor }}>{lead}</Text>
      <Animated.Text
        numberOfLines={1}
        style={{
          flexShrink: 1,
          color: colors.foreground,
          fontSize: size,
          fontWeight: "600",
          opacity: slide,
          transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        }}
      >
        {title}
      </Animated.Text>
      {more > 0 ? <Text style={muted}>+{more}</Text> : null}
      {next && nextLabel ? (
        <Text numberOfLines={1} style={{ ...muted, flexShrink: 100, marginLeft: 12 }}>
          {`${nextLabel}\u2002${next.title}`}
        </Text>
      ) : null}
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: "row", flexShrink: 0, gap: 2 }}>
        {goals.map((goal, index) => (
          <Segment
            key={index}
            status={goal.status}
            index={index}
            narrow={goals.length > 7}
            flowing={flowing && goal.status === "active"}
            still={still}
            colors={colors}
            hop={hop}
          />
        ))}
      </View>
      <Text style={muted}>
        {done}/{total}
      </Text>
    </View>
  );
}

function LineFlash({ row }: { row: LineRowProps }) {
  const { colors } = row;
  const [hop, setHop] = useState(false);
  useEffect(() => setHop(true), []);
  const ink = colors.surface0;
  return (
    <DoneFlash color={colors.statusSuccess}>
      <LineRow
        {...row}
        leadColor={ink}
        colors={{ ...colors, foreground: ink, foregroundMuted: ink, statusSuccess: ink }}
        hop={hop}
      />
    </DoneFlash>
  );
}

export function GoalsLine({ agentId, theme, layout }: PluginChatFooterItemProps) {
  const summary = useGoals(agentId);
  const { t } = useTranslation(messages);
  const still = useStill();
  const flowing = useFlowing(agentId, summary, still);
  const allDone = summary !== null && !summary.current;
  const flash = useFlash(allDone, still, FLASH_MS);
  const line = useRef<View>(null);
  if (!summary) return null;
  const { colors, fontSize } = theme;
  const { total, current, active, asking } = summary;
  const state = !current ? "done" : current.status === "blocked" ? "blocked" : "active";
  const row: LineRowProps = {
    summary,
    title:
      active.length > 1
        ? active.slice(0, LINE_NAMES).map((goal) => goal.title).join(" · ")
        : (current?.title ?? t("allDoneLine", { total })),
    lead: t(state === "active" ? "now" : state),
    leadColor: statusColor(colors, state),
    nextLabel: layout.compact ? null : t("next"),
    colors,
    size: fontSize?.sm ?? 12,
    flowing,
    still,
  };
  return (
    <View
      ref={line}
      style={{
        minHeight: 38,
        marginTop: 10,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: allDone ? colors.statusSuccess : colors.border,
        overflow: "hidden",
      }}
    >
      <DoneTint on={allDone} color={colors.statusSuccess} still={still} />
      <LineRow {...row} />
      {asking.map((goal, index) => (
        <View key={`${goal.title} ${goal.ask}`} style={{ paddingHorizontal: 8, paddingBottom: 10, gap: 4 }}>
          {goal !== current ? (
            <Text style={{ color: colors.foreground, fontSize: row.size, fontWeight: "600" }}>
              <Text style={{ color: colors.statusWarning, fontWeight: "400" }}>{`${t("blocked")}\u2002`}</Text>
              {goal.title}
            </Text>
          ) : null}
          <GoalAsk agentId={agentId} goal={goal} asking={asking} theme={theme} size={row.size}>
            {Platform.OS === "web" && index === 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => showLastReply(line.current, `${colors.statusWarning}40`, still)}
                style={{ minHeight: 32, justifyContent: "center" }}
              >
                <Text style={{ color: colors.foregroundMuted, fontSize: row.size, textDecorationLine: "underline" }}>
                  {t("showInChat")}
                </Text>
              </Pressable>
            ) : null}
          </GoalAsk>
        </View>
      ))}
      {flash ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
          pointerEvents="none"
          style={FILL}
        >
          <LineFlash row={row} />
        </View>
      ) : null}
    </View>
  );
}
