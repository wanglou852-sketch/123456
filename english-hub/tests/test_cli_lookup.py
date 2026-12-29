"""CLI discovery must work outside a Codex terminal. No login or network calls."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sync


class CliLookup(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        for p in (
            patch.object(sync, 'DATA', self.root),
            patch.object(sync, '_package_path', None),
            patch.object(sync, '_package_until', 0),
            patch.dict(os.environ, {'CODEX_APP_RUNTIME_CLI_PATH': ''}),
            patch.object(sync.shutil, 'which', return_value=None),
        ):
            p.start()
            self.addCleanup(p.stop)

    def package(self, name):
        folder = self.root / name
        exe = folder / 'app/resources/codex.exe'
        exe.parent.mkdir(parents=True)
        exe.touch()
        return folder, exe

    def test_registration_and_upgrade(self):
        first, exe = self.package('OpenAI.Codex_1')
        second, updated = self.package('OpenAI.Codex_2')
        with patch.object(subprocess, 'run') as run:
            run.return_value.stdout = str(first) + '\r\n'
            self.assertEqual(sync._package_cli(), str(exe))
            self.assertEqual(sync._package_cli(), str(exe))
            self.assertEqual(run.call_count, 1)
            self.assertIn('Get-AppxPackage -Name OpenAI.Codex', run.call_args.args[0][-1])
            exe.unlink()
            run.return_value.stdout = str(second)
            self.assertEqual(sync._package_cli(), str(updated))
            self.assertEqual(run.call_count, 2)

    def test_runtime_and_explicit_path(self):
        _, exe = self.package('OpenAI.Codex_app')
        with patch.object(sync, '_package_cli', return_value=None):
            os.environ['CODEX_APP_RUNTIME_CLI_PATH'] = str(exe)
            self.assertEqual(sync.cli(), str(exe))
            os.environ['CODEX_APP_RUNTIME_CLI_PATH'] = str(self.root / 'missing')
            self.assertIsNone(sync.cli())
            (self.root / 'cli_path.txt').write_text(f'"{exe}"\n', encoding='utf-8-sig')
            self.assertEqual(sync.cli(), str(exe))
            exe.unlink()
            self.assertIsNone(sync.cli())

    def test_registration_timeout_can_recover(self):
        with patch.object(subprocess, 'run', side_effect=subprocess.TimeoutExpired('ps', 6)) as run:
            self.assertIsNone(sync._package_cli())
            self.assertIsNone(sync._package_cli())
            self.assertEqual(run.call_count, 1)
        folder, exe = self.package('OpenAI.Codex_later')
        with patch.object(sync.time, 'monotonic', return_value=sync._package_until+1), \
             patch.object(subprocess, 'run') as run:
            run.return_value.stdout = str(folder)
            self.assertEqual(sync._package_cli(), str(exe))


if __name__ == '__main__':
    unittest.main()
