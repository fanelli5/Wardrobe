import { useLiveQuery } from 'dexie-react-hooks';
import { db, patchSettings } from '../db/db';
import { useSettings } from '../hooks/useData';

const DAY = 86400000;

export function shouldNag(s: { lastBackupAt?: number; itemsSinceBackup: number; backupBannerSnoozedUntil?: number }, oldestItemAt: number | undefined, now = Date.now()): boolean {
  if (oldestItemAt === undefined) return false;
  if (s.backupBannerSnoozedUntil && s.backupBannerSnoozedUntil > now) return false;
  if (s.itemsSinceBackup >= 10) return true;
  const since = s.lastBackupAt ?? oldestItemAt;
  return now - since > (s.lastBackupAt ? 30 : 3) * DAY;
}

export function BackupBanner({ hasItems, onBackup }: { hasItems: boolean; onBackup?: () => void }) {
  const s = useSettings();
  const oldest = useLiveQuery(async () => (await db.items.orderBy('createdAt').first())?.createdAt, []);
  if (!s || !hasItems || !shouldNag(s, oldest)) return null;
  return (
    <div className="banner" role="note">
      <p>Your closet lives only on this phone. Export a backup in Settings.</p>
      {onBackup && <button onClick={onBackup}>Back up</button>}
      <button onClick={() => patchSettings({ backupBannerSnoozedUntil: Date.now() + 7 * DAY })} aria-label="Remind me later">Later</button>
    </div>
  );
}
