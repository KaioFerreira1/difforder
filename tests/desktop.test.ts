import { afterEach, describe, expect, it, vi } from 'vitest';
import { getHelpText, parseCliArgs } from '../src/cli.js';
import { commandHelp } from '../src/desktop.js';
import { isNewerVersion, update } from '../src/update.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('desktop commands', () => {
  it('documents each management command and rejects unknown topics', () => {
    for (const cmd of ['help', 'restart', 'doctor', 'startup', 'uninstall', 'update', 'daemon']) {
      expect(getHelpText()).toContain(cmd);
      expect(commandHelp(cmd)).toContain(`difforder ${cmd}`);
    }
    expect(() => commandHelp('push')).toThrow(/Unknown command/);
  });

  it('accepts an ephemeral port and rejects partial integers', () => {
    expect(parseCliArgs(['ui', '--port', '0']).port).toBe(0);
    for (const port of ['-1', '4.1', '4173x', '65536', '']) {
      expect(() => parseCliArgs(['ui', '--port', port])).toThrow(/--port/);
    }
  });
});

describe('stable desktop updates', () => {
  it('orders numeric releases and never downgrades', () => {
    expect(isNewerVersion('0.2.10', '0.10.0')).toBe(true);
    expect(isNewerVersion('1.0.0', '0.99.99')).toBe(false);
    expect(isNewerVersion('1.0.0', '1.0.0')).toBe(false);
    expect(() => isNewerVersion('1.0.0', '1.0.1-rc.1')).toThrow();
  });

  it('only reads metadata for --check and reports how to install', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetch = vi.fn().mockResolvedValue(Response.json({ tag_name: 'v0.10.0' }));
    vi.stubGlobal('fetch', fetch);
    await update('0.2.0', true, true);
    expect(fetch).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('difforder update'));
  });

  it('does not download for an unpublished, equal or older release', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ tag_name: 'v0.2.0' }))
      .mockResolvedValueOnce(Response.json({ tag_name: 'v0.1.0' }));
    vi.stubGlobal('fetch', fetch);
    for (let i = 0; i < 3; i++) await update('0.2.0', false, true);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('refuses a non-release tag or missing package metadata', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ tag_name: 'v9.0.0/../../file' }))
      .mockResolvedValueOnce(Response.json({ tag_name: 'v9.0.0', prerelease: true }))
      .mockResolvedValueOnce(Response.json({ tag_name: 'v9.0.0', assets: [] }));
    vi.stubGlobal('fetch', fetch);
    await expect(update('0.2.0', false, true)).rejects.toThrow(/stable/);
    await expect(update('0.2.0', false, true)).rejects.toThrow(/stable/);
    await expect(update('0.2.0', false, true)).rejects.toThrow(/verifiable/);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('does not unpack a damaged download', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({
      tag_name: 'v1.0.0',
      assets: [{ name: 'difforder-desktop.tar.gz', size: 3, digest: 'sha256:' + '0'.repeat(64) }]
    })).mockResolvedValueOnce(new Response('bad'));
    vi.stubGlobal('fetch', fetch);
    await expect(update('0.2.0', false, true)).rejects.toThrow(/verification failed/);
  });
});
