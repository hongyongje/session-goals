import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, type View } from "react-native";
import { loopTransform } from "./web";

const NATIVE_DRIVER = Platform.OS !== "web";
const EASE = Easing.out(Easing.quad);

/** True while the system asks for reduced motion, and until the answer is known. */
export function useStill(): boolean {
  const [still, setStill] = useState(true);
  useEffect(() => {
    let mounted = true;
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", setStill);
    AccessibilityInfo.isReduceMotionEnabled().then(
      (value) => mounted && setStill(value),
      () => mounted && setStill(false),
    );
    return () => {
      mounted = false;
      listener.remove();
    };
  }, []);
  return still;
}

/** Follows `target`. The first value is set without a transition. */
export function useTween(target: number, still: boolean, layout = false): Animated.Value {
  const [value] = useState(() => new Animated.Value(target));
  useEffect(() => {
    if (still) {
      value.setValue(target);
      return;
    }
    const animation = Animated.timing(value, {
      toValue: target,
      duration: 450,
      easing: EASE,
      useNativeDriver: NATIVE_DRIVER && !layout,
    });
    animation.start();
    return () => animation.stop();
  }, [value, target, still, layout]);
  return value;
}

/** Same as useTween, as a number for markup that Animated cannot drive. */
export function useTweenNumber(target: number, still: boolean): number {
  const value = useTween(target, still, true);
  const [number, setNumber] = useState(target);
  useEffect(() => {
    const id = value.addListener((event) => setNumber(event.value));
    return () => value.removeListener(id);
  }, [value]);
  return still ? target : number;
}

/** Runs 0 to 1 once each time `trigger` changes to another value, but not on mount. Rests at 1. */
export function usePulse(trigger: unknown, still: boolean, duration: number, delay = 0): Animated.Value {
  const [value] = useState(() => new Animated.Value(1));
  const last = useRef(trigger);
  useLayoutEffect(() => {
    if (last.current === trigger) return;
    last.current = trigger;
    if (still) return;
    value.setValue(0);
    const animation = Animated.timing(value, {
      toValue: 1,
      duration,
      delay,
      easing: EASE,
      useNativeDriver: NATIVE_DRIVER,
    });
    animation.start();
    return () => {
      animation.stop();
      value.setValue(1);
    };
  }, [value, trigger, still, duration, delay]);
  return value;
}

/** True for `duration` after `on` turns true. Stays false when `on` is already true on mount. */
export function useFlash(on: boolean, still: boolean, duration: number): boolean {
  const [visible, setVisible] = useState(false);
  const last = useRef(on);
  useLayoutEffect(() => {
    const started = on && !last.current;
    last.current = on;
    if (!started || still) return;
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), duration);
    return () => {
      clearTimeout(timer);
      setVisible(false);
    };
  }, [on, still, duration]);
  return visible;
}

/** Runs 0 to 1 once after mount. */
export function useRun(duration: number): Animated.Value {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const animation = Animated.timing(value, {
      toValue: 1,
      duration,
      easing: Easing.linear,
      useNativeDriver: NATIVE_DRIVER,
    });
    animation.start();
    return () => animation.stop();
  }, [value, duration]);
  return value;
}

/** Repeats `from` to `to` while mounted. Put `ref` and `transform` on an Animated.View. */
export function useLoop(property: "rotate" | "translateX", from: number, to: number, duration: number) {
  const ref = useRef<View>(null);
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!NATIVE_DRIVER) {
      const css = (at: number) => `${property}(${at}${property === "rotate" ? "deg" : "px"})`;
      return loopTransform(ref.current, css(from), css(to), duration);
    }
    const animation = Animated.loop(
      Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }),
    );
    animation.start();
    return () => animation.stop();
  }, [value, property, from, to, duration]);
  const inputRange = [0, 1];
  const transform =
    property === "rotate"
      ? [{ rotate: value.interpolate({ inputRange, outputRange: [`${from}deg`, `${to}deg`] }) }]
      : [{ translateX: value.interpolate({ inputRange, outputRange: [from, to] }) }];
  return { ref, transform };
}
