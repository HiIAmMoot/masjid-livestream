// A livestream as a list of timed steps around its start time T (jumuah: the adhan; Taraweeh: the adhan of Isha).
// Pure functions only, so the timing can be tested without a studio.
//
// A step runs once, as soon as its time has come and as long as it is still useful ("until").
// When the PC (or the agent) starts late, the steps it missed run straight away in order, so the
// stream still starts and the mic still goes on. A step past its "until" is "missed".
// Once the outro has run (button or safety net), the earlier steps no longer run.
// Other buttons never cancel a step: pressing "Picture" early must not keep the mic off.

const SEC = 1e3, MIN = 60e3;

// Only these kinds run by themselves; for the others there are the buttons
const AUTOMATIC = ["jumuah", "taraweeh"];

// at / until: milliseconds from T. t = timing from masjid.json
function steps(kind, t) {
  const taraweeh = kind === "taraweeh", late = taraweeh ? 90 * MIN : 60 * MIN;
  const list = [
    { id: "check", at: -(t.introMinutes + 5) * MIN, until: -t.introMinutes * MIN, label: "Check studio", auto: false },
    { id: "intro", at: -t.introMinutes * MIN, until: late, label: "Intro and stream on" },
    { id: "start", at: 0, until: late, label: taraweeh ? "Mic on" : "Mic on, Quran off" },
    // the adhan usually starts right at T, so the picture follows almost at once
    { id: "picture", at: t.pictureSeconds * SEC, until: late, label: "Picture" },
  ];
  // Safety net only: normally the outro comes from the button. Not for Taraweeh, its length differs too much.
  if (!taraweeh) list.push({ id: "outro", at: t.outroMinutes * MIN, until: (t.outroMinutes + 30) * MIN, label: "Outro (safety net)" });
  return list;
}

const startDate = (day, time) => new Date(`${day}T${time}:00`); // local time

// The steps with their status. day: { done: { id: iso }, skipped: { id: true } }
function plan(list, T, now, day) {
  const done = day.done || {}, skipped = day.skipped || {}, over = !!done.outro;
  return list.map((s) => {
    const at = new Date(T.getTime() + s.at), until = new Date(T.getTime() + s.until);
    const status = done[s.id] ? "done" : skipped[s.id] ? "skipped" : over ? "not needed" : now >= until ? "missed" : now >= at ? "now" : "planned";
    return { ...s, at, until, status, doneAt: done[s.id] || null };
  });
}

// The steps that have to run now, in order
function due(list, T, now, day, { automatic }) {
  if (day.skipStream) return [];
  return plan(list, T, now, day).filter((s) => s.status === "now" && (s.auto === false || automatic));
}

const isFriday = (d) => d.getDay() === 5;
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

module.exports = { AUTOMATIC, steps, plan, due, startDate, isFriday, dayKey };
