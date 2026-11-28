"""WhiteChristmasSync checks with Live stubbed (nothing listens, no set is opened)."""
import importlib.util
import os
import sys
import types
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
PKG = os.path.join(HERE, '..', 'WhiteChristmasSync')


def load():
    sys.modules.setdefault('Live', types.ModuleType('Live'))
    fw = sys.modules.setdefault('_Framework', types.ModuleType('_Framework'))
    cs = types.ModuleType('_Framework.ControlSurface')

    class ControlSurface(object):
        def __init__(self, *a):
            pass
    cs.ControlSurface = ControlSurface
    sys.modules['_Framework.ControlSurface'] = cs
    fw.ControlSurface = cs
    pkg = types.ModuleType('WhiteChristmasSync')
    pkg.__path__ = [PKG]
    sys.modules['WhiteChristmasSync'] = pkg
    out = {}
    for name in ('exporter', 'whitechristmassync'):
        spec = importlib.util.spec_from_file_location('WhiteChristmasSync.' + name, os.path.join(PKG, name + '.py'))
        mod = importlib.util.module_from_spec(spec)
        sys.modules['WhiteChristmasSync.' + name] = mod
        spec.loader.exec_module(mod)
        out[name] = mod
    return out


R2 = 'https://' + 'a' * 32 + '.r2.cloudflarestorage.com/tsp-practice/'


class Clip:
    def __init__(self, a, b, muted=False):
        self.start_time, self.end_time, self.muted = a, b, muted


class Track:
    def __init__(self, name, group=None, clips=(), fold=False, mute=False):
        self.name, self.group_track, self.arrangement_clips = name, group, list(clips)
        self.is_foldable, self.mute = fold, mute


class Cue:
    def __init__(self, t, n):
        self.time, self.name = t, n


class WhiteChristmasSyncTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m = load()

    def test_links_only_whitechristmas_folder(self):
        cs = self.m['whitechristmassync']
        good = {'lean-on-me': {'stems-vocals': {'put': R2 + 'whitechristmas/lean-on-me/stems-vocals.m4a?X=1'}}}
        self.assertTrue(cs.links_ok(good))
        self.assertFalse(cs.links_ok({'lean-on-me': {'mixdown': {'put': R2 + 'songs/E5/mixdown.m4a?X=1'}}}))
        self.assertFalse(cs.links_ok({'lean-on-me': {'mixdown': {'put': R2 + 'whitechristmas/ashayein/mixdown.m4a?X=1'}}}))
        self.assertFalse(cs.links_ok({'lean-on-me': {'mixdown': {'put': 'https://evil.example/whitechristmas/lean-on-me/mixdown.m4a?X=1'}}}))

    def test_export_refused_unless_wc_open(self):
        cs = self.m['whitechristmassync']
        bridge = object.__new__(cs.WhiteChristmasSync)
        bridge._export, bridge._busy = None, False
        bridge._run_on_main = lambda fn, *a, **k: {'ok': True, 'wc_open': False, 'open_als_path': '/x/TSP.als'}
        out = bridge._export_request('/export', {'songs': [{'song_id': 'lean-on-me', 'start_beat': 0, 'end_beat': 124}]})
        self.assertEqual(out['error'], 'wc_set_not_open')

    def _job(self, tracks, cues, locator='WHITE CHRISTMAS', start=3300, end=3684):
        ex = self.m['exporter']
        song = types.SimpleNamespace(tracks=tracks, cue_points=cues)
        surf = types.SimpleNamespace(song=lambda: song, _descendants=lambda g: [t for t in tracks if t.group_track is g])
        # the element list the app sends (als.js PRACTICE_TRACKS)
        els = [{'slug': 'stems-vocals', 'track': 'Vocals', 'tracks': ['Vocals'], 'group': 'STEMS', 'label': 'Vocals'},
               {'slug': 'stems-drums', 'track': 'Drums', 'tracks': ['Drums'], 'group': 'STEMS', 'label': 'Drums'},
               {'slug': 'clicks', 'track': 'CLICK Live +CLICK', 'tracks': ['CLICK Live +CLICK'], 'group': 'CPC', 'label': 'Clicks'},
               {'slug': 'prompts', 'track': 'PROMPTS +GUIDE', 'tracks': ['PROMPTS +GUIDE', 'Vocal Prompts +GUIDE', 'Intro Que +GUIDE'],
                'group': 'CPC', 'label': 'Prompts'},
               {'slug': 'mixdown', 'track': 'Mixdown', 'tracks': [], 'group': '', 'label': 'Mixdown'}]
        job = ex.WCExportJob(surf, [{'song_id': 'white-christmas', 'song_name': 'White Christmas', 'start': start, 'end': end, 'locator': locator}], '/tmp/x', {}, els)
        job._select_song(job.songs[0])
        return job

    def _set(self, intro_muted=False):
        stems, cpc = Track('STEMS', fold=True), Track('CPC', fold=True)
        t = {
            'stems': stems, 'cpc': cpc,
            'vocals': Track('Vocals', stems, [Clip(3300, 3684)]),
            'drums': Track('Drums', stems, [Clip(3300, 3684)]),
            'click': Track('CLICK Live +CLICK', cpc, [Clip(3300, 3684)]),
            'backup': Track('Backup Que', cpc, [Clip(3300, 3684)], mute=True),
            'prompts': Track('PROMPTS +GUIDE', cpc, [Clip(3310, 3320)]),
            'vprompts': Track('Vocal Prompts +GUIDE', cpc, [Clip(3300, 3308)]),
            'intro': Track('Intro Que +GUIDE', cpc, [Clip(3292, 3299.9), Clip(3684, 3690)], mute=intro_muted),
            'loop': Track('Loop + LOOPGUIDE', cpc, [Clip(3300, 3684)]),
        }
        return t, [t[k] for k in ('stems', 'vocals', 'drums', 'cpc', 'click', 'backup', 'prompts', 'vprompts', 'intro', 'loop')]

    def test_plan_prompts_combined(self):
        t, tracks = self._set()
        job = self._job(tracks, [Cue(3300, 'WHITE CHRISTMAS')])
        plan = job.plan()
        self.assertTrue(plan['ok'])
        self.assertEqual(plan['elements'], ['stems-vocals', 'stems-drums', 'clicks', 'prompts', 'mixdown'])
        prompts = [el for el in job.elements if el[0] == 'prompts'][0]
        # an Intro Que clip that ends before the song (or starts at the next song) is not in it
        self.assertEqual([x.name for x in prompts[1]], ['PROMPTS +GUIDE', 'Vocal Prompts +GUIDE'])
        self.assertIn(t['cpc'], prompts[2])                   # the CPC group is switched on for it
        self.assertNotIn('Loop + LOOPGUIDE', job.mix_notes['mixdown_tracks'])
        self.assertEqual(job._file_base('prompts'), 'White Christmas - Prompts')

    def test_intro_que_in_prompts_even_if_muted(self):
        t, tracks = self._set(intro_muted=True)
        job = self._job(tracks, [Cue(3684, 'PHOOLON SE PYAARA')], locator='PHOOLON SE PYAARA', start=3684, end=4008)
        plan = job.plan()
        prompts = [el for el in job.elements if el[0] == 'prompts'][0]
        self.assertEqual([x.name for x in prompts[1]], ['Intro Que +GUIDE'])
        self.assertIn(t['intro'], prompts[2])                 # unmuted for its render
        self.assertNotIn('Intro Que +GUIDE', job.mix_notes['mixdown_tracks'])   # mixdown follows the set's mutes

    def test_lyric_images(self):
        import tempfile, hashlib
        cs = self.m['whitechristmassync']
        root = tempfile.mkdtemp()
        os.makedirs(os.path.join(root, 'Chord Chart'))
        data = b'\x89PNG fake chart'
        with open(os.path.join(root, 'Chord Chart', 'snow 1.png'), 'wb') as fh:
            fh.write(data)
        with open(os.path.join(os.path.dirname(root), 'secret.png'), 'wb') as fh:
            fh.write(b'outside')
        h = hashlib.sha1(data).hexdigest()
        out = cs.scan_lyric_images(['Chord Chart/snow 1.png', 'Chord Chart/missing.png', '../secret.png', 'notes.txt'], root)['files']
        self.assertEqual(out['Chord Chart/snow 1.png'], {'h': h, 'x': 'png', 'size': len(data)})
        self.assertTrue(out['Chord Chart/missing.png']['missing'])
        self.assertTrue(out['../secret.png']['missing'])            # never outside the Lyrics folder
        self.assertTrue(out['notes.txt']['missing'])
        calls = []
        run = lambda args, **k: calls.append(args) or types.SimpleNamespace(returncode=0)
        good = R2 + 'whitechristmas/lyric-images/' + h + '.png?X-Amz-Signature=x'
        res = cs.upload_lyric_images([
            {'h': h, 'p': 'Chord Chart/snow 1.png', 'put': good},
            {'h': h, 'p': 'Chord Chart/snow 1.png', 'put': R2 + 'songs/' + h + '.png?X=1'},          # wrong place
            {'h': '0' * 40, 'p': 'Chord Chart/snow 1.png', 'put': R2 + 'whitechristmas/lyric-images/' + '0' * 40 + '.png?X=1'},  # hash differs
            {'h': h, 'p': '../secret.png', 'put': good},
        ], root, run)
        self.assertEqual(res['uploaded'], 1)
        self.assertEqual(len(res['failed']), 3)
        self.assertEqual(len(calls), 1)
        self.assertIn('@' + os.path.realpath(os.path.join(root, 'Chord Chart', 'snow 1.png')), calls[0])

    def test_locator_moved(self):
        _, tracks = self._set()
        self.assertFalse(self._job(tracks, [Cue(3304, 'WHITE CHRISTMAS')]).plan()['ok'])


if __name__ == '__main__':
    unittest.main()
