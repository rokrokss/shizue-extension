import { MESSAGE_BRAIN_SETTINGS, STORAGE_BRAIN_CONNECTION } from '@/config/constants';
import { atomWithChromeStorage } from '@/lib/atomWithChromeStorage';
import { type BrainConnection, disconnectedBrain } from '@/lib/brain';
import { useAtomValue } from 'jotai';

// Whether the extension is connected to read the Shizue app's brain (lib/brain.ts). The background
// holds the tokens and writes this as the connection comes and goes.
export const brainConnectionAtom = atomWithChromeStorage<BrainConnection>(
  STORAGE_BRAIN_CONNECTION,
  disconnectedBrain
);

export const useBrainConnected = () => {
  const connection = useAtomValue(brainConnectionAtom);
  return !(connection instanceof Promise) && Boolean(connection?.connected);
};

export const brainSettings = (operation: 'connect' | 'disconnect') =>
  chrome.runtime.sendMessage({ action: MESSAGE_BRAIN_SETTINGS, operation }).catch(() => undefined);
