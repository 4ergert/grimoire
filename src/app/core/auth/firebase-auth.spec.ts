import { TestBed } from '@angular/core/testing';
import { FirebaseError } from 'firebase/app';
import { vi } from 'vitest';
import { AppError } from '../app-error';
import { FIREBASE_API } from '../firebase';
import { Auth } from './auth';
import { AuthBackend } from './auth-backend';
import { FirebaseAuth } from './firebase-auth';
import { UsernameTakenError } from './session';

const firebase = {
  initializeApp: vi.fn(() => ({})),
  getAuth: vi.fn(() => ({})),
  getDatabase: vi.fn(() => ({})),
  onAuthStateChanged: vi.fn((_auth: unknown, _listener: (user: unknown) => void) => vi.fn()),
  createUserWithEmailAndPassword: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  updateProfile: vi.fn(),
  deleteUser: vi.fn(),
  sendEmailVerification: vi.fn(),
  reload: vi.fn(),
  credential: vi.fn((email: string, password: string) => ({ email, password })),
  reauthenticateWithCredential: vi.fn(),
  update: vi.fn(),
  ref: vi.fn((_database: unknown, path = '') => path),
  get: vi.fn(),
  onValue: vi.fn((_ref: unknown, _next: (snapshot: { val: () => unknown }) => void, _error: (error: Error) => void) => vi.fn()),
};

const user = { uid: 'user-123', displayName: 'TestUser', email: 'test@example.com' };

/** A database snapshot holding `value`. */
const snapshot = (value: unknown) => ({
  exists: () => value != null,
  val: () => value,
  child: () => ({ val: () => (value as { username?: string } | null)?.username }),
});

/** Lets Firebase report a signed-in user, or `null` for signed out. */
const changeUser = (value: unknown) => firebase.onAuthStateChanged.mock.calls[0][1](value);

/** A signed-in user whose verification status can be reloaded. */
const reloadableUser = (emailVerified: boolean) => ({
  ...user,
  emailVerified,
  getIdToken: vi.fn().mockResolvedValue('token'),
});

