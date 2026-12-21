import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { styled } from '@mui/material/styles';
import { createPortal } from 'react-dom';
import { useTranslations } from '../../../context/LanguageContext';
import type { OrganizationWorker } from '../AdminAiAgentTab/aiAgentApi';
import { Button, DialogBackdrop, DialogCard, ErrorBox, Field, IconButton, TextInput } from '../AdminAiAgentTab/styled';
import { useConfirm } from '../AdminAiAgentTab/useConfirm';
import { CompanyIcon, type CompanyIconName } from './AdminCompaniesTab.icons';
import { deleteWorker, downloadWorkerData, errorCodeOf, saveWorkerContact, setWorkerDisabled, type WorkerContactInput } from './companyApi';
import { texts } from './WorkerActions.i18n';

type Texts = typeof texts.he;

const MENU_WIDTH = 200;
const MENU_HEIGHT = 176;

const ActionMenu = styled('div')({
  position: 'fixed',
  zIndex: 1300,
  padding: 6,
  background: '#fff',
  border: '1px solid #e6e3f0',
  borderRadius: 12,
  boxShadow: '0 12px 32px rgba(40, 30, 90, 0.14)',
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
});

const ActionItem = styled('button', { shouldForwardProp: (prop) => prop !== '$danger' })<{ $danger?: boolean }>(({ $danger }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  width: '100%',
  padding: '9px 12px',
  border: 'none',
  borderRadius: 8,
  background: 'transparent',
  color: $danger ? '#c0392b' : '#2d2a3e',
  font: 'inherit',
  fontSize: 14,
  textAlign: 'start',
  cursor: 'pointer',
  '&:hover, &:focus-visible': { outline: 'none', background: $danger ? '#fdf1ef' : '#f3f0fc' },
}));

export function workerErrorText(t: Texts, err: unknown): string {
  const known = t[`error_${errorCodeOf(err)}` as keyof Texts];
  return typeof known === 'string' ? known : t.failed;
}

function EditWorkerDialog({ companyId, worker, onClose, onSaved }: { companyId: string; worker: OrganizationWorker; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations(texts);
  const titleId = useId();
  const [draft, setDraft] = useState<WorkerContactInput>({ name: worker.name, email: worker.email ?? '', phone: worker.phone ?? '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await saveWorkerContact(companyId, worker._id, { name: draft.name.trim(), email: draft.email.trim(), phone: draft.phone.trim() });
      onSaved();
    } catch (err) {
      setError(workerErrorText(t, err));
      setBusy(false);
    }
  };

  const set = (key: keyof WorkerContactInput, value: string) => setDraft((current) => ({ ...current, [key]: value }));

  return createPortal(
    <DialogBackdrop onClick={onClose}>
      <DialogCard role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(event) => event.stopPropagation()}>
        <form onSubmit={(event) => void submit(event)}>
          <h2 id={titleId}>{t.editTitle}</h2>
          <p>{t.editHint}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
            <Field>
              {t.name}
              <TextInput value={draft.name} maxLength={80} autoFocus onChange={(event) => set('name', event.target.value)} />
            </Field>
            <Field>
              {t.email}
              <TextInput type="email" dir="ltr" value={draft.email} onChange={(event) => set('email', event.target.value)} />
            </Field>
            <Field>
              {t.phone}
              <TextInput type="tel" dir="ltr" value={draft.phone} onChange={(event) => set('phone', event.target.value)} />
            </Field>
          </div>
          {error && <ErrorBox role="alert" style={{ marginTop: 14 }}>{error}</ErrorBox>}
          <footer>
            <Button type="button" $variant="quiet" onClick={onClose}>{t.cancel}</Button>
            <Button type="submit" $variant="primary" disabled={busy || !draft.name.trim()}>{busy ? t.saving : t.save}</Button>
          </footer>
        </form>
      </DialogCard>
    </DialogBackdrop>,
    document.body,
  );
}

