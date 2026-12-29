/**
 * A v4-shaped id for clientMessageId / clientRequestId. These only have to be
 * unique, so a resend can be recognised; they are not secrets, and Hermes has no
 * crypto.getRandomValues without another native module.
 */
export function newId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16);
    return (c === 'x' ? n : (n % 4) + 8).toString(16);
  });
}
