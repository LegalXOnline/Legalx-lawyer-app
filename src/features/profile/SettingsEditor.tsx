import { useFocusEffect, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { useLawyer } from '@providers/LawyerProvider';
import { getLawyerSettings, updateLawyerSettings } from '@services/lawyer.service';
import type { LawyerSettings } from '@services/lawyer.service';
import { LoadFailure } from '@shared/components/feedback/LoadFailure';
import { Notice } from '@shared/components/feedback/Notice';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { useAction } from '@shared/hooks/useAction';
import { useResource } from '@shared/hooks/useResource';
import { useUnsavedGuard } from '@shared/hooks/useUnsavedGuard';
import { createResource } from '@shared/resource';
import { toast } from '@shared/toast';

import type { FormCheck } from './settingsForm';

interface FormProps<D> {
  title: string;
  /** The form's fields, from what the server has. */
  toDraft: (saved: LawyerSettings) => D;
  check: (saved: LawyerSettings, draft: D) => FormCheck;
  children: (form: {
    draft: D;
    set: (change: Partial<D>) => void;
    errors: Record<string, string>;
  }) => ReactNode;
}

/** Loads the settings, edits one part of them, and saves only what changed. */
export function SettingsEditor<D extends object>(props: FormProps<D>) {
  const router = useRouter();
  const onBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/profile' as Href);
  }, [router]);
  const settings = useMemo(() => createResource(getLawyerSettings), []);
  const { data, error } = useResource(settings);
  useFocusEffect(
    useCallback(() => {
      // Once only: a second read would throw away what is being typed.
      if (!settings.getSnapshot().data) void settings.load();
    }, [settings]),
  );
  if (!data) {
    return (
      <Screen title={props.title} onBack={onBack}>
        {error ? <LoadFailure error={error} what="your settings" onRetry={() => void settings.load()} /> : <ListSkeleton />}
      </Screen>
    );
  }
  return <Fields {...props} saved={data} onBack={onBack} />;
}

function Fields<D extends object>({ title, toDraft, check, children, saved, onBack }: FormProps<D> & { saved: LawyerSettings; onBack: () => void }) {
  const { refresh } = useLawyer();
  const [draft, setDraft] = useState(() => toDraft(saved));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const saving = useAction();

  const now = check(saved, draft);
  const dirty = !now.ok || Object.keys(now.patch).length > 0;
  const leave = useUnsavedGuard(dirty, onBack, saving.busy);

  const set = (change: Partial<D>) => {
    setDraft((d) => ({ ...d, ...change }));
    setErrors({});
  };
  const save = () => {
    if (!now.ok) return setErrors(now.errors);
    void saving.run(async () => {
      await updateLawyerSettings(now.patch);
      void refresh();
      toast('Saved');
      onBack();
    });
  };

  return (
    <Screen
      title={title}
      onBack={leave}
      footer={
        <>
          {saving.error ? <Notice text={saving.error} /> : null}
          {Object.keys(errors).length > 0 ? <Notice text="Check the fields marked in red." /> : null}
          <Button label="Save" onPress={save} disabled={!dirty} loading={saving.busy} full />
        </>
      }
    >
      {children({ draft, set, errors })}
    </Screen>
  );
}
