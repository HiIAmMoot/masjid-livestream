"""Tests the phase detection on recordings of whole Fridays.
    python replay.py hear <wav> ...    listen once (Whisper), keep the text in <wav>.heard.json
    python replay.py phases <wav> ...  run the phase machine over it, as it would have gone live
Live order and delay: a piece counts only when it was finished, plus the time Whisper really needed."""
import json, sys, time, wave
from phases import Phases

clock = lambda s: f"{int(s) // 60}:{int(s) % 60:02d}"


def hear(paths):
    from hearing import Cutter, Whisper, SR
    import numpy as np
    whisper = Whisper()
    for f in paths:
        w = wave.open(f)
        cutter, out, busy, t = Cutter(), [], 0.0, 0.0
        started = time.time()
        while (b := w.readframes(SR)):
            t += len(b) / 2 / SR
            for t0, t1, a in cutter.add(np.frombuffer(b, np.int16).astype(np.float32) / 32768):
                s = time.perf_counter()
                text = whisper(a)
                busy = max(t, busy) + time.perf_counter() - s
                out.append([round(t0, 2), round(t1, 2), round(busy, 2), text])
        json.dump({"duration": t, "pieces": out}, open(f + ".heard.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
        print(f, len(out), "pieces; Whisper busy", round(100 * (time.time() - started) / t), "% of the time; longest delay", round(max(x[2] - x[1] for x in out), 1), "s", flush=True)


def phases(f, start=0.0):
    d = json.load(open(f + ".heard.json", encoding="utf-8"))
    m, out, t, i = Phases(), [], start, 0
    pieces = sorted((x for x in d["pieces"] if x[0] >= start), key=lambda x: x[2])
    while t < d["duration"] + 5:
        while i < len(pieces) and pieces[i][2] <= t:
            t0, t1, done, text = pieces[i]
            out += [{**o, "t": round(done, 1)} for o in m.hear(t0, t1, text)]
            i += 1
        # speech that is still being recognised is not silence
        if not any(p[0] <= t < p[2] for p in pieces[i:i + 3]):
            out += m.tick(t)
        t += 0.5
    return out


if __name__ == "__main__":
    if sys.argv[1] == "hear":
        hear(sys.argv[2:])
    else:
        for f in sys.argv[2:]:
            print(f.replace("\\", "/").split("/")[-1])
            for o in phases(f):
                print(f"   {o['phase']:<9} began {clock(o['began']):>6}  reported {clock(o['t']):>6}  {o['evidence']}")
