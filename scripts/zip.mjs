import { execFileSync } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const name = `steamlib-extension-${version}.zip`;
await rm(name, { force: true });

execFileSync('zip', ['-r', '-X', `../${name}`, '.'], {
  cwd: 'dist',
  stdio: 'inherit',
  env: {
    ...process.env,
    COPYFILE_DISABLE: '1'
  }
});
console.log(name);
