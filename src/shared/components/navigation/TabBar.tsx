import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { orderAlerts } from '@features/orders/alerts';
import { useWork } from '@providers/WorkProvider';
import { Icon } from '@shared/components/primitives/Icon';
import type { IconName } from '@shared/components/primitives/Icon';
import { selectionTap } from '@shared/haptics';
import { useResource } from '@shared/hooks/useResource';
import { LX, Radii, Spacing, Typography } from '@theme';

const META: Record<string, { label: string; icon: IconName; spoken?: string }> = {
  index: { label: 'Home', icon: 'home' },
  consultations: { label: 'Consults', icon: 'chat', spoken: 'Consultations' },
  documents: { label: 'Documents', icon: 'document' },
  earnings: { label: 'Earnings', icon: 'earnings' },
  profile: { label: 'Profile', icon: 'profile' },
};

/** Material's navigation bar: a tonal pill marks the tab that is open. */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  // Orders that need something from the lawyer; Home lists them.
  const { orders, feed } = useWork();
  const waiting = orderAlerts(useResource(orders).data ?? [], useResource(feed).data?.notifications ?? []).length;

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, Spacing.sm) }]} accessibilityRole="tablist">
      {state.routes.map((route, index) => {
        const meta = META[route.name];
        if (!meta) return null;
        const focused = state.index === index;
        const color = focused ? LX.goldText : LX.inkMuted;
        const badge = route.name === 'index' ? waiting : 0;
        const name = meta.spoken ?? meta.label;

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (focused || event.defaultPrevented) return;
          selectionTap();
          navigation.navigate(route.name);
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={badge ? `${name}, ${badge} order${badge === 1 ? '' : 's'} needing action` : name}
          >
            <View style={[styles.pill, focused && styles.pillOn]}>
              <Icon name={meta.icon} color={color} size={24} strokeWidth={focused ? 2.4 : 2} />
              {badge ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText} maxFontSizeMultiplier={1.2}>{badge > 99 ? '99+' : badge}</Text>
                </View>
              ) : null}
            </View>
            {/* Five labels share the width, so they grow only as far as they fit. */}
            <Text style={[styles.label, { color }]} maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{meta.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: LX.surfaceSunken, paddingTop: Spacing.md },
  tab: { flex: 1, alignItems: 'center', gap: Spacing.xs, minHeight: 56 },
  pressed: { opacity: 0.7 },
  pill: { width: 56, height: 32, borderRadius: Radii.pill, alignItems: 'center', justifyContent: 'center' },
  pillOn: { backgroundColor: LX.goldSoft },
  label: { ...Typography.labelSmall },
  badge: {
    position: 'absolute',
    top: -2,
    left: 30,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: Radii.pill,
    backgroundColor: LX.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { ...Typography.labelSmall, lineHeight: 16, letterSpacing: 0, color: LX.onGold },
});
