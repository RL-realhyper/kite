import { addNativeListener, sendMessage, sendWithPromise } from './native-prefs';
import type { UpdateState } from './update-text';

export const DOWNLOAD_PAGE = 'https://getkite.pages.dev/download/';

export const readUpdate = () => sendWithPromise<UpdateState>('kiteUpdateGet');
export const onUpdate = (listener: (update: UpdateState) => void) => addNativeListener('kite-update-changed', (update) => listener(update as UpdateState));
export const checkNow = () => sendMessage('kiteUpdateCheck');
export const installUpdate = () => sendMessage('kiteUpdateInstall');
export const restartForUpdate = () => sendMessage('kiteUpdateRestart');
