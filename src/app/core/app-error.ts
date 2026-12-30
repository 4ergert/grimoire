/** What can go wrong at a backend, in the words of the app. */
export type AppErrorCode =
  | 'wrong-credentials'
  | 'email-taken'
  | 'weak-password'
  | 'password-rules'
  | 'invalid-email'
  | 'too-many-requests'
  | 'offline'
  | 'sign-in-disabled'
  | 'permission-denied';

/** A known backend failure; the adapters translate the codes of their provider into it. */
export class AppError extends Error {
  constructor(readonly code: AppErrorCode, cause?: unknown) {
    super(code, { cause });
  }
}
