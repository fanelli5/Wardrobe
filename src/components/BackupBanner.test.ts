import { shouldNag } from './BackupBanner';
const DAY = 86400000, now = 100 * DAY;

test('nags after 10 new items or a stale backup, not right after the first item', () => {
  expect(shouldNag({ itemsSinceBackup: 1 }, now - DAY, now)).toBe(false);
  expect(shouldNag({ itemsSinceBackup: 1 }, now - 4 * DAY, now)).toBe(true);
  expect(shouldNag({ itemsSinceBackup: 10, lastBackupAt: now - DAY }, now - 50 * DAY, now)).toBe(true);
  expect(shouldNag({ itemsSinceBackup: 2, lastBackupAt: now - 31 * DAY }, now - 50 * DAY, now)).toBe(true);
  expect(shouldNag({ itemsSinceBackup: 2, lastBackupAt: now - 31 * DAY, backupBannerSnoozedUntil: now + DAY }, now - 50 * DAY, now)).toBe(false);
  expect(shouldNag({ itemsSinceBackup: 0 }, undefined, now)).toBe(false);
});
