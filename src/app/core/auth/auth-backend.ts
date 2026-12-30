import { Session } from './session';

/**
 * What an account provider has to offer for {@link Auth}, which checks all input beforehand.
 * Failed requests reject, with an {@link AppError} if the reason is known.
 */
export abstract class AuthBackend {
  /** Reports every change of the session; returns a function that stops watching. */
  abstract watchSession(listener: (session: Session | null) => void): () => void;

  /**
   * Creates an account with its username, signs it in and sends the verification email.
   * No account may remain if the username cannot be saved.
   *
   * @param username - Unique regardless of letter case.
   * @throws UsernameTakenError if the username belongs to another account.
   * @throws AggregateError if the account may be half created, or the email could not be sent.
   */
  abstract register(username: string, email: string, password: string): Promise<void>;

  abstract login(email: string, password: string): Promise<void>;

  abstract logout(): Promise<void>;

  abstract sendVerificationEmail(): Promise<void>;

  /** Reloads the signed-in user and returns whether the email address is verified by now. */
  abstract refreshVerification(): Promise<boolean>;

  /**
   * Deletes all data of the signed-in user and then the account.
   *
   * @throws AggregateError if the data was deleted but the account could not be.
   */
  abstract deleteAccount(password: string): Promise<void>;
}
