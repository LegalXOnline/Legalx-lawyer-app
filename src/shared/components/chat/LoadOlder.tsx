import { StyleSheet, View } from 'react-native';

import { Button } from '@shared/components/primitives/Button';
import { Spacing } from '@theme';

/** Sits above the oldest message. As the footer of an upside-down list, that is the top. */
export function LoadOlder({ loading, onPress }: { loading: boolean; onPress: () => void }) {
  return (
    <View style={styles.box}>
      <Button label="Load older messages" variant="secondary" onPress={onPress} loading={loading} />
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignSelf: 'center', paddingVertical: Spacing.sm } });
