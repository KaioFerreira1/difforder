import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);

function command() {
  if (process.platform === 'win32') {
    const native = fileURLToPath(new URL('../native/difforder.exe', import.meta.url));
    if (existsSync(native)) return { tool: native, args: ['--pick-folder'], windowsHide: false };
    // Source and CLI-only installations do not ship the desktop executable.
    const tool = join(process.env.SystemRoot!, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    return { tool, windowsHide: true, args: ['-NoProfile', '-NonInteractive', '-Sta', '-Command', [
      'Add-Type -AssemblyName System.Windows.Forms',
      '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
      '$owner = New-Object Windows.Forms.Form',
      '$owner.Text = "difforder"',
      '$owner.Opacity = 0',
      '$owner.TopMost = $true',
      '$owner.Show()',
      '$dialog = New-Object Windows.Forms.FolderBrowserDialog',
      '$dialog.Description = "Choose a project folder"',
      'if ($dialog.ShowDialog($owner) -eq "OK") { [Console]::Write($dialog.SelectedPath) }'
    ].join('; ')] };
  }
  if (process.platform === 'darwin') {
    return { tool: '/usr/bin/osascript', args: ['-e', 'activate', '-e', 'try',
      '-e', 'POSIX path of (choose folder with prompt "Choose a project folder for difforder")',
      '-e', 'on error number -128', '-e', 'return ""', '-e', 'end try'] };
  }
  return { tool: 'zenity', args: ['--file-selection', '--directory', '--title=Choose a project folder'] };
}

export class FolderPicker {
  private current?: AbortController;

  cancel() {
    this.current?.abort();
  }

  async open(signal: AbortSignal): Promise<string | null> {
    if (signal.aborted) return null;
    this.cancel();
    const controller = this.current = new AbortController();
    const cancel = () => controller.abort();
    signal.addEventListener('abort', cancel, { once: true });
    const { tool, args, windowsHide } = command();
    try {
      const { stdout } = await run(tool, args, { windowsHide, timeout: 180000, signal: controller.signal });
      return stdout.trim() || null;
    } catch (error) {
      if (controller.signal.aborted || (tool === 'zenity' && (error as { code?: number }).code === 1)) return null;
      throw new Error('Could not open the folder picker. Try again or paste a folder path.');
    } finally {
      signal.removeEventListener('abort', cancel);
      if (this.current === controller) this.current = undefined;
    }
  }
}
