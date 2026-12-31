import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import { chooseRevision, getRoom, replyToRevision } from '@services/orderRoom.service';
import type { FurtherRevision, Revision, RoomActions } from '@services/models';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { Notice } from '@shared/components/feedback/Notice';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { TextField } from '@shared/components/form/TextField';
import { Screen } from '@shared/components/layout/Screen';
import { Section } from '@shared/components/layout/Section';
import { Badge } from '@shared/components/primitives/Badge';
import { Button } from '@shared/components/primitives/Button';
import { mayHaveLanded } from '@shared/errors';
import { dateTime, formatPaise } from '@shared/format';
import { selectionTap } from '@shared/haptics';
import { useAction } from '@shared/hooks/useAction';
import { usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';
import { toast } from '@shared/toast';
import { newId } from '@shared/uuid';
import { LX, Radii, Spacing, Typography } from '@theme';

import { OrderRoute } from './OrderRoute';
import type { OrderRouteProps } from './OrderRoute';
import { PriceForm } from './PriceForm';
import { checkReply, createRequestIds, furtherText, openRevision, revisionLabel } from './roomForms';
import type { Quote as Price } from './roomForms';

export function RevisionScreen() {
  return <OrderRoute title="Revisions">{(p) => <Revisions key={p.orderId} {...p} />}</OrderRoute>;
}

function Revisions({ orderId, onBack }: OrderRouteProps) {
  const router = useRouter();
  const { orders } = useWork();
  const room = useMemo(() => createResource(() => getRoom(orderId)), [orderId]);
  const { data, error } = useResource(room);
  useFocusEffect(
    useCallback(() => {
      void room.load();
    }, [room]),
  );
  const { refreshing, onRefresh } = usePullToRefresh(room.load);

  if (!data) {
    return (
      <Screen title="Revisions" onBack={onBack}>
        {error ? <LoadFailure error={error} what="the revisions" onRetry={() => void room.load()} /> : <ListSkeleton />}
      </Screen>
    );
  }

  const open = openRevision(data.revisions);
  const earlier = data.revisions.filter((r) => r.id !== open?.id);
  const reload = () => Promise.all([room.load(), orders.load()]);
  return (
    <Screen
      title="Revisions"
      subtitle={`${data.freeRevisionsLeft} of ${data.maxRevisions} free ones left`}
      onBack={onBack}
      refreshing={refreshing}
      onRefresh={onRefresh}
      footer={
        data.actions.deliver && open ? (
          <Button label="Deliver corrected file" onPress={() => router.push(`/orders/${orderId}/deliver` as Href)} full />
        ) : null
      }
    >
      {error ? <StaleNotice error={error} /> : null}
      {data.underReview ? (
        <Notice text="LegalX is reviewing this order. You can still message and call the client; everything else waits for the decision." tone="info" />
      ) : null}
      {data.revisions.length === 0 ? (
        <EmptyState icon="document" title="No revisions" message="The client has not asked for a change." />
      ) : null}

      {open ? <RevisionView revision={open} /> : null}
      {data.actions.replyToRevision ? (
        <Reply orderId={orderId} agreed={open?.agreedAs != null} reload={reload} />
      ) : null}
      {data.furtherRevision ? (
        <Further key={data.furtherRevision.id} orderId={orderId} further={data.furtherRevision} actions={data.actions} reload={reload} />
      ) : null}
      {earlier.length > 0 ? (
        <Section title={open ? 'Earlier requests' : 'Requests'}>
          {earlier.map((r) => (
            <RevisionView key={r.id} revision={r} />
          ))}
        </Section>
      ) : null}
    </Screen>
  );
}

/** Past the free revisions the lawyer does it free, names a price once, or refuses. */
function Further({ orderId, further, actions, reload }: {
  orderId: string;
  further: FurtherRevision;
  actions: RoomActions;
  reload: () => Promise<unknown>;
}) {
  const [ids] = useState(() => createRequestIds(newId));
  const choosing = useAction();

  const choose = async (answer: Parameters<typeof chooseRevision>[1], done: string) => {
    try {
      await chooseRevision(orderId, answer);
      toast(done);
    } catch (err) {
      if (!mayHaveLanded(err)) throw err;
      throw new Error('We could not confirm that this was sent. Check what this screen says before trying again.');
    } finally {
      await reload();
    }
  };
  const quote = async (price: Price) => {
    await choose({ choice: 'quote', ...price, clientRequestId: ids.idFor(price) }, 'Price sent to the client');
    ids.done();
  };
  const confirm = (choice: 'free' | 'refuse') =>
    Alert.alert(
      choice === 'free' ? 'Do this revision free?' : 'Refuse this revision?',
      choice === 'free'
        ? 'You will need to deliver a corrected document, with nothing added to your earning.'
        : 'The client can then approve the document, or ask LegalX to look at the order.',
      [
        { text: 'Go back', style: 'cancel' },
        {
          text: choice === 'free' ? 'Do it free' : 'Refuse',
          style: choice === 'free' ? 'default' : 'destructive',
          onPress: () => void choosing.run(() => choose({ choice }, choice === 'free' ? 'The revision is yours to do' : 'The client has been told')),
        },
      ],
    );

  return (
    <Section title="Your choice" hint={furtherText(further).text}>
      {choosing.error ? <Notice text={choosing.error} /> : null}
      {actions.reviseFree ? (
        <Button label="Do it free" variant="secondary" onPress={() => confirm('free')} loading={choosing.busy} full />
      ) : null}
      {actions.refuseRevision ? (
        <Button label="Refuse" variant="danger" onPress={() => confirm('refuse')} disabled={choosing.busy} full />
      ) : null}
      {actions.quoteRevision ? (
        <>
          <Text style={styles.meta}>
            Or name a price, up to the order price of {formatPaise(further.maxPaise)}. You can do this once. If the client declines, you can still do it free or refuse.
          </Text>
          <PriceForm kind="revision" maxPaise={further.maxPaise} submitLabel="Send price" onSend={quote} />
        </>
      ) : null}
    </Section>
  );
}

/** `agreed`: one past the free revisions, taken on. It has to be done, not argued. */
function Reply({ orderId, agreed, reload }: { orderId: string; agreed: boolean; reload: () => Promise<unknown> }) {
  const [reply, setReply] = useState('');
  const [documentCorrect, setDocumentCorrect] = useState<boolean | null>(null);
  const [errors, setErrors] = useState<{ reply?: string; choice?: string }>({});
  const sending = useAction();

  const send = () => {
    const check = checkReply({ reply, documentCorrect: agreed ? false : documentCorrect });
    setErrors(check.ok ? {} : check.errors);
    if (!check.ok) return;
    void sending.run(async () => {
      try {
        await replyToRevision(orderId, check.answer);
        setReply('');
        setDocumentCorrect(null);
        toast('Answer sent to the client');
      } catch (err) {
        if (!mayHaveLanded(err)) throw err;
        throw new Error('We could not confirm that this was sent. Check the request below before sending it again.');
      } finally {
        await reload();
      }
    });
  };

  return (
    <Section title="Or answer without a new file">
      {agreed ? null : (
        <View style={styles.choices} accessibilityRole="radiogroup">
          <Choice
            selected={documentCorrect === true}
            onPress={() => setDocumentCorrect(true)}
            title="The document is correct"
            detail="Nothing will change. The order goes back to delivered for the client to decide."
          />
          <Choice
            selected={documentCorrect === false}
            onPress={() => setDocumentCorrect(false)}
            title="I am still working on it"
            detail="Only a reply. You still need to deliver a corrected document."
          />
        </View>
      )}
      {errors.choice ? <Text style={styles.error} accessibilityLiveRegion="polite">{errors.choice}</Text> : null}
      <TextField label="Your answer" value={reply} onChangeText={setReply} multiline maxLength={2000} autoCapitalize="sentences" error={errors.reply} editable={!sending.busy} />
      {sending.error ? <Notice text={sending.error} /> : null}
      <Button label="Send answer" variant="secondary" onPress={send} loading={sending.busy} full />
    </Section>
  );
}

function Choice({ selected, onPress, title, detail }: { selected: boolean; onPress: () => void; title: string; detail: string }) {
  return (
    <Pressable
      onPress={() => {
        selectionTap();
        onPress();
      }}
      style={({ pressed }) => [styles.choice, selected && styles.choiceOn, pressed && styles.pressed]}
      accessibilityRole="radio" accessibilityState={{ checked: selected }}>
      <View style={[styles.dot, selected && styles.dotOn]} />
      <View style={styles.choiceText}>
        <Text style={styles.choiceTitle}>{title}</Text>
        <Text style={styles.meta}>{detail}</Text>
      </View>
    </Pressable>
  );
}

function RevisionView({ revision: r }: { revision: Revision }) {
  const tone = r.status === 'open' ? 'gold' : r.status === 'resolved' ? 'neutral' : 'info';
  return (
    <View>
      <Badge label={revisionLabel(r)} tone={tone} />
      <Text style={[styles.meta, styles.when]}>Asked {dateTime(r.createdAt)}</Text>
      <Text style={styles.note}>{r.note || 'No note was given.'}</Text>
      {r.reply ? <Quote label="Your answer" text={r.reply} /> : null}
      {r.reviewNote ? <Quote label="Client's note to LegalX" text={r.reviewNote} /> : null}
      {r.decisionNote ? <Quote label="LegalX's decision" text={r.decisionNote} /> : null}
    </View>
  );
}

function Quote({ label, text }: { label: string; text: string }) {
  return (
    <View style={styles.quote}>
      <Text style={styles.meta}>{label}</Text>
      <Text style={styles.note}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  choices: { gap: Spacing.sm },
  pressed: { opacity: 0.7 },
  choice: { flexDirection: 'row', gap: Spacing.md, padding: Spacing.md, borderRadius: Radii.sm, borderWidth: 1, borderColor: LX.borderField },
  choiceOn: { borderColor: LX.gold, backgroundColor: LX.goldSoft },
  choiceText: { flex: 1, gap: 2 },
  choiceTitle: { ...Typography.h2, color: LX.ink },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: LX.inkMuted, marginTop: 1 },
  dotOn: { borderColor: LX.gold, backgroundColor: LX.gold },
  error: { ...Typography.bodyMedium, color: LX.danger },
  meta: { ...Typography.bodyMedium, color: LX.inkMuted },
  when: { marginTop: Spacing.sm },
  note: { ...Typography.body, color: LX.ink, marginTop: 2 },
  quote: { marginTop: Spacing.md, paddingLeft: Spacing.md, borderLeftWidth: 2, borderLeftColor: LX.borderStrong },
});
