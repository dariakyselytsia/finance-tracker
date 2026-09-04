import { useState } from 'react';
import { firebase, missingConfig } from '../../firebase';
import { signInWithGoogle, signOutUser, useSession, type Session } from '../../auth/useSession';
import { Card } from './Card';
import { Loader, useSplashDone } from './Loader';
import { MemberApp } from './MemberApp';
import { PageHeader } from './PageHeader';
import './theme.css';
import styles from './App.module.css';

export default function ClassicApp() {
  const session = useSession();
  const splashDone = useSplashDone();

  return (
    <div className={`classic ${styles.page}`}>
      <main className={styles.container}>
        {/* Signed-in members get the header from MemberApp, with the account button. */}
        {session.status !== 'member' && <PageHeader />}

        {missingConfig.length ? (
          <Card ledger="her" title="Немає конфігу Firebase">
            <p className={styles.cardText}>
              Бракує змінних: <span className={styles.code}>{missingConfig.join(', ')}</span>
            </p>
          </Card>
        ) : splashDone ? (
          <SessionView session={session} />
        ) : (
          <Loader />
        )}
      </main>
    </div>
  );
}

function SessionView({ session }: { session: Session }) {
  switch (session.status) {
    case 'loading':
      return <Loader />;
    case 'signedOut':
      return <SignIn />;
    case 'noAccess':
      return (
        <Card ledger="her" title="Немає доступу">
          <p className={styles.cardText}>
            Акаунт <b>{session.user.email}</b> не має доступу до цих фінансів. Щоб його додати, створіть у консолі
            Firebase документ <span className={styles.code}>members/{'{UID}'}</span> з полем{' '}
            <span className={styles.code}>who</span>.
          </p>
          <CopyField label="UID" value={session.user.uid} />
          <div className={styles.actions}>
            <SignOutButton />
          </div>
        </Card>
      );
    case 'member':
      return (
        firebase && <MemberApp firebaseApp={firebase.app} db={firebase.db} user={session.user} who={session.who} />
      );
    case 'error':
      return (
        <Card ledger="her" title="Щось пішло не так">
          <p className={styles.cardText}>{session.message}</p>
          <div className={styles.actions}>
            <button type="button" className={styles.button} onClick={() => location.reload()}>
              Спробувати ще раз
            </button>
            <SignOutButton />
          </div>
        </Card>
      );
  }
}

function SignIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string }).code;
      // Closing the popup is a choice, not an error.
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError(
          code === 'auth/popup-blocked' ? 'Браузер заблокував вікно входу. Дозволь спливаючі вікна.' : String(err),
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card ledger="shared" title="Вхід">
      <p className={styles.cardText}>Увійди через свій Google-акаунт.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.buttonPrimary} onClick={onClick} disabled={busy}>
          {busy ? 'Входимо…' : 'Увійти через Google'}
        </button>
      </div>
      {error && <p className={styles.error}>{error}</p>}
    </Card>
  );
}

function SignOutButton() {
  return (
    <button type="button" className={styles.button} onClick={() => void signOutUser()}>
      Вийти
    </button>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={styles.copyField}>
      <span className={styles.copyLabel}>{label}</span>
      <span className={styles.code}>{value}</span>
      <button
        type="button"
        className={styles.button}
        onClick={() =>
          navigator.clipboard.writeText(value).then(
            () => setCopied(true),
            () => setCopied(false),
          )
        }
      >
        {copied ? 'Скопійовано ✓' : 'Копіювати'}
      </button>
    </div>
  );
}
