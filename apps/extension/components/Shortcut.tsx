import { useEffect, useState } from 'react';

/** How to open the review. The user can change or remove the keys in Chrome. */
export function Shortcut() {
  const [keys, show] = useState('');
  useEffect(() => {
    void chrome.commands.getAll().then(all => show(all.find(command => command.name === '_execute_action')?.shortcut ?? ''));
  }, []);
  return <>Use the toolbar{keys && <> or press <kbd>{keys}</kbd></>} to fill a form. Choose Lock now before sharing this browser. <button
    type="button" className="link" onClick={() => void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })}>
    {keys ? 'Change shortcut' : 'Set a shortcut'}</button></>;
}