export default function WorkerActions({ companyId, worker, onChanged, onError }: { companyId: string; worker: OrganizationWorker; onChanged: () => Promise<void>; onError: (message: string | null) => void }) {
  const t = useTranslations(texts);
  const { confirm, dialog } = useConfirm();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menuAt, setMenuAt] = useState<{ top: number; left: number; anchorTop: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const disabled = Boolean(worker.disabledAt);

  useEffect(() => {
    if (!menuAt) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menuRef.current?.contains(event.target as Node) && !buttonRef.current?.contains(event.target as Node)) setMenuAt(null);
    };
    const dismiss = () => {
      const top = buttonRef.current?.getBoundingClientRect().top;
      if (top === undefined || Math.abs(top - menuAt.anchorTop) > 2) setMenuAt(null);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    menuRef.current?.querySelector('button')?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [menuAt]);

  const openMenu = () => {
    if (menuAt) {
      setMenuAt(null);
      return;
    }
    const button = buttonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const rtl = getComputedStyle(button).direction === 'rtl';
    const left = Math.min(Math.max(8, rtl ? rect.left : rect.right - MENU_WIDTH), window.innerWidth - MENU_WIDTH - 8);
    const below = rect.bottom + 6;
    const top = below + MENU_HEIGHT > window.innerHeight ? Math.max(8, rect.top - MENU_HEIGHT - 6) : below;
    setMenuAt({ top, left, anchorTop: rect.top });
  };

  const run = async (action: () => Promise<unknown>, failure = t.failed) => {
    setBusy(true);
    onError(null);
    try {
      await action();
      await onChanged();
    } catch {
      onError(failure);
    }
    setBusy(false);
  };

  const toggle = async () => {
    if (!disabled && !(await confirm({ title: t.disableTitle, message: t.disableMessage(worker.name), confirmLabel: t.disableConfirm }))) return;
    await run(() => setWorkerDisabled(companyId, worker._id, !disabled));
  };

  const remove = async () => {
    if (!(await confirm({ title: t.deleteTitle, message: t.deleteMessage(worker.name), confirmLabel: t.deleteConfirm, danger: true }))) return;
    await run(() => deleteWorker(companyId, worker._id));
  };

  const download = async () => {
    setBusy(true);
    onError(null);
    try {
      await downloadWorkerData(companyId, worker._id);
    } catch {
      onError(t.exportFailed);
    }
    setBusy(false);
  };

  const items: { key: string; label: string; icon: CompanyIconName; danger?: boolean; act: () => void }[] = [
    { key: 'edit', label: t.menuEdit, icon: 'pencil', act: () => setEditing(true) },
    { key: 'toggle', label: disabled ? t.menuEnable : t.menuDisable, icon: disabled ? 'refresh' : 'pause', act: () => void toggle() },
    { key: 'export', label: t.menuExport, icon: 'down', act: () => void download() },
    { key: 'delete', label: t.menuDelete, icon: 'trash', danger: true, act: () => void remove() },
  ];

  return (
    <div style={{ display: 'inline-flex' }}>
      <IconButton
        ref={buttonRef}
        type="button"
        aria-label={t.menu(worker.name)}
        title={t.menu(worker.name)}
        aria-haspopup="menu"
        aria-expanded={menuAt !== null}
        disabled={busy}
        onClick={openMenu}
      >
        <CompanyIcon name="more" size={16} stroke={2.6} />
      </IconButton>
      {menuAt && createPortal(
        <ActionMenu ref={menuRef} role="menu" aria-label={t.menu(worker.name)} style={{ top: menuAt.top, left: menuAt.left, width: MENU_WIDTH }}>
          {items.map((item) => (
            <ActionItem
              key={item.key}
              type="button"
              role="menuitem"
              $danger={item.danger}
              onClick={() => {
                setMenuAt(null);
                item.act();
              }}
            >
              <CompanyIcon name={item.icon} size={15} />
              {item.label}
            </ActionItem>
          ))}
        </ActionMenu>,
        document.body,
      )}
      {editing && (
        <EditWorkerDialog
          companyId={companyId}
          worker={worker}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            void run(async () => undefined);
          }}
        />
      )}
      {dialog}
    </div>
  );
}
