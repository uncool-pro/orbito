import { useState } from 'react';

import type { ChangeView } from '@uncool-pro/orbito-core';

import { useT } from '../i18n';
import { useViewer } from './context';
import { Icon } from './icons';
import { useShell } from './shell/state';

/** Asks the dev server for the prototype in this view (`/__orbito/export`) and saves the zip it answers with. */
const download = async (view: ChangeView) => {
  const r = await fetch(`/__orbito/export?version=${view}`);

  if (!r.ok) {
    const body = (await r.json().catch(() => ({}))) as { error?: string };

    throw new Error(body.error ?? `${r.status} ${r.statusText}`);
  }
  const name = /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? `prototype-${view}.zip`;
  const url = URL.createObjectURL(await r.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });

  document.body.append(a);
  a.click();
  a.remove();
  // the browser has taken the file once the click is handled; the address is freed after it
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * The top bar's Export: the clickable prototype as a zip of static files, in the view the board shows (Approved or
 * Latest, said on the button). Only with the dev server, which builds it: a static build of the board has no button.
 */
export const ExportButton = () => {
  const { dev } = useViewer();
  const { changeView } = useShell();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!dev) return null;
  const view = changeView === 'approved' ? t.viewApproved : t.viewLatest;

  return (
    <div className="pd-export">
      <button
        type="button"
        className="pd-export__btn"
        disabled={busy}
        aria-busy={busy || undefined}
        title={t.exportHint}
        onClick={() => {
          setBusy(true);
          setError(null);
          download(changeView)
            .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
            .finally(() => setBusy(false));
        }}
      >
        <Icon name="download" size={16} />
        <span className="pd-export__label">{busy ? t.exporting : t.exportPrototype(view)}</span>
      </button>
      {error && (
        <p className="pd-export__error" role="alert">
          <b>{t.exportFailed}</b> {error}
          <button
            type="button"
            className="pd-export__close"
            aria-label={t.exportDismiss}
            onClick={() => setError(null)}
          >
            <Icon name="x" size={14} />
          </button>
        </p>
      )}
    </div>
  );
};
