'use client';

import type { ReactNode } from 'react';
import { Icon } from './Icon';

export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="overlay center" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Kapat"><Icon name="x" size={16} /></button>
        </div>
        <div className="drawer-body">{children}</div>
        <div className="modal-foot">{footer}</div>
      </div>
    </div>
  );
}
