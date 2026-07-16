import fs from 'fs';
import path from 'path';

const src = 'C:\\Users\\ancus\\.gemini\\antigravity\\brain\\e3aac939-01b5-44cd-bd63-92949b7877e1\\sync_log_history.md';
const destDir = 'apps/web/public';
const dest = path.join(destDir, 'sync_log_history.md');

try {
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }
  fs.copyFileSync(src, dest);
  console.log('Copied sync_log_history.md successfully to apps/web/public!');
} catch (err) {
  console.error('Error copying file:', err);
}
