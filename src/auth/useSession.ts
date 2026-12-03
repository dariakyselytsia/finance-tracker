import { useEffect, useState } from 'react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { firebase } from '../firebase';
import { isPerson, type Person } from '../data/types';

export type Session =
  | { status: 'loading' }
  | { status: 'signedOut' }
  /** Signed in with Google, but the account has no members/{uid} document. */
  | { status: 'noAccess'; user: User }
  | { status: 'member'; user: User; who: Person }
  | { status: 'error'; message: string };

/** Who is signed in, and whether they are one of the two members. */
export function useSession(): Session {
  const [session, setSession] = useState<Session>({ status: 'loading' });

  useEffect(() => {
    if (!firebase) return;
    const { auth, db } = firebase;
    let current = 0;

    return onAuthStateChanged(auth, (user) => {
      const run = ++current;
      if (!user) {
        setSession({ status: 'signedOut' });
        return;
      }
      setSession({ status: 'loading' });
      getDoc(doc(db, 'members', user.uid))
        .then((snap) => {
          if (run !== current) return;
          const who = snap.data()?.who;
          setSession(isPerson(who) ? { status: 'member', user, who } : { status: 'noAccess', user });
        })
        .catch((err: unknown) => {
          if (run !== current) return;
          setSession({ status: 'error', message: err instanceof Error ? err.message : String(err) });
        });
    });
  }, []);

  return session;
}

export async function signInWithGoogle(): Promise<void> {
  if (!firebase) return;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  // Popup rather than redirect: redirect sign-in breaks in Safari when the
  // site (github.io) and authDomain (firebaseapp.com) are different origins.
  await signInWithPopup(firebase.auth, provider);
}

export async function signOutUser(): Promise<void> {
  if (firebase) await signOut(firebase.auth);
}
