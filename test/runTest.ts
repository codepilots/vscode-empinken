import * as path from 'path';
import { runTests } from '@vscode/test-electron';

async function main(): Promise<void> {
  const extensionDevelopmentPath = path.resolve(__dirname, '../..');
  const extensionTestsPath = path.resolve(__dirname, './suite/index');
  const launchArgs = [
    path.resolve(__dirname, '../../test/fixtures'),
    '--disable-workspace-trust'
  ];
  const extensionsDir = process.env.VSCODE_EXTENSIONS_DIR;
  if (extensionsDir) {
    launchArgs.push(`--extensions-dir=${extensionsDir}`);
  }
  await runTests({
    vscodeExecutablePath: process.env.VSCODE_EXECUTABLE_PATH,
    extensionDevelopmentPath,
    extensionTestsPath,
    launchArgs
  });
}

main().catch(error => {
  console.error('Failed to run Empinken extension tests.');
  console.error(error);
  process.exitCode = 1;
});
