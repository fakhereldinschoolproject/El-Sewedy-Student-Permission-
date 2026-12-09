
import fs from 'fs';
import path from 'path';

// Simple check of all JSX files
const srcDir = './src';

function scanDir(dir) {
  const files = fs.readdirSync(dir);
  for (const f of files) {
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) {
      scanDir(full);
    } else if (full.endsWith('.jsx') || full.endsWith('.js')) {
      const content = fs.readFileSync(full, 'utf8');
      
      // Check for isDark usage without import
      if (content.includes('isDark') && !full.includes('ThemeContext')) {
        if (!content.includes('useTheme') || !content.includes('isDark')) {
          console.log(`[UNDEFINED isDark] in ${full}`);
        }
      }
      
      // Check for isRtl usage without import
      if (content.includes('isRtl') && !full.includes('LanguageContext')) {
        if (!content.includes('useLanguage') || !content.includes('isRtl')) {
          console.log(`[UNDEFINED isRtl] in ${full}`);
        }
      }
    }
  }
}

scanDir(srcDir);
console.log('Scan completed.');
