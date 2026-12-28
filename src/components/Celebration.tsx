import { useAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useStore } from '../lib/store';
import { useColors } from '../lib/theme';

type Burst = { key: number; x: number; y: number };
const Ctx = createContext<(x: number, y: number) => void>(() => {});
export const useCelebrate = () => useContext(Ctx);

/** Plays Roster's signature sound: the completion chime, also used for notifications. */
const ChimeCtx = createContext<() => void>(() => {});
export const useChime = () => useContext(ChimeCtx);

const chimeSound = require('../../assets/sounds/complete.wav');
const NATIVE = Platform.OS !== 'web';

/** Plays the reward when a task is completed: confetti, a short chime and a haptic tap. */
export function CelebrationProvider({ children }: { children: React.ReactNode }) {
  const { sound } = useStore();
  const player = useAudioPlayer(chimeSound);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const reduceMotion = useRef(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduceMotion.current = v)).catch(() => {});
  }, []);

  const chime = useCallback(() => {
    if (!sound) return;
    try {
      player.seekTo(0);
      player.play();
    } catch {
      // sound is a nice-to-have
    }
  }, [player, sound]);

  const celebrate = useCallback(
    (x: number, y: number) => {
      if (NATIVE) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      chime();
      if (!reduceMotion.current) setBursts((b) => [...b, { key: Date.now() + Math.random(), x, y }]);
    },
    [chime],
  );

  return (
    <ChimeCtx.Provider value={chime}>
      <Ctx.Provider value={celebrate}>
        {children}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {bursts.map((b) => (
            <ConfettiBurst key={b.key} x={b.x} y={b.y} onDone={() => setBursts((all) => all.filter((o) => o.key !== b.key))} />
          ))}
        </View>
      </Ctx.Provider>
    </ChimeCtx.Provider>
  );
}

function ConfettiBurst({ x, y, onDone }: { x: number; y: number; onDone: () => void }) {
  const c = useColors();
  const t = useRef(new Animated.Value(0)).current;
  const colors = [c.acc, c.ok, c.warn, c.hold, c.bad];
  const pieces = useRef(
    Array.from({ length: 46 }, () => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2;
      const speed = 120 + Math.random() * 190;
      return {
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed,
        rot: (Math.random() - 0.5) * 900,
        w: 5 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        color: Math.floor(Math.random() * 5),
      };
    }),
  ).current;

  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 1300, easing: Easing.linear, useNativeDriver: NATIVE }).start(onDone);
  }, [t, onDone]);

  const gravity = 420;
  return (
    <>
      {pieces.map((p, i) => {
        // position along a simple ballistic curve, sampled for interpolate()
        const steps = [0, 0.2, 0.4, 0.6, 0.8, 1];
        const ys = steps.map((s) => p.dy * s + gravity * s * s);
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: p.w,
              height: p.h,
              borderRadius: 1,
              backgroundColor: colors[p.color],
              opacity: t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0.9, 0] }),
              transform: [
                { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
                { translateY: t.interpolate({ inputRange: steps, outputRange: ys }) },
                { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.rot}deg`] }) },
              ],
            }}
          />
        );
      })}
    </>
  );
}
