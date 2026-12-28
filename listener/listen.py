"""Listens on Friday and tells the agent which phase the jumuah is in. It operates nothing itself.

    python listen.py                      microphone; listens from T-10 until the end of the prayer
    python listen.py <wav> [start s]      a recording at real speed, as if it were the microphone (test)

AGENT_URL (default http://127.0.0.1:8766), MIC (the sound card, listener.mic in masjid.json; the studio keeps using it too).
Nothing is recorded: sound stays in memory for a few seconds.
"""
import ctypes, json, os, queue, subprocess, sys, threading, time, urllib.request
from datetime import datetime
from phases import Phases

AGENT = os.environ.get("AGENT_URL", "http://127.0.0.1:8766")
MIC = os.environ.get("MIC", "")
BEFORE, AFTER = 10 * 60, 120 * 60
SILENT, PEEK = 1.5, (2.5, 4.5, 6.5, 8.5)      # s: a phase begins after a silence, so there we do not wait for the end of the piece (up to 10 s)


def report(**d):
    try:
        r = urllib.request.Request(AGENT + "/api/detection", json.dumps(d).encode(), {"Content-Type": "application/json"})
        urllib.request.urlopen(r, timeout=3).read()
    except OSError as e:
        print("agent not reachable:", e, flush=True)


def wait_for_friday():
    """Returns (seconds to listen, seconds since T, phases already heard); until then Whisper is not loaded and the GPU is free."""
    parse = lambda s: datetime.fromisoformat(s.replace("Z", "+00:00"))
    while True:
        try:
            s = json.loads(urllib.request.urlopen(AGENT + "/api/status", timeout=5).read())
            if s["friday"] and s["jumuah"]["time"] and not s["skipStream"]:
                now = parse(s["now"]).astimezone()
                h, m = map(int, s["jumuah"]["time"].split(":"))
                since = (now - now.replace(hour=h, minute=m, second=0, microsecond=0)).total_seconds()
                known = s["detection"]["phases"]
                if -BEFORE <= since < AFTER and not any(p["phase"] == "end" for p in known):
                    return AFTER - since, since, [(p["phase"], (now - parse(p["began"])).total_seconds()) for p in known]
        except (OSError, ValueError, KeyError):
            pass
        time.sleep(20)


def capture(out, path=None, start=0.0):
    """ffmpeg gives 16 kHz mono: from the desk, or from a file at real speed."""
    source = ["-re", "-ss", str(start), "-i", path] if path else ["-f", "dshow", "-audio_buffer_size", "100", "-i", "audio=" + MIC]
    p = subprocess.Popen(["ffmpeg", "-hide_banner", "-loglevel", "error", *source, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
                         stdout=subprocess.PIPE, stdin=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW)
    while (b := p.stdout.read(3200)):      # 0.1 s
        out.put(b)
    out.put(None)


def no_sound():
    report(error="no sound from " + MIC)
    time.sleep(60)
    sys.exit("no sound from " + MIC)     # agent/start.js starts it again


def main():
    import numpy as np
    path = sys.argv[1] if len(sys.argv) > 1 else None
    duration, since_T, known = (float("inf"), None, []) if path else wait_for_friday()
    ctypes.windll.kernel32.SetPriorityClass(ctypes.c_void_p(-1), 0x4000)     # below normal: the studio goes first
    sound, work = queue.Queue(), queue.Queue()
    if not path:                        # no microphone: do not load Whisper, try again in a minute
        threading.Thread(target=capture, args=(sound,), daemon=True).start()
        try:
            first = sound.get(timeout=20)
        except queue.Empty:
            first = None
        if first is None:
            no_sound()
    from hearing import Cutter, Whisper
    started = time.monotonic()
    whisper, cutter, lock = Whisper(), Cutter(), threading.Lock()
    if not path:                        # what came in while Whisper was loading is old by now
        while not sound.empty():
            sound.get()
        since_T += time.monotonic() - started
        known = [(p, ago + time.monotonic() - started) for p, ago in known]
    phases = Phases(-since_T if since_T is not None else None)
    if known:
        phases.resume(0.0, known[-1][0], -known[-1][1], next((-ago for p, ago in known if p == "khutbah1"), None))
    pending, clock, last, peeked = 0, 0.0, 0.0, 0.0
    loudest, warned = -120.0, False
    if path:
        threading.Thread(target=capture, args=(sound, path, float(sys.argv[2]) if len(sys.argv) > 2 else 0.0), daemon=True).start()

    def announce(transitions):
        for o in transitions:
            print(datetime.now().strftime("%H:%M:%S"), o, flush=True)
            report(phase=o["phase"], began=round(clock - o["began"], 1), evidence=o["evidence"])     # began: seconds ago

    def recognise():
        nonlocal pending
        while (x := work.get()):
            t0, t1, a, whole = x
            if not whole and (not work.empty() or cutter.t / 50 - t1 > 3):     # too late to be of use: the whole piece is coming
                with lock:
                    pending -= 1
                continue
            try:
                text = whisper(a)
            except Exception as e:            # one bad piece must not stop the listening
                print("whisper:", e, flush=True); text = ""
            if not whole and not text:
                with lock:
                    pending -= 1
                continue
            with lock:
                pending -= 1
                announce(phases.hear(t0, t1, text))

    worker = threading.Thread(target=recognise, daemon=True); worker.start()
    print("listening to", path or MIC, flush=True)
    while True:
        try:
            b = sound.get(timeout=20)
        except queue.Empty:
            b = None
        if b is None:
            if path:
                break
            no_sound()
        for x in cutter.add(np.frombuffer(b, np.int16).astype(np.float32) / 32768):
            with lock:
                pending += 1
            work.put((*x, True))
        clock = cutter.t / 50
        # not during the first sermon and not all the time: the studio uses the same graphics card
        if cutter.piece and not pending and phases.phase != "khutbah1":
            start = cutter.start / 50
            quiet = phases.open[1] if phases.open[0] == start else SILENT if phases.speech is None else start - phases.speech      # before this piece
            due = [k for k in PEEK if start + k <= clock]
            if due and peeked < start + due[-1] and quiet >= SILENT:
                peeked = clock
                with lock:
                    pending += 1
                work.put((start, clock, np.concatenate(cutter.piece), False))
        if clock - last >= 1:
            last = clock
            if clock > 2:                    # opening the input gives a click
                loudest = max(loudest, float(cutter.db))
            if not path and not warned and since_T + clock > 120 and clock > 60 and loudest < -70:
                warned = True
                report(error="the microphone input is silent: " + MIC)
            with lock:
                if not pending and not cutter.piece:     # sound that is still being recognised is not silence
                    announce(phases.tick(clock))
                state = phases.phase
            if int(last) % 5 == 0:
                threading.Thread(target=report, kwargs=dict(alive=True, state=state, db=round(float(cutter.db))), daemon=True).start()
            if state == "end" or clock > duration:
                break
    if path:
        work.put(None); worker.join()
    report(alive=False, state=phases.phase)


if __name__ == "__main__":
    main()
