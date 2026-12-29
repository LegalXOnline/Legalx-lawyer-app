import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { orderAlerts } from '@features/orders/alerts';
import { useWork } from '@providers/WorkProvider';
import { Icon } from '@shared/components/primitives/Icon';
import type { IconName } from '@shared/components/primitives/Icon';
import { useResource } from '@shared/hooks/useResource';
import { LX, Spacing, Typography } from '@theme';

const META: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Home', icon: 'home' },
  consultations: { label: 'Consults', icon: 'chat' },
  documents: { label: 'Documents', icon: 'document' },
  earnings: { label: 'Earnings', icon: 'earnings' },
  profile: { label: 'Profile', icon: 'profile' },
};

/** Custom dark tab bar — gold marks the active tab; dark text never on gold here. */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  // Orders that need something from the lawyer; Home lists them.
  const { orders, feed } = useWork();
  const waiting = orderAlerts(useResource(orders).data ?? [], useResource(feed).data?.notifications ?? []).length;

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, Spacing.sm) }]}>
      {state.routes.map((route, index) => {
        const meta = META[route.name];
        if (!meta) return null;
        const focused = state.index === index;
        const color = focused ? LX.goldText : LX.inkFaint;
        const badge = route.name === 'index' ? waiting : 0;

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            style={styles.tab}
            accessibilityRole="button"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={badge ? `${meta.label}, ${badge} order${badge === 1 ? '' : 's'} needing action` : meta.label}
          >
            <View>
              <Icon name={meta.icon} color={color} size={22} strokeWidth={focused ? 2.4 : 2} />
              {badge ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.label, { color }]}>{meta.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: LX.surfaceSunken,
    borderTopWidth: 1,
    borderTopColor: LX.border,
    paddingTop: Spacing.sm,
  },
  tab: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: Spacing.xs },
  label: { ...Typography.labelSmall, fontSize: 10 },
  badge: {
    position: 'absolute',
    top: -4,
    left: 14,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: LX.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { ...Typography.labelSmall, fontSize: 10, lineHeight: 14, letterSpacing: 0, color: LX.onGold },
});
