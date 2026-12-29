import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardHeight } from '@shared/hooks/useKeyboardHeight';
import { Icon } from '@shared/components/primitives/Icon';
import { LX, Layout, Spacing, Typography } from '@theme';

interface ScreenProps {
  children: ReactNode;
  /** Large screen title shown in a header band. */
  title?: string;
  subtitle?: string;
  /** Element pinned to the right of the title (e.g. an online toggle). */
  headerRight?: ReactNode;
  /** Shows a back button before the title (screens pushed over the tabs). */
  onBack?: () => void;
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
  onBack,
  scroll = true,
  refreshing,
  onRefresh,
  flush,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  // Android no longer shrinks the window for the keyboard; without this the last
  // fields and the button under them cannot be scrolled into view.
  const keyboard = useKeyboardHeight();

  const header = title ? (
    <View style={[styles.header, flush && styles.headerFlush]}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={8} style={styles.back} accessibilityRole="button" accessibilityLabel="Back">
          <Icon name="chevron-left" color={LX.ink} />
        </Pressable>
      ) : null}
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
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: padding, paddingBottom: Spacing.xxxl + keyboard },
        ]}
        showsVerticalScrollIndicator={false}
        // So a Save button works on the first tap while the keyboard is open.
        keyboardShouldPersistTaps="handled"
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
  back: { width: Layout.minTapTarget, height: Layout.minTapTarget, justifyContent: 'center' },
  title: { ...Typography.display, fontSize: 26, color: LX.ink },
  subtitle: { ...Typography.bodySmall, color: LX.inkMuted, marginTop: 2 },
  content: { gap: Spacing.lg },
});
