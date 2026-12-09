// Save the backup file to Files / iCloud Drive (share sheet) or download it.
import { exportBackup } from '../core/store.js';

export async function backupNow(ctx) {
  const text = exportBackup(ctx.state);
  const name = `ascend-backup-${ctx.today}.json`;
  const file = new File([text], name, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'ASCEND backup' });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    ctx.update((s) => { s.lastBackup = ctx.today; });
    return true;
  } catch (e) {
    if (e?.name !== 'AbortError') ctx.moment('banner', 'Backup failed', String(e?.message || e), { red: true, icon: '!' });
    return false;
  }
}