describe('Auth with Firebase', () => {
  let auth: Auth;

  const register = () => auth.register('TestUser', 'test@example.com', 'test-password');

  beforeEach(() => {
    vi.resetAllMocks();
    firebase.initializeApp.mockReturnValue({});
    firebase.getAuth.mockReturnValue({});
    firebase.getDatabase.mockReturnValue({});
    firebase.onAuthStateChanged.mockImplementation(() => vi.fn());
    firebase.onValue.mockImplementation(() => vi.fn());
    firebase.ref.mockImplementation((_database: unknown, path = '') => path);
    firebase.credential.mockImplementation((email: string, password: string) => ({ email, password }));
    firebase.createUserWithEmailAndPassword.mockResolvedValue({ user });
    firebase.updateProfile.mockResolvedValue(undefined);
    firebase.get.mockImplementation(async (path: string) =>
      snapshot(path === 'users/user-123' ? { username: 'TestUser' } : null));
    firebase.deleteUser.mockResolvedValue(undefined);
    firebase.reauthenticateWithCredential.mockResolvedValue(undefined);
    firebase.update.mockResolvedValue(undefined);
    firebase.sendEmailVerification.mockResolvedValue(undefined);
    firebase.reload.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthBackend, useClass: FirebaseAuth },
        { provide: FIREBASE_API, useValue: { ...firebase, EmailAuthProvider: { credential: firebase.credential } } },
      ],
    });
    auth = TestBed.inject(Auth);
  });

  describe('sign in and session', () => {
    it('should log in and out using Firebase Auth', async () => {
      await auth.login('test@example.com', 'test-password');
      await auth.logout();

      expect(firebase.signInWithEmailAndPassword).toHaveBeenCalledWith(
        expect.anything(),
        'test@example.com',
        'test-password',
      );
      expect(firebase.signOut).toHaveBeenCalledWith(expect.anything());
    });

    it('should reflect session restoration and logout notifications', () => {
      changeUser(user);
      expect(auth.user()?.id).toBe(user.uid);
      changeUser(null);
      expect(auth.user()).toBeNull();
    });

    it('translates known Firebase errors into app errors', async () => {
      firebase.signInWithEmailAndPassword.mockRejectedValue(new FirebaseError('auth/invalid-credential', 'Invalid'));

      const error = await auth.login('test@example.com', 'wrong').catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({ code: 'wrong-credentials' });
    });

    it('reports a username that cannot be read', () => {
      vi.spyOn(console, 'error').mockImplementationOnce(() => {});
      changeUser(user);
      const failUsername = firebase.onValue.mock.calls[0][2];
      failUsername(new Error('Permission denied'));
      expect(auth.usernameUnavailable()).toBe(true);
    });

    it('uses the database profile name instead of the independently editable Auth display name', () => {
      changeUser(user);
      const receiveUsername = firebase.onValue.mock.calls[0][1];
      receiveUsername(snapshot('ReservedName'));
      expect(auth.username()).toBe('ReservedName');
      changeUser(null);
      expect(auth.username()).toBeNull();
    });
  });

  describe('registration', () => {
    it('should register credentials only in Auth and save only the username in the database', async () => {
      await register();

      expect(firebase.createUserWithEmailAndPassword).toHaveBeenCalledWith(
        expect.anything(),
        'test@example.com',
        'test-password',
      );
      expect(firebase.updateProfile).toHaveBeenCalledWith(user, { displayName: 'TestUser' });
      expect(firebase.update).toHaveBeenCalledWith('', {
        'users/user-123': { username: 'TestUser' },
        'usernames/testuser': 'user-123',
      });
      expect(auth.user()?.id).toBe(user.uid);
      expect(firebase.sendEmailVerification).toHaveBeenCalledWith(user, {
        url: 'https://grimoire.julian-hergert.de/',
      });
      expect(firebase.getAuth.mock.results[0].value).toEqual(expect.objectContaining({ languageCode: 'en' }));
      expect(firebase.update.mock.invocationCallOrder[0])
        .toBeLessThan(firebase.sendEmailVerification.mock.invocationCallOrder[0]);
    });

    it('normalizes whitespace in usernames and reserves the canonical spaced name', async () => {
      await auth.register('  Kai   Sloot  ', 'test@example.com', 'test-password');

      expect(firebase.updateProfile).toHaveBeenCalledWith(user, { displayName: 'Kai Sloot' });
      expect(firebase.update).toHaveBeenCalledWith('', {
        'users/user-123': { username: 'Kai Sloot' },
        'usernames/kai sloot': 'user-123',
      });
    });

    it('rejects invalid usernames before creating an account', async () => {
      await expect(auth.register('Test-User', 'test@example.com', 'test-password'))
        .rejects.toThrow('letters, numbers, underscores, and single spaces');
      await expect(auth.register('K', 'test@example.com', 'test-password'))
        .rejects.toThrow('4 to 42');
      await expect(auth.register('a'.repeat(43), 'test@example.com', 'test-password'))
        .rejects.toThrow('4 to 42');
      expect(firebase.createUserWithEmailAndPassword).not.toHaveBeenCalled();
    });

    it('keeps the account and permits resending if verification email delivery fails', async () => {
      firebase.sendEmailVerification.mockRejectedValueOnce(new Error('Mail service unavailable'));
      await expect(register())
        .rejects.toThrow('Your account was created, but the verification email could not be sent');
      expect(auth.user()?.id).toBe(user.uid);
      expect(firebase.deleteUser).not.toHaveBeenCalled();
      await auth.sendVerificationEmail();
      expect(firebase.sendEmailVerification).toHaveBeenCalledTimes(2);
    });
  });

  describe('failed registration', () => {
    it('should not write a profile if account creation fails', async () => {
      firebase.createUserWithEmailAndPassword.mockRejectedValue(new Error('Already registered'));

      await expect(register()).rejects.toThrow('Already registered');
      expect(firebase.update).not.toHaveBeenCalled();
    });

    it('should remove a new account if saving its profile fails', async () => {
      const error = new Error('Permission denied');
      firebase.update.mockRejectedValueOnce(error);
      firebase.get.mockResolvedValue(snapshot(null));

      await expect(register()).rejects.toBe(error);
      expect(firebase.deleteUser).toHaveBeenCalledWith(user);
      expect(firebase.sendEmailVerification).not.toHaveBeenCalled();
    });

    it('should explicitly report rollback failures', async () => {
      firebase.update.mockRejectedValueOnce(new Error('Permission denied'));
      firebase.get.mockResolvedValue(snapshot(null));
      firebase.deleteUser.mockRejectedValue(new Error('Offline'));

      await expect(register())
        .rejects.toThrow('Registration failed and the new account could not be fully removed');
    });

    it('reports an occupied case-insensitive name and removes the newly created Auth account', async () => {
      firebase.update.mockRejectedValueOnce(new Error('Permission denied'));
      firebase.get.mockImplementation(async (path: string) =>
        snapshot(path === 'usernames/testuser' ? 'another-user' : null));

      await expect(register()).rejects.toBeInstanceOf(UsernameTakenError);
      expect(firebase.deleteUser).toHaveBeenCalledWith(user);
    });

    it('cleans up a committed profile and reservation before rolling back an uncertain write', async () => {
      firebase.update.mockRejectedValueOnce(new Error('Connection interrupted'));
      firebase.get.mockImplementation(async (path: string) =>
        snapshot(path === 'users/user-123' ? { username: 'TestUser' } : 'user-123'));

      await expect(register()).rejects.toThrow('Connection interrupted');
      expect(firebase.update).toHaveBeenLastCalledWith('', {
        'users/user-123': null,
        'usernames/testuser': null,
      });
      expect(firebase.deleteUser).toHaveBeenCalledWith(user);
    });

    it('retains the Auth account if the saved state cannot be checked during rollback', async () => {
      firebase.update.mockRejectedValueOnce(new Error('Connection interrupted'));
      firebase.get.mockRejectedValue(new Error('Offline'));

      await expect(register()).rejects.toThrow('could not be fully removed');
      expect(firebase.deleteUser).not.toHaveBeenCalled();
    });
  });

  describe('email verification', () => {
    it('does not send verification mail without a session or for a verified user', async () => {
      await expect(auth.sendVerificationEmail()).rejects.toThrow('Please sign in');
      changeUser({ ...user, emailVerified: true });
      await expect(auth.sendVerificationEmail()).rejects.toThrow('already verified');
      expect(firebase.sendEmailVerification).not.toHaveBeenCalled();
    });

    it('reloads verification and refreshes the token before publishing the updated user', async () => {
      const current = reloadableUser(false);
      changeUser(current);
      firebase.reload.mockImplementationOnce(async () => { current.emailVerified = true; });

      expect(await auth.refreshVerification()).toBe(true);
      expect(firebase.reload).toHaveBeenCalledWith(current);
      expect(current.getIdToken).toHaveBeenCalledWith(true);
      expect(firebase.reload.mock.invocationCallOrder[0])
        .toBeLessThan(current.getIdToken.mock.invocationCallOrder[0]);
      expect(auth.user()?.emailVerified).toBe(true);
    });

    it('returns an unverified status and reports refresh failures', async () => {
      const current = reloadableUser(false);
      changeUser(current);

      expect(await auth.refreshVerification()).toBe(false);
      firebase.reload.mockRejectedValueOnce(new Error('Offline'));
      await expect(auth.refreshVerification()).rejects.toThrow('Offline');
      current.getIdToken.mockRejectedValueOnce(new Error('Token refresh failed'));
      await expect(auth.refreshVerification()).rejects.toThrow('Token refresh failed');
    });

    it('does not restore a user when the session changes during verification', async () => {
      changeUser(reloadableUser(true));
      firebase.reload.mockImplementationOnce(async () => changeUser(null));

      await expect(auth.refreshVerification()).rejects.toThrow('Your session changed');
      expect(auth.user()).toBeNull();
    });

    it('does not unlock access when verification reloads but token refresh fails', async () => {
      const current = reloadableUser(false);
      current.getIdToken.mockRejectedValue(new Error('Offline'));
      changeUser(current);
      firebase.reload.mockImplementationOnce(async () => { current.emailVerified = true; });

      await expect(auth.refreshVerification()).rejects.toThrow('Offline');
      expect(auth.emailVerified()).toBe(false);
    });
  });

  describe('account deletion', () => {
    it('reauthenticates before deleting both database paths and then the account', async () => {
      changeUser(user);
      await auth.deleteAccount('current-password');

      expect(firebase.credential).toHaveBeenCalledWith(user.email, 'current-password');
      expect(firebase.reauthenticateWithCredential).toHaveBeenCalledWith(
        user, { email: user.email, password: 'current-password' },
      );
      expect(firebase.update).toHaveBeenCalledWith('', {
        'users/user-123': null,
        'usernames/testuser': null,
        'gameLibrary/user-123': null,
      });
      expect(firebase.deleteUser).toHaveBeenCalledWith(user);
      expect(firebase.reauthenticateWithCredential.mock.invocationCallOrder[0])
        .toBeLessThan(firebase.update.mock.invocationCallOrder[0]);
      expect(firebase.update.mock.invocationCallOrder[0])
        .toBeLessThan(firebase.deleteUser.mock.invocationCallOrder[0]);
      expect(auth.user()).toBeNull();
    });

    it('removes a spaced username reservation when deleting the account', async () => {
      changeUser(user);
      firebase.get.mockResolvedValue(snapshot({ username: 'Kai Sloot' }));

      await auth.deleteAccount('current-password');

      expect(firebase.update).toHaveBeenCalledWith('', {
        'users/user-123': null,
        'usernames/kai sloot': null,
        'gameLibrary/user-123': null,
      });
    });

    it('rejects deletion without an authenticated user or password', async () => {
      await expect(auth.deleteAccount('password')).rejects.toThrow('Please sign in');
      changeUser(user);
      await expect(auth.deleteAccount('')).rejects.toThrow('Please sign in');
      expect(firebase.reauthenticateWithCredential).not.toHaveBeenCalled();
      expect(firebase.update).not.toHaveBeenCalled();
    });

    it('does not delete any data if password verification fails', async () => {
      changeUser(user);
      firebase.reauthenticateWithCredential.mockRejectedValueOnce(new Error('Wrong password'));

      await expect(auth.deleteAccount('wrong')).rejects.toThrow('Wrong password');
      expect(firebase.update).not.toHaveBeenCalled();
      expect(firebase.deleteUser).not.toHaveBeenCalled();
      expect(auth.user()?.id).toBe(user.uid);
    });

    it('does not delete the Auth account when database deletion fails', async () => {
      changeUser(user);
      firebase.update.mockRejectedValueOnce(new Error('Permission denied'));

      await expect(auth.deleteAccount('current-password')).rejects.toThrow('Permission denied');
      expect(firebase.deleteUser).not.toHaveBeenCalled();
      expect(auth.user()?.id).toBe(user.uid);
    });

    it('reports partial deletion and permits retrying', async () => {
      changeUser(user);
      firebase.deleteUser.mockRejectedValueOnce(new Error('Offline'));

      await expect(auth.deleteAccount('current-password')).rejects.toThrow(
        'Your profile and saved games were deleted, but your sign-in account could not be deleted.',
      );
      expect(auth.user()?.id).toBe(user.uid);
      firebase.get.mockResolvedValue(snapshot(null));
      await auth.deleteAccount('current-password');
      expect(auth.user()).toBeNull();
    });
  });
});
