import Constants from 'expo-constants';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { BackHandler, Linking, Platform, StyleSheet, Text } from 'react-native';

import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { LX, Typography } from '@theme';

const PACKAGE = Constants.expoConfig?.android?.package ?? 'com.legalx.lawyer';

function openStore() {
  Linking.openURL(`market://details?id=${PACKAGE}`).catch(() =>
    // A phone without the Play Store app still has a browser.
    Linking.openURL(`https://play.google.com/store/apps/details?id=${PACKAGE}`).catch(() => undefined),
  );
}

/** Nothing behind it and no way past it: this build no longer works with the server. */
export function UpdateRequiredScreen() {
  useEffect(() => {
    // It can take the place of the gate that hides the splash.
    SplashScreen.hideAsync().catch(() => undefined);
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });
    return () => back.remove();
  }, []);

  const android = Platform.OS === 'android';
  return (
    <Screen title="Please update" footer={android ? <Button label="Update on Play Store" onPress={openStore} full /> : null}>
      <Text style={styles.body}>
        This version of LegalX for Advocates is too old to work safely. Your orders and earnings are as you left them.
      </Text>
      {android ? null : <Text style={styles.body}>Open the App Store and update the app to continue.</Text>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...Typography.body, color: LX.inkMuted },
});
