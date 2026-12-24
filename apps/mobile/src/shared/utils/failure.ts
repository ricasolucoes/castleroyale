import { ApiError, UnexpectedResponseError } from '@/api/client';

/**
 * - `offline`: the device has no connection.
 * - `unreachable`: a request got no answer. The reason is not known.
 * - `server`: the server, or the gateway in front of it, answered with a failure.
 */
export type FailureCause = 'offline' | 'unreachable' | 'server';

/** Everything but `cause` and `icon` is a translation key. */
export type Failure = {
  cause: FailureCause;
  icon: 'cloud-off-outline' | 'alert-circle-outline';
  title: string;
  detail: string;
  /** The same in one sentence, for a form or a line of text. */
  message: string;
  /** The cause in a few words, for a band. Null when the server gave a reason of its own. */
  notice: string | null;
};

/** Only the browser reports this. React Native leaves `onLine` undefined, which proves nothing. */
export function isDeviceOffline(): boolean {
  return globalThis.navigator?.onLine === false;
}

/** All that is said of an answer with no reason in it, and of the server's own "something broke". */
const GENERIC_REASON = 'errors.SERVER_ERROR';

export function describeFailure(error: unknown, isPaused = false): Failure {
  if (!isPaused && (error instanceof ApiError || error instanceof UnexpectedResponseError)) {
    const reason = error instanceof ApiError ? `errors.${error.code}` : GENERIC_REASON;
    return {
      cause: 'server',
      icon: 'alert-circle-outline',
      title: 'failure.server_title',
      detail: reason,
      message: reason,
      notice: reason === GENERIC_REASON ? 'failure.server_notice' : null,
    };
  }

  if (isPaused || isDeviceOffline()) {
    return {
      cause: 'offline',
      icon: 'cloud-off-outline',
      title: 'common.offline',
      detail: 'failure.offline_detail',
      message: 'errors.offline',
      notice: 'common.offline',
    };
  }

  return {
    cause: 'unreachable',
    icon: 'alert-circle-outline',
    title: 'failure.unreachable_title',
    detail: 'failure.unreachable_detail',
    message: 'errors.network',
    notice: 'failure.unreachable_title',
  };
}

export function errorKey(error: unknown): string {
  return describeFailure(error).message;
}
