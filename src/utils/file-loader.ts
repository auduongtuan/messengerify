import * as fs from 'fs';
import * as path from 'path';

/**
 * Load a CSS file as a string
 */
export function loadCSS(filename: string): string {
  const cssPath = path.join(__dirname, '../styles', filename);
  return fs.readFileSync(cssPath, 'utf-8');
}

/**
 * Load a JavaScript file as a string
 */
export function loadScript(filename: string): string {
  const scriptPath = path.join(__dirname, '../scripts', filename);
  return fs.readFileSync(scriptPath, 'utf-8');
}
