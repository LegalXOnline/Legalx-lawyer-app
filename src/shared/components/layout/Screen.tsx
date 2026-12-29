import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@shared/components/primitives/IconButton';
import { useKeyboardHeight } from '@shared/hooks/useKeyboardHeight';
import { LX, Layout, Spacing, Typography } from '@theme';

interface ScreenProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
  /** Element at the right of the title. */
  headerRight?: ReactNode;
  /** Shows a back button before the title (screens pushed over the tabs). */
  onBack?: () => void;
  /** Set false for screens that own their list. */
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** No side padding, for edge-to-edge lists. */
  flush?: boolean;
  /** The screen's main action, kept at the thumb instead of scrolling away. */
  footer?: ReactNode;
}

/** The standard screen: title, body, and the main action at the bottom. */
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
  footer,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  // Android no longer shrinks the window for the keyboard; without this the last
  // fields and the button under them cannot be reached.
  const keyboard = useKeyboardHeight();
  const paddingHorizontal = flush ? 0 : Layout.screenPaddingH;
  // On the tabs the bar below takes the inset; they have neither of these.
  const bottom = keyboard || (onBack || footer ? insets.bottom : 0);

  return (
    <View style={[styles.root, { paddingTop: insets.top + Spacing.sm }]}>
      <View style={[styles.header, onBack && styles.headerPushed]}>
        {onBack ? <IconButton icon="chevron-left" label="Back" onPress={onBack} /> : null}
        <View style={styles.headerText}>
          <Text style={onBack ? styles.titlePushed : styles.title} accessibilityRole="header">{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {headerRight}
      </View>

      {scroll ? (
        <ScrollView
          style={styles.fill}
          contentContainerStyle={[
            styles.content,
            { paddingHorizontal, paddingBottom: Spacing.xxl + (footer ? 0 : bottom) },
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
                progressBackgroundColor={LX.surfaceRaised}
              />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.fill, { paddingHorizontal }]}>{children}</View>
      )}
      {footer ? <View style={[styles.footer, { paddingBottom: Spacing.md + bottom }]}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: LX.bg },
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 64,
    paddingHorizontal: Layout.screenPaddingH,
    paddingBottom: Spacing.sm,
  },
  headerPushed: { paddingLeft: Spacing.xs },
  headerText: { flex: 1 },
  title: { ...Typography.display, color: LX.ink },
  titlePushed: { ...Typography.h1, color: LX.ink },
  subtitle: { ...Typography.bodyMedium, color: LX.inkMuted },
  content: { gap: Spacing.xxl, paddingTop: Spacing.sm },
  footer: { paddingHorizontal: Layout.screenPaddingH, paddingTop: Spacing.md, gap: Spacing.sm },
});
