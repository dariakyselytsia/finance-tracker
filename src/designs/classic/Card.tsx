import type { ReactNode } from 'react';
import type { LedgerId } from '../../data/types';
import styles from './App.module.css';

export function Card({ ledger, title, children }: { ledger: LedgerId; title: string; children: ReactNode }) {
  return (
    <section className={styles.card} data-ledger={ledger}>
      <h2 className={styles.cardTitle}>{title}</h2>
      {children}
    </section>
  );
}
