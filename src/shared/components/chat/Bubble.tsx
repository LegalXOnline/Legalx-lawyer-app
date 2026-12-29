import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@shared/components/primitives/Icon';
import { ProgressBar } from '@shared/components/primitives/ProgressBar';
import { LX, Layout, Radii, Spacing, Typography } from '@theme';

/** One message that the server has. */
export function Bubble({
  mine,
  body,
  fileName,
  meta,
  onOpen,
}: {
  mine: boolean;
  body: string | null;
  fileName?: string | null;
  /** When it was sent, and whether it was read. */
  meta: string;
  onOpen?: () => void;
}) {
  const ink = mine ? styles.inkMine : styles.inkTheirs;
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
      {body ? <Text style={[styles.text, ink]} selectable>{body}</Text> : null}
      {fileName ? (
        <Pressable
          style={({ pressed }) => [styles.file, pressed && styles.pressed]}
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={`Open ${fileName}`}
        >
          <Icon name="document" size={20} color={LX.ink} />
          <Text style={[styles.text, ink, styles.fileName]} numberOfLines={2}>{fileName}</Text>
        </Pressable>
      ) : null}
      <Text style={styles.meta}>{meta}</Text>
    </View>
  );
}

/** One message still on this phone. */
export function PendingBubble({
  item,
  onRetry,
  onDiscard,
}: {
  item: { text: string | null; file: { name: string } | null; progress: number | null; status: string; error: string | null };
  onRetry: () => void;
  onDiscard: () => void;
}) {
  return (
    <View style={[styles.bubble, styles.mine, styles.pending]}>
      <Text style={[styles.text, styles.inkMine]}>{item.text ?? item.file?.name}</Text>
      {item.progress !== null ? <ProgressBar value={item.progress} /> : null}
      {item.status === 'failed' ? (
        <>
          <Text style={styles.failed} accessibilityRole="alert">Not sent. {item.error}</Text>
          <View style={styles.actions}>
            <Pressable onPress={onRetry} style={styles.action} accessibilityRole="button">
              <Text style={styles.link}>Try again</Text>
            </Pressable>
            <Pressable onPress={onDiscard} style={styles.action} accessibilityRole="button">
              <Text style={styles.discard}>Discard</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <Text style={styles.meta}>{item.progress !== null ? 'Uploading…' : 'Sending…'}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '84%', borderRadius: Radii.card, padding: Spacing.md, gap: Spacing.xs },
  mine: { alignSelf: 'flex-end', backgroundColor: LX.goldSoft },
  theirs: { alignSelf: 'flex-start', backgroundColor: LX.surface },
  pending: { minWidth: '50%' },
  text: { ...Typography.body },
  inkMine: { color: LX.ink },
  inkTheirs: { color: LX.ink },
  file: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: Layout.minTapTarget },
  pressed: { opacity: 0.7 },
  fileName: { flexShrink: 1, textDecorationLine: 'underline' },
  meta: { ...Typography.bodySmall, color: LX.inkMuted },
  failed: { ...Typography.bodySmall, color: LX.onDangerSoft },
  actions: { flexDirection: 'row', gap: Spacing.xl },
  action: { minHeight: Layout.minTapTarget, justifyContent: 'center' },
  link: { ...Typography.label, color: LX.goldText },
  discard: { ...Typography.label, color: LX.inkMuted },
});
