import { patchSettings } from '../db/db';
import { useSettings } from '../hooks/useData';

export const isStandalone = () =>
  (typeof matchMedia !== 'undefined' && matchMedia('(display-mode: standalone)').matches) ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

export function InstallHint() {
  const s = useSettings();
  if (!s || s.installHintSeen || isStandalone() || !isIOS()) return null;
  return (
    <div className="banner" role="note">
      <p>Install Wardrobe: tap Share, then Add to Home Screen. Open it from there, since Safari keeps its own separate copy of your closet.</p>
      <button onClick={() => patchSettings({ installHintSeen: true })}>OK</button>
    </div>
  );
}
