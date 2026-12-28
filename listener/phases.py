"""The phases of the Friday, recognised from what the microphone hears. Pure logic: no audio, no clock of its own.

    waiting > adhan > khutbah1 > pause > khutbah2 > iqama > prayer > end

Single words are not enough: the iqama repeats the adhan, and an imam also says "assalamu alaikum" when he
starts. So a phrase only counts in the phase where it belongs, and a phase never goes back.
A wrong outro during the sermon is far worse than a late one: "end" is only possible from "prayer".

Feed it with hear(t0, t1, text) for every piece of speech, also while the piece still goes on (same t0, later t1), and tick(t) every second (t = seconds on one clock).
It returns the transitions as dicts: {t, phase, began, evidence}. `began` is when the phase really started.
"""
import re

PHASES = ["waiting", "adhan", "khutbah1", "pause", "khutbah2", "iqama", "prayer", "end"]


def norm(s):
    """Same letters for the same word: no vowel signs, one alif, ya and ha."""
    s = re.sub(r"[\u064b-\u065f\u0670\u0640\u06d6-\u06ed]", "", s)
    s = re.sub(r"[أإآٱ]", "ا", s).replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي")
    return " ".join(re.sub(r"[^\u0621-\u064a ]", " ", s).split())


PHRASES = {
    "takbir": r"الله اكبر",
    "shahada": r"اشهد ان (لا اله الا الله|محمدا? رسول)",
    "hayya": r"حي عل[يه]? ?(ال)?(صلا|فلا)",
    "qad": r"قد ?قامت ?(ال)?صلا",
    "opening": r"ان الحمد لله|نحمده ونستعين|من شرور انفسنا|من يهده? الله",
    "closing1": r"(اقول )?ما تسمعون|(قولي|قول) هذا|استغفر الله (العظيم )?لي ولكم",
    "taslim": r"السلام عليكم",
}
FATIHA = [r"الحمد لله رب العالمين", r"مال?ك يوم الدين", r"اياك نعبد", r"اهدنا ال[صس]راط", r"[صس]راط الذين", r"المغضوب عليهم"]
RX = {k: re.compile(v) for k, v in PHRASES.items()}
RX_FATIHA = [re.compile(x) for x in FATIHA]

MIN = 60
PAUSE = 8                 # s of silence between the two sermons (10 to 20 s in the archive)
PAUSE_CLOSED = 5          # the same, right after the closing words
KHUTBAH1_MIN = 8 * MIN    # shorter than this is never the end of the first sermon
SECOND_MIN = 3 * MIN      # the second sermon is never shorter
IQAMA_AFTER = 10 * MIN    # the iqama never comes sooner after the start of the sermon
TASLIM_AFTER = 150        # two rak'ahs take longer than this
PRAYER_MAX = 12 * MIN     # safety net when neither the taslim nor a second Al-Fatiha is heard
LAST_RAKAH_MAX = 6 * MIN  # safety net after the second Al-Fatiha (the taslim came after 3 to 4 min in the archive)


