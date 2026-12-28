import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayout } from '../lib/layout';
import { useStore } from '../lib/store';
import { useColors } from '../lib/theme';
import { useChime } from './Celebration';

export function Toast() {
  const { toast, hideToast, undo } = useStore();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { desktop } = useLayout();
  const chime = useChime();
  const a = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return;
    if (toast.chime) chime();
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 180, useNativeDriver: Platform.OS !== 'web' }).start();
    const t = setTimeout(hideToast, toast.undo ? 4500 : 2400);
    return () => clearTimeout(t);
    // Only a new toast should chime, not a change of sound setting while one is showing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast, a, hideToast]);

  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: desktop ? 28 : insets.bottom + 70, alignItems: 'center' }}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={{
          opacity: a,
          transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          backgroundColor: c.ink,
          paddingHorizontal: 16,
          paddingVertical: 11,
          borderRadius: 12,
          maxWidth: '92%',
        }}
      >
        <Text style={{ color: c.bg, fontSize: 14, flexShrink: 1 }}>{toast.msg}</Text>
        {toast.undo && (
          <Pressable onPress={undo} hitSlop={10} accessibilityRole="button" accessibilityLabel="Undo">
            <Text style={{ color: c.bg, fontWeight: '700', textDecorationLine: 'underline' }}>Undo</Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}
