import fs from 'fs';
import path from 'path';
import { APK_URL } from './androidApp';

test('the APK the site links to is there, and it is the only one', () => {
  const folder = path.join(process.cwd(), 'public', 'app');
  expect(fs.readdirSync(folder)).toEqual([path.basename(APK_URL)]);
  expect(fs.readFileSync(path.join(folder, path.basename(APK_URL))).subarray(0, 2).toString()).toBe('PK');
});
