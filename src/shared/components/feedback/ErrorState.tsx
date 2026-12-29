import { EmptyState } from '@shared/components/feedback/EmptyState';
import { Button } from '@shared/components/primitives/Button';

/** Shown when a read fails, with a retry. Never the same words as an empty result. */
export function ErrorState({ title, message, onRetry }: { title: string; message?: string; onRetry?: () => void }) {
  return (
    <EmptyState
      icon="alert"
      title={title}
      message={message ?? 'Please try again in a moment.'}
      action={onRetry ? <Button label="Try again" variant="secondary" onPress={onRetry} /> : undefined}
    />
  );
}
