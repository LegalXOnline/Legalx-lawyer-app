import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LX, Layout, Spacing, Typography } from '@theme';

interface ScreenProps {
  children: ReactNode;
  /** Large screen title shown in a header band. */
  title?: string;
  subtitle?: string;
  /** Element pinned to the right of the title (e.g. an online toggle). */
  headerRight?: ReactNode;
  /** Scrollable body (default true). Set false for screens that own their list. */
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Remove the default horizontal padding (for edge-to-edge lists). */
  flush?: boolean;
}

/**
 * The standard screen shell: safe-area top inset, dark ground, an optional
 * title header, and pull-to-refresh. The bottom inset is left to the tab bar.
 */
export function Screen({
  children,
  title,
  subtitle,
  headerRight,
  scroll = true,
  refreshing,
  onRefresh,
  flush,
}: ScreenProps) {
  const insets = useSafeAreaInsets();

  const header = title ? (
    <View style={[styles.header, flush && styles.headerFlush]}>
      <View style={styles.headerText}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {headerRight}
    </View>
  ) : null;

  const padding = flush ? undefined : Layout.screenPaddingH;

  if (!scroll) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + Spacing.sm }]}>
        {header}
        <View style={{ flex: 1, paddingHorizontal: padding }}>{children}</View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + Spacing.sm }]}>
      {header}
      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: padding }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={!!refreshing}
              onRefresh={onRefresh}
              tintColor={LX.gold}
              colors={[LX.gold]}
            />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: LX.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Layout.screenPaddingH,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  headerFlush: {},
  headerText: { flex: 1 },
  title: { ...Typography.display, fontSize: 26, color: LX.ink },
  subtitle: { ...Typography.bodySmall, color: LX.inkMuted, marginTop: 2 },
  content: { paddingBottom: Spacing.xxxl, gap: Spacing.lg },
});
