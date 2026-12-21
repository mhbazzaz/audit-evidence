import { useId, useRef, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { ToolIcon } from './icons';

type Props = {
  title: string;
  busy: boolean;
  onOpen: () => void;
  children: ReactNode;
};

export function CreateDialog({ title, busy, onOpen, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const { t } = useI18n();
  return (
    <>
      <button
        type="button"
        className="btn-primary"
        aria-haspopup="dialog"
        onClick={() => {
          onOpen();
          ref.current?.showModal();
        }}
      >
        <ToolIcon name="plus" />
        {title}
      </button>
      <dialog
        ref={ref}
        aria-labelledby={id}
        className="create-dialog"
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <header>
          <h3 id={id}>{title}</h3>
          <button
            type="button"
            className="tool"
            aria-label={t('dismiss')}
            disabled={busy}
            onClick={() => ref.current?.close()}
          >
            <ToolIcon name="close" />
          </button>
        </header>
        <fieldset disabled={busy}>{children}</fieldset>
      </dialog>
    </>
  );
}
