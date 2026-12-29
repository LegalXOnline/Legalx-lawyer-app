import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import { getRoom, replyToRevision } from '@services/orderRoom.service';
import type { Revision } from '@services/models';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Notice } from '@shared/components/feedback/Notice';
import { TextField } from '@shared/components/form/TextField';
import { Screen } from '@shared/components/layout/Screen';
import { Badge } from '@shared/components/primitives/Badge';
import { Button } from '@shared/components/primitives/Button';
import { Card } from '@shared/components/primitives/Card';
import { mayHaveLanded } from '@shared/errors';
import { dateTime } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';
import { LX, Radii, Spacing, Typography } from '@theme';

import { OrderRoute } from './OrderRoute';
import type { OrderRouteProps } from './OrderRoute';
import { checkReply, openRevision, revisionLabel } from './roomForms';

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
        {error ? <LoadFailure error={error} what="the revisions" onRetry={() => void room.load()} /> : <LoadingIndicator />}
      </Screen>
    );
  }

  const open = openRevision(data.revisions);
  return (
    <Screen
      title="Revisions"
      subtitle={`${data.revisionsUsed} of ${data.maxRevisions} used by the client`}
      onBack={onBack}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {error ? <StaleNotice error={error} /> : null}
      {data.underReview ? (
        <Notice text="LegalX is reviewing this order. You can still message and call the client; everything else waits for the decision." tone="info" />
      ) : null}
      {data.revisions.length === 0 ? (
        <EmptyState icon="document" title="No revisions" message="The client has not asked for a change." />
      ) : null}

      {data.actions.deliver && open ? (
        <Card>
          <Text style={styles.heading}>Send a corrected document</Text>
          <Text style={styles.body}>Delivering a new file answers this request.</Text>
          <View style={styles.action}>
            <Button label="Deliver corrected file" onPress={() => router.push(`/orders/${orderId}/deliver` as Href)} full />
          </View>
        </Card>
      ) : null}
      {data.actions.replyToRevision ? (
        <Reply orderId={orderId} reload={() => Promise.all([room.load(), orders.load()])} />
      ) : null}

      {data.revisions.map((r) => (
        <RevisionCard key={r.id} revision={r} />
      ))}
    </Screen>
  );
}

function Reply({ orderId, reload }: { orderId: string; reload: () => Promise<unknown> }) {
  const [reply, setReply] = useState('');
  const [documentCorrect, setDocumentCorrect] = useState<boolean | null>(null);
  const [errors, setErrors] = useState<{ reply?: string; choice?: string }>({});
  const [sent, setSent] = useState(false);
  const sending = useAction();

  const send = () => {
    setSent(false);
    const check = checkReply({ reply, documentCorrect });
    setErrors(check.ok ? {} : check.errors);
    if (!check.ok) return;
    void sending.run(async () => {
      try {
        await replyToRevision(orderId, check.answer);
        setReply('');
        setDocumentCorrect(null);
        setSent(true);
      } catch (err) {
        if (!mayHaveLanded(err)) throw err;
        throw new Error('We could not confirm that this was sent. Check the request below before sending it again.');
      } finally {
        await reload();
      }
    });
  };

  return (
    <Card>
      <Text style={styles.heading}>Or answer the client</Text>
      <View style={styles.form}>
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
        {errors.choice ? <Text style={styles.error}>{errors.choice}</Text> : null}
        <TextField label="Your answer" value={reply} onChangeText={setReply} multiline maxLength={2000} autoCapitalize="sentences" error={errors.reply} editable={!sending.busy} />
        {sending.error ? <Notice text={sending.error} /> : null}
        {sent ? <Notice text="Answer sent to the client." tone="success" /> : null}
        <Button label="Send answer" variant="secondary" onPress={send} loading={sending.busy} full />
      </View>
    </Card>
  );
}

function Choice({ selected, onPress, title, detail }: { selected: boolean; onPress: () => void; title: string; detail: string }) {
  return (
    <Pressable onPress={onPress} style={[styles.choice, selected && styles.choiceOn]} accessibilityRole="radio" accessibilityState={{ checked: selected }}>
      <View style={[styles.dot, selected && styles.dotOn]} />
      <View style={styles.choiceText}>
        <Text style={styles.choiceTitle}>{title}</Text>
        <Text style={styles.meta}>{detail}</Text>
      </View>
    </Pressable>
  );
}

function RevisionCard({ revision: r }: { revision: Revision }) {
  const tone = r.status === 'open' ? 'gold' : r.status === 'resolved' ? 'neutral' : 'info';
  return (
    <Card>
      <Badge label={revisionLabel(r)} tone={tone} />
      <Text style={[styles.meta, styles.when]}>Asked {dateTime(r.createdAt)}</Text>
      <Text style={styles.note}>{r.note || 'No note was given.'}</Text>
      {r.reply ? <Quote label="Your answer" text={r.reply} /> : null}
      {r.reviewNote ? <Quote label="Client's note to LegalX" text={r.reviewNote} /> : null}
      {r.decisionNote ? <Quote label="LegalX's decision" text={r.decisionNote} /> : null}
    </Card>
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
  heading: { ...Typography.h2, color: LX.ink, marginBottom: Spacing.xs },
  body: { ...Typography.bodyMedium, color: LX.inkMuted },
  action: { marginTop: Spacing.md },
  form: { gap: Spacing.md, marginTop: Spacing.sm },
  choice: { flexDirection: 'row', gap: Spacing.md, padding: Spacing.md, borderRadius: Radii.sm, borderWidth: 1, borderColor: LX.border },
  choiceOn: { borderColor: LX.gold, backgroundColor: LX.goldSoft },
  choiceText: { flex: 1, gap: 2 },
  choiceTitle: { ...Typography.bodyMedium, color: LX.ink, fontWeight: '600' },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: LX.inkFaint, marginTop: 1 },
  dotOn: { borderColor: LX.gold, backgroundColor: LX.gold },
  error: { ...Typography.bodySmall, color: LX.danger },
  meta: { ...Typography.bodySmall, color: LX.inkMuted },
  when: { marginTop: Spacing.sm },
  note: { ...Typography.bodyMedium, color: LX.ink, marginTop: 2 },
  quote: { marginTop: Spacing.md, paddingLeft: Spacing.md, borderLeftWidth: 2, borderLeftColor: LX.borderStrong },
});
