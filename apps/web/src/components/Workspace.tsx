import { Children, cloneElement, isValidElement, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Check, Inbox, LoaderCircle, Plus, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { ErrorText, Table } from './ui';

type Mutation = {
  status: 'idle' | 'pending' | 'error' | 'success';
  error: unknown;
  reset: () => void;
};

export function ActionDialog({
  title,
  mutation,
  children,
  secondary = false,
}: {
  title: string;
  mutation: Mutation;
  children: ReactNode;
  secondary?: boolean;
}) {
  const { t, locale } = useI18n();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [cycle, setCycle] = useState(0);
  const [saved, setSaved] = useState(false);
  const busy = mutation.status === 'pending';
  useEffect(() => {
    if (dialog.current?.open && mutation.status === 'success') {
      dialog.current.close();
      setSaved(true);
    }
  }, [mutation.status]);
  useEffect(() => {
    if (!saved) return;
    const timeout = setTimeout(() => setSaved(false), 3500);
    return () => clearTimeout(timeout);
  }, [saved]);
  return (
    <>
      <button
        className={secondary ? 'btn' : 'btn-primary'}
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setSaved(false);
          mutation.reset();
          dialog.current?.showModal();
        }}
      >
        {saved ? <Check size={17} /> : <Plus size={17} />}
        {title}
      </button>
      {saved && (
        <span role="status" className="save-toast">
          <Check size={16} />
          {locale === 'fa' ? 'انجام شد' : 'Done'}
        </span>
      )}
      <dialog
        className="create-dialog task-sheet"
        ref={dialog}
        aria-labelledby={id}
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
        onClose={() => setCycle((value) => value + 1)}
      >
        <header>
          <h3 id={id}>{title}</h3>
          <button
            type="button"
            className="tool"
            aria-label={t('dismiss')}
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </header>
        <ErrorText error={mutation.error} />
        <fieldset key={cycle} disabled={busy} aria-busy={busy}>
          {children}
        </fieldset>
        {busy && (
          <div role="status">
            <LoaderCircle className="animate-spin" size={18} />
          </div>
        )}
      </dialog>
    </>
  );
}

export function RecordTable({ headers, children }: { headers: string[]; children: ReactNode }) {
  const { t } = useI18n();
  const rows = Children.toArray(children);
  if (!rows.length)
    return (
      <div className="empty-register">
        <Inbox size={24} />
        {t('noRecords')}
      </div>
    );
  return (
    <Table headers={headers}>
      {rows.map((row) => {
        if (!isValidElement<{ children: ReactNode }>(row) || row.type !== 'tr') return row;
        return cloneElement(
          row,
          {},
          Children.map(row.props.children, (cell, index) =>
            isValidElement<{ 'data-label'?: string }>(cell) && cell.type === 'td'
              ? cloneElement(cell, { 'data-label': headers[index] })
              : cell,
          ),
        );
      })}
    </Table>
  );
}

export function Summary({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="ledger-summary">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Views({ sections }: { sections: { title: string; content: ReactNode }[] }) {
  const [active, select] = useState(0);
  const id = useId();
  return (
    <div className="record-views">
      <div className="view-switch">
        {sections.map(({ title }, i) => (
          <button key={i} type="button" aria-pressed={i === active} aria-controls={id} onClick={() => select(i)}>
            {title}
          </button>
        ))}
      </div>
      <section id={id} className="register-section" aria-label={sections[active].title}>
        {sections[active].content}
      </section>
    </div>
  );
}
