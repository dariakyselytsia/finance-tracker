import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import sheet from './Sheet.module.css';

/** Where sheets open: a layer at the end of the themed page, so none sits inside another or inside a card. */
export const SHEET_LAYER = 'sheet-layer';

/**
 * The dimmed backdrop a sheet opens on; tapping it closes the sheet. It is put
 * into the sheet layer, so a sheet opened from inside another still covers
 * the screen, even when the one below is frosted glass.
 */
export function Backdrop({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const layer = document.getElementById(SHEET_LAYER);
  const backdrop = (
    <div className={sheet.backdrop} onClick={onClose}>
      {children}
    </div>
  );
  return layer ? createPortal(backdrop, layer) : backdrop;
}
