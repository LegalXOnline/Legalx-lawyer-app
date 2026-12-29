import { Pressable, StyleSheet, View } from 'react-native';

import { useLawyer } from '@providers/LawyerProvider';
import { Notice } from '@shared/components/feedback/Notice';
import { SwitchRow } from '@shared/components/primitives/SwitchRow';
import { LX, Radii, Spacing } from '@theme';

/** The switch that lets clients reach the lawyer, and the truth about whether they can. */
export function OnlineSwitch() {
  const { presence, setOnline, dismissPresenceMessage } = useLawyer();
  const { online, known, saving, unsteady, message } = presence;
  const detail = !known
    ? 'Checking…'
    : saving
      ? online ? 'Going online…' : 'Going offline…'
      : !online
        ? 'Switch on to take consultations.'
        : unsteady
          ? 'Connection is weak. Clients may see you as offline.'
          : 'Keep the app open to be reachable.';
  return (
    <View style={styles.wrap}>
      <View style={[styles.box, online && styles.boxOn]}>
        <SwitchRow
          label={known ? (online ? 'You are online' : 'You are offline') : 'Consultations'}
          detail={detail}
          value={online}
          onToggle={() => setOnline(!online)}
          disabled={!known || saving}
        />
      </View>
      {message ? (
        <Pressable onPress={dismissPresenceMessage} accessibilityHint="Tap to dismiss">
          <Notice text={message} tone="warning" />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.sm },
  box: {
    backgroundColor: LX.surface,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  boxOn: { borderColor: LX.gold },
});
