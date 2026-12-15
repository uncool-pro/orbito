import { useEffect, useState } from 'react';

import { canComment } from '../comments';
import { useT } from '../i18n';
import { recall, remember } from '../remembered';
import { saveLocal, useSettings } from '../settings';

const SEEN = 'pd.welcomed';

/**
 * The first time Orbito opens: how it works in one sentence (you ask Claude, Claude changes the mockups, you look here)
 * and the name your comments are signed with, which goes to your own settings (Settings, "Only me"). No tour: the rest is
 * found where it is. Shown once per browser and never to someone whose settings already hold a name, so a new port or a
 * new browser does not ask again; only on the live board.
 */
export const Welcome = () => {
  const t = useT();
  const settings = useSettings();
  const [open, setOpen] = useState(() => recall(SEEN) !== '1');
  const [name, setName] = useState('');
  const [typed, setTyped] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  // git's name is only a suggestion: it never replaces what the person typed, even when it arrives later
  useEffect(() => {
    if (!typed) setName(settings.gitName ?? '');
  }, [settings.gitName, typed]);

  // a shared static board (a build) has no comments to sign; someone who has a name saved has been through this
  if (!open || !canComment() || !settings.ready || settings.local.name) return null;
  // the dialog closes only once the name is saved (or none was typed): a refusal is shown, never swallowed
  const done = () => {
    const finish = () => {
      remember(SEEN, '1');
      setOpen(false);
    };

    setFailed(null);
    if (!name.trim()) return finish();
    saveLocal({ name: name.trim() }).then(finish, (e: unknown) =>
      setFailed(e instanceof Error ? e.message : String(e)),
    );
  };

  return (
    <div className="pd-welcome" role="dialog" aria-modal="true" aria-labelledby="pd-welcome-title" data-pd-ui>
      <form
        className="pd-welcome__card"
        onSubmit={(e) => {
          e.preventDefault();
          done();
        }}
      >
        <h2 id="pd-welcome-title">{t.welcomeTitle}</h2>
        <p>{t.welcomeText}</p>
        <label className="pd-formfield">
          <span>{t.welcomeName}</span>
          <input
            className="pd-input"
            value={name}
            maxLength={80}
            // biome-ignore lint/a11y/noAutofocus: the welcome asks one thing, the name, the moment Orbito opens for the first time
            autoFocus
            placeholder={t.yourName}
            onChange={(e) => {
              setTyped(true);
              setName(e.target.value);
            }}
          />
        </label>
        {failed && (
          <p className="pd-welcome__error" role="alert">
            {t.settingsSaveFailed}: {failed}
          </p>
        )}
        <button type="submit" className="pd-btn pd-btn--primary">
          {t.welcomeStart}
        </button>
      </form>
    </div>
  );
};
