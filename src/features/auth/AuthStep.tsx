import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';

import { Notice } from '@shared/components/feedback/Notice';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';

/** Every sign-in step: a title, its fields, and one action at the thumb. */
export function AuthStep({
  title,
  subtitle,
  action,
  onAction,
  busy,
  error,
  children,
}: {
  title: string;
  subtitle?: string;
  action: string;
  onAction: () => void;
  busy?: boolean;
  error?: string | null;
  children?: ReactNode;
}) {
  const router = useRouter();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(auth)/login'));
  return (
    <Screen
      title={title}
      subtitle={subtitle}
      onBack={back}
      footer={
        <>
          {error ? <Notice text={error} /> : null}
          <Button label={action} onPress={onAction} loading={busy} full />
        </>
      }
    >
      {children}
    </Screen>
  );
}
