import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleProp, View, ViewStyle } from 'react-native';
import { useColors } from '../lib/theme';

/*
 * Motion and hover for the web version. React Native for Web turns these styles into CSS
 * transitions and keyframes, so they cost no JavaScript per frame. The phone app is unchanged.
 */

export const WEB = Platform.OS === 'web';

const REDUCED_MOTION = WEB && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const MOTION = WEB && !REDUCED_MOTION;

/** Web-only style props (transitions, keyframes, cursor) that React Native's types don't describe. */
export const web = (style: Record<string, unknown>): ViewStyle => (WEB ? (style as ViewStyle) : {});

/** On the web, Pressable's state also says whether the pointer is over it. */
export type PressState = { pressed: boolean; hovered?: boolean };
export const hoverOf = (state: unknown) => WEB && !!(state as PressState).hovered;

export const EASE = 'cubic-bezier(0.2, 0.75, 0.25, 1)';

export const transition = (props = 'background-color, border-color, box-shadow, opacity, transform', ms = 180) =>
  web({ transitionProperty: props, transitionDuration: `${ms}ms`, transitionTimingFunction: EASE });

const keyframes = (from: Record<string, unknown>, to: Record<string, unknown>) => [{ '0%': from, '100%': to }];

const FADE_UP = keyframes({ opacity: 0, transform: [{ translateY: 12 }] }, { opacity: 1, transform: [{ translateY: 0 }] });
const FADE = keyframes({ opacity: 0 }, { opacity: 1 });
const POP = keyframes({ opacity: 0, transform: [{ translateY: 16 }, { scale: 0.97 }] }, { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] });

const animation = (frames: unknown, ms: number, delay = 0) =>
  MOTION ? web({ animationKeyframes: frames, animationDuration: `${ms}ms`, animationDelay: `${delay}ms`, animationFillMode: 'both', animationTimingFunction: EASE }) : {};

/** A page section fading up into place, `index` steps after the first. */
export const enterStyle = (index = 0) => animation(FADE_UP, 480, Math.min(index, 10) * 55);
export const fadeInStyle = (ms = 200) => animation(FADE, ms);
export const popInStyle = () => animation(POP, 280);

/** Wraps a section so it fades up into place when it first appears. */
export function Reveal({ index = 0, style, children }: { index?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return <View style={[style, enterStyle(index)]}>{children}</View>;
}

/** Soft highlight behind a hovered list row, a little wider than the row. */
export function HoverBg({ on, inset = -8 }: { on: boolean; inset?: number }) {
  const c = useColors();
  return (
    <View
      pointerEvents="none"
      style={[
        { position: 'absolute', left: inset, right: inset, top: 2, bottom: 2, borderRadius: 10, backgroundColor: on ? c.sunk : 'transparent' },
        transition('background-color', 140),
      ]}
    />
  );
}

/** Counts up to `target` when it first shows and whenever it changes. Web only. */
export function useCountUp(target: number) {
  const [n, setN] = useState(MOTION ? 0 : target);
  const current = useRef(n);
  useEffect(() => {
    if (!MOTION || current.current === target) return;
    const from = current.current;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 700);
      current.current = Math.round(from + (target - from) * (1 - Math.pow(1 - p, 3)));
      setN(current.current);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return MOTION ? n : target;
}
