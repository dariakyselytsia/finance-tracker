import { useEffect } from 'react';

/** Open modals, the top one last: Escape closes only that one. */
const open: object[] = [];

/** While a modal is open: Escape closes it and the page behind doesn't scroll. */
export function useModal(onClose: () => void): void {
  useEffect(() => {
    const me = {};
    open.push(me);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && open[open.length - 1] === me && onClose();
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      open.splice(open.indexOf(me), 1);
    };
  }, [onClose]);
}
