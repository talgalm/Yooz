import { useCallback, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from '../../../context/LanguageContext';
import { Button, DialogBackdrop, DialogCard } from './styled';
import { texts } from './useConfirm.i18n';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  danger?: boolean;
}

function ConfirmDialog({ title, message, confirmLabel, danger = false, onClose }: ConfirmOptions & { onClose: (confirmed: boolean) => void }) {
  const t = useTranslations(texts);
  const titleId = useId();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <DialogBackdrop onClick={() => onClose(false)}>
      <DialogCard role="alertdialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()}>
        <h2 id={titleId}>{title}</h2>
        {message && <p>{message}</p>}
        <footer>
          <Button type="button" $variant="quiet" autoFocus={danger} onClick={() => onClose(false)}>{t.cancel}</Button>
          <Button type="button" $variant={danger ? 'danger' : 'primary'} autoFocus={!danger} onClick={() => onClose(true)}>{confirmLabel}</Button>
        </footer>
      </DialogCard>
    </DialogBackdrop>,
    document.body,
  );
}

export function useConfirm() {
  const [request, setRequest] = useState<{ options: ConfirmOptions; resolve: (confirmed: boolean) => void } | null>(null);
  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => setRequest({ options, resolve })), []);
  const close = useCallback((confirmed: boolean) => {
    request?.resolve(confirmed);
    setRequest(null);
  }, [request]);
  const dialog = request ? <ConfirmDialog {...request.options} onClose={close} /> : null;
  return { confirm, dialog };
}
