import { Linking } from 'react-native';

/** Hands a file link to the phone's browser or viewer. Throws a readable error. */
export async function openFile(url: string | null | undefined): Promise<void> {
  if (!url || !/^https:\/\//i.test(url)) throw new Error('That file is not available right now. Please try again.');
  try {
    await Linking.openURL(url);
  } catch {
    throw new Error('No app on this phone could open that file.');
  }
}
