import { useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { clock, openRevision, revisionLabel } from '@features/room/roomForms';
import type { Room } from '@services/models';
import { Card } from '@shared/components/primitives/Card';
import { LinkRow } from '@shared/components/primitives/LinkRow';
import { LX, Spacing, Typography } from '@theme';

/** The ways into the order's room. What is offered comes from the server's `actions`. */
export function RoomCard({ room }: { room: Room }) {
  const router = useRouter();
  const go = (path: string) => () => router.push(`/orders/${room.orderId}/${path}` as Href);
  const { actions, call } = room;
  const begun = room.orderStatus !== 'new';
  const revision = openRevision(room.revisions);
  const ringing = call.call?.status === 'ringing' && !call.call.startedByMe;

  return (
    <Card>
      <Text style={styles.heading}>Work on this order</Text>
      <LinkRow
        icon="chat"
        title="Messages"
        detail={room.readOnly ? 'Closed, can only be read' : 'Write to the client and send files'}
        count={room.chat.unread}
        onPress={go('chat')}
      />
      {call.available ? (
        <LinkRow
          icon="phone"
          title={ringing ? 'Your client is calling' : call.call ? 'Call in progress' : 'Call the client'}
          detail={ringing ? 'Tap to answer' : `${clock(call.remainingSeconds)} of free calling left`}
          onPress={go('call')}
        />
      ) : null}
      <LinkRow icon="paperclip" title="Client files" detail="Everything the client has sent" onPress={go('files')} />
      {room.revisions.length > 0 ? (
        <LinkRow
          icon="edit"
          title="Revisions"
          detail={revision ? revisionLabel(revision) : 'All answered'}
          count={revision?.status === 'open' ? 1 : 0}
          onPress={go('revision')}
        />
      ) : null}
      {begun ? (
        <LinkRow
          icon="earnings"
          title="Extra work"
          detail={
            room.openAddons > 0
              ? `${room.openAddons} waiting for the client`
              : actions.quoteAddon
                ? 'Quote for work outside the order'
                : 'Quotes on this order'
          }
          onPress={go('addons')}
        />
      ) : null}
      {actions.editFilingDetails ? (
        <LinkRow icon="lock" title="Filing details" detail="Private to you and LegalX" onPress={go('filing')} />
      ) : null}
      {begun ? (
        <LinkRow
          icon="upload"
          title={actions.deliver ? 'Deliver the document' : 'Delivered documents'}
          detail={actions.deliver ? 'PDF, JPG or PNG, up to 15 MB' : null}
          onPress={go('deliver')}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  heading: { ...Typography.h2, color: LX.ink, marginBottom: Spacing.xs },
});
