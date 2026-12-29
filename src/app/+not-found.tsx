import { useRouter } from 'expo-router';

import { ErrorState } from '@shared/components/feedback/ErrorState';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';

export default function NotFound() {
  const router = useRouter();
  const home = () => router.replace('/(tabs)');
  return (
    <Screen title="Not found" onBack={home} footer={<Button label="Go to home" onPress={home} full />}>
      <ErrorState title="This page does not exist" message="The link may be old." />
    </Screen>
  );
}