class Phases:
    def __init__(self, T=None):
        self.phase, self.since = "waiting", 0.0
        self.heard = []          # (t0, kinds) of the last minutes
        self.speech = None       # end of the last speech
        self.sermon = None       # start of the first sermon
        self.fatiha = []         # when an Al-Fatiha was heard
        self.T = T               # the jumuah time on the same clock, if known
        self.open = (None, 0.0)  # the piece that is going on: its start, and the silence before it
        self.second = None       # start of the second sermon

    def resume(self, t, phase, since, sermon):
        """Go on where a listener that stopped had come (its program was restarted)."""
        self.phase, self.since, self.sermon, self.speech = phase, since, sermon if sermon is not None else since, t
        self.second = since if phase == "khutbah2" else None

    def _to(self, t, phase, began, evidence):
        self.phase, self.since = phase, began
        if phase == "khutbah2":
            self.second = began
        return [{"t": round(t, 1), "phase": phase, "began": round(began, 1), "evidence": evidence}]

    def _recent(self, t, s):
        """Kinds of phrases heard in the last s seconds, with the moment of the first one."""
        r = {}
        for t0, kinds in self.heard:
            if t0 >= t - s:
                for k in kinds:
                    r.setdefault(k, t0)
        return r

    def hear(self, t0, t1, text):
        n = norm(text)
        if not n:                # a cough or a door: not speech, so the silence goes on
            return []
        now = {k for k, r in RX.items() if r.search(n)}
        verses = {f"fatiha{i}" for i, r in enumerate(RX_FATIHA) if r.search(n)}
        kinds = now | verses
        if t0 != self.open[0]:
            self.open = (t0, t0 - self.speech if self.speech is not None else 0)
        else:                    # the same piece, a bit longer: what it already held stays
            kinds = kinds.union(*(g[1] for g in self.heard if g[0] == t0))
        self.heard = [g for g in self.heard if g[0] > t1 - 180 and g[0] != t0] + [(t0, kinds)]
        silence = self.open[1]
        self.speech = t1
        words, k = len(n.split()), self._recent(t1, 45)
        fat = [x for x in k if x.startswith("fatiha")]

        if self.phase == "waiting":
            if self.T is not None and t1 - self.T > 10 * MIN and silence < 60 and words >= 5 and not now & {"takbir", "hayya", "qad"}:
                self.sermon = self.T + 4 * MIN
                return self._to(t1, "khutbah1", self.sermon, "time: well after the adhan and someone is speaking")
            call = [x for x in ("takbir", "shahada", "hayya") if x in k]
            if "opening" in k and "takbir" not in k:          # started late: the sermon is already going on
                self.sermon = k["opening"]
                return self._to(t1, "khutbah1", self.sermon, "opening words, no adhan heard")
            near = self.T is not None and -2 * MIN <= t1 - self.T <= 10 * MIN     # around the jumuah time two takbirs are enough
            if len(call) >= 2 or "hayya" in k or (near and len(re.findall(PHRASES["takbir"], n)) >= 2):
                return self._to(t1, "adhan", min(k[x] for x in call), " + ".join(call))

        elif self.phase == "adhan":
            calling = now & {"takbir", "shahada", "hayya"}
            if "opening" in now or (silence >= 6 and not calling and t0 - self.since > 60 and words >= 3):
                self.sermon = t0
                return self._to(t1, "khutbah1", t0, "opening words" if "opening" in now else f"speech after {silence:.0f} s of silence")

        elif self.phase in ("khutbah1", "pause", "khutbah2"):
            late = t1 - self.sermon >= IQAMA_AFTER
            # the call to prayer: "qad qamat", or hayya together with a takbir (a sermon may quote one of them)
            if late and ("qad" in k or ("hayya" in k and "takbir" in k)):
                w = [x for x in ("takbir", "shahada", "hayya", "qad") if x in k]
                return self._to(t1, "iqama", min(k[x] for x in w if x != "shahada"), " + ".join(w))
            if late and len(fat) >= 4 and "takbir" in self._recent(t1, 90):
                self.fatiha = [t1]
                return self._to(t1, "prayer", min(k[x] for x in fat), "Al-Fatiha after a takbir, iqama missed")
            # after the second sermon the takbir and the shahada close together can only be the call
            if self.phase == "khutbah2" and t1 - (self.second or self.since) >= SECOND_MIN and late and {"takbir", "shahada"} <= set(self._recent(t1, 15)):
                r = self._recent(t1, 15)
                return self._to(t1, "iqama", r["takbir"], "takbir + shahada")
            if self.phase == "pause" and words >= 2:
                return self._to(t1, "khutbah2", t0, f"speech after {silence:.0f} s of silence")

        elif self.phase == "iqama":
            fat = [x for x in fat if any(x in g[1] and g[0] > self.since + 15 for g in self.heard)]     # the sermon also ends with "rabbil 'alamin"
            if fat:
                self.fatiha = [t1]
                return self._to(t1, "prayer", min(g[0] for g in self.heard if g[0] > self.since + 15 and g[1] & set(fat)), "Al-Fatiha")

        elif self.phase == "prayer":
            if len(fat) >= 2 and (not self.fatiha or t1 - self.fatiha[-1] > 60):
                self.fatiha.append(t1)
            if "taslim" in now and (len(self.fatiha) >= 2 or t1 - self.since > 4 * MIN) and t1 - self.since > TASLIM_AFTER:
                return self._to(t1, "end", t0, "taslim" + (" after Al-Fatiha twice" if len(self.fatiha) >= 2 else ""))
        return []

    def tick(self, t):
        silent = t - self.speech if self.speech is not None else 0
        if self.phase == "khutbah1" and silent >= PAUSE_CLOSED and self.speech - self.sermon >= KHUTBAH1_MIN:
            closing = "closing1" in self._recent(self.speech, 40)
            if closing or silent >= PAUSE + 2:     # without the closing words: a longer silence
                return self._to(t, "pause", self.speech, f"{silent:.0f} s of silence" + (" after the closing words" if closing else ""))
        if self.phase == "iqama" and t - self.since > 150:
            return self._to(t, "prayer", self.since + 60, "time since the iqama, Al-Fatiha not heard")
        if self.phase == "prayer" and len(self.fatiha) >= 2 and t - self.fatiha[-1] > LAST_RAKAH_MAX:
            return self._to(t, "end", t, "safety net: 6 minutes after the second Al-Fatiha")
        if self.phase == "prayer" and t - self.since > PRAYER_MAX:
            return self._to(t, "end", t, "safety net: prayer longer than 12 minutes")
        return []
