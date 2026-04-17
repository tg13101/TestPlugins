const cron = require('node-cron');
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

function runBackup() {
  const backupDir = process.env.BACKUP_DIR || '/var/backups/myapp';
  const timestamp = new Date().toISOString().slice(0, 10);
  const filename = `db_backup_${timestamp}.sql.gz`;
  const filepath = path.join(backupDir, filename);

  try {
    fs.mkdirSync(backupDir, { recursive: true });

    const cmd = [
      `PGPASSWORD=${process.env.DB_PASSWORD}`,
      `pg_dump`,
      `-h ${process.env.DB_HOST}`,
      `-U ${process.env.DB_USER}`,
      `-d ${process.env.DB_NAME}`,
      `| gzip > ${filepath}`,
    ].join(' ');

    execSync(cmd, { stdio: 'pipe' });
    console.log(`[Backup] Success: ${filepath}`);

    // Keep only last 30 days
    const files = fs.readdirSync(backupDir)
      .filter(f => f.startsWith('db_backup_') && f.endsWith('.sql.gz'))
      .sort();

    while (files.length > 30) {
      const old = files.shift();
      fs.unlinkSync(path.join(backupDir, old));
      console.log(`[Backup] Removed old backup: ${old}`);
    }
  } catch (err) {
    console.error('[Backup] Failed:', err.message);
  }
}

function scheduleBackup() {
  if (process.env.NODE_ENV !== 'production') {
    console.log('[Backup] Scheduler skipped in non-production mode');
    return;
  }
  // Every day at 02:00 AM
  cron.schedule('0 2 * * *', runBackup, { timezone: 'Europe/Paris' });
  console.log('[Backup] Scheduled daily at 02:00');
}

module.exports = { scheduleBackup, runBackup };
