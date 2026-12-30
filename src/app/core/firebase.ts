import { Injectable, InjectionToken, inject } from '@angular/core';
import { initializeApp } from 'firebase/app';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { get, getDatabase, onValue, push, ref, remove, set, update } from 'firebase/database';

const firebaseConfig = {
  apiKey: 'AIzaSyDJTN1L2sANKl2yMkLLbrf6OixiFzZncHM',
  authDomain: 'grimoire-base.firebaseapp.com',
  databaseURL: 'https://grimoire-base-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'grimoire-base',
  storageBucket: 'grimoire-base.firebasestorage.app',
  messagingSenderId: '293037921304',
  appId: '1:293037921304:web:1c799f2fb6433350fe5f6d',
};

// Injected so tests can replace Firebase without mocking its modules.
/** Injection token for the Firebase functions used by the Firebase adapters. */
export const FIREBASE_API = new InjectionToken('Firebase API', {
  providedIn: 'root',
  factory: () => ({
    initializeApp,
    getAuth,
    getDatabase,
    onAuthStateChanged,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    updateProfile,
    deleteUser,
    sendEmailVerification,
    reload,
    reauthenticateWithCredential,
    EmailAuthProvider,
    get,
    set,
    push,
    update,
    remove,
    ref,
    onValue,
  }),
});

/** The Firebase app of this project, initialised once and shared by the Firebase adapters. */
@Injectable({ providedIn: 'root' })
export class Firebase {
  readonly api = inject(FIREBASE_API);
  private readonly app = this.api.initializeApp(firebaseConfig);
  readonly auth = this.api.getAuth(this.app);
  readonly database = this.api.getDatabase(this.app);
}
