"""From sound to pieces of speech with text. Used by listen.py (microphone) and replay.py (recordings)."""
import ctypes, glob, os, site
for _d in ("msvcp140.dll", "vcruntime140_1.dll"):   # anaconda ships an old one that crashes ctranslate2
    ctypes.WinDLL(os.path.join(r"C:\Windows\System32", _d))
import numpy as np
for _s in site.getsitepackages():
    for _p in glob.glob(os.path.join(_s, "nvidia", "*", "bin")):
        os.add_dll_directory(_p)
        os.environ["PATH"] = _p + os.pathsep + os.environ["PATH"]

SR, HOP = 16000, 320            # 20 ms
QUIET, MAX = 0.7, 10.0          # s: a pause ends a piece; longest piece


class Cutter:
    """Cuts live sound at the pauses. add(samples) returns finished pieces [(t0, t1, sound)]."""

    def __init__(self):
        self.rest, self.t = np.zeros(0, np.float32), 0      # t in hops
        self.piece, self.start, self.quiet, self.loud = [], 0, 0, 0
        self.before = []                                    # 0.3 s before the first sound
        self.db, self.threshold = -90.0, -42.0
        self.second, self.floor = [], []                    # the quiet moments of the last 2 minutes

    def add(self, a):
        a = np.concatenate([self.rest, a])
        n, out = len(a) // HOP, []
        self.rest = a[n * HOP:]
        for i in range(n):
            h = a[i * HOP:(i + 1) * HOP]
            db = self.db = 20 * np.log10(np.sqrt((h ** 2).mean()) + 1e-6)
            self.t += 1
            self.second.append(db)
            if len(self.second) == 50:      # the threshold follows the noise of the room: 10 dB above it
                self.floor = (self.floor + [float(np.percentile(self.second, 10))])[-120:]
                self.second = []
                self.threshold = float(np.clip(np.percentile(self.floor, 10) + 10, -50, -34))
            if not self.piece:
                self.before = (self.before + [h])[-15:]
                if db > self.threshold:
                    self.piece, self.start, self.quiet, self.loud = list(self.before), self.t - len(self.before), 0, 1
                continue
            self.piece.append(h)
            self.loud += db > self.threshold
            self.quiet = 0 if db > self.threshold else self.quiet + 1
            if self.quiet >= QUIET * 50 or len(self.piece) >= MAX * 50:
                if self.loud >= 15:                          # 0.3 s of real sound, not a tap on the microphone
                    out.append((self.start / 50, (self.t - self.quiet) / 50, np.concatenate(self.piece)))
                self.piece, self.before = [], []
        return out


class Whisper:
    # what Whisper writes when there is nothing to hear
    NOTHING = ("شكرا", "اشتركوا", "ترجمة", "المترجم", "نانسي", "موسيق")

    def __init__(self):
        from faster_whisper import WhisperModel
        p = glob.glob(os.path.expanduser("~/.cache/huggingface/hub/models--*--faster-whisper-large-v3-turbo/snapshots/*"))[0]
        self.model = WhisperModel(p, device="cuda", compute_type="int8")
        self(np.zeros(SR, np.float32))

    def __call__(self, a):
        segs, _ = self.model.transcribe(a, language="ar", beam_size=1, temperature=0.0, condition_on_previous_text=False, without_timestamps=True)
        s = " ".join(x.text.strip() for x in segs if x.no_speech_prob < 0.8).strip()
        return "" if any(s.startswith(n) for n in self.NOTHING) and len(s.split()) < 6 else s
