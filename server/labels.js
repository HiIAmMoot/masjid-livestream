// Standard texts on the screens: [own language, Arabic]. A masjid can change each one in masjid.json or on the Looks page.
// The countdown runs to the adhan at the jumuah and Taraweeh (Isha); a lecture has none.
// Every kind of livestream has its own <kind>Kicker (what it is), Card (above the clock), Time, Now and Word (when it starts), Next (outro).
const ar = {
  soon: "بعد لحظات", left: "متبقي", thanks: "جزاكم الله خيرا", connect: "ابقوا على تواصل", website: "", follow: "", whatsapp: "", dayHour: "", night: "الليلة", juz: "الجزء",
  jumuahKicker: "خطبة الجمعة", jumuahCard: "صلاة الجمعة", jumuahTime: "موعد الأذان", jumuahNow: "حان وقت الأذان", jumuahWord: "الله أكبر", jumuahNext: "الجمعة القادمة",
  lectureKicker: "محاضرة", lectureCard: "محاضرة", lectureTime: "البداية", lectureNext: "المحاضرة القادمة",
  fundraiserKicker: "حملة تبرعات", fundraiserCard: "حملة تبرعات", fundraiserTime: "البداية", fundraiserNow: "نبدأ الآن", fundraiserWord: "بسم الله", fundraiserNext: "البث القادم",
  taraweehKicker: "صلاة التراويح", taraweehCard: "رمضان", taraweehTime: "أذان العشاء", taraweehNow: "حان وقت الأذان", taraweehWord: "الله أكبر", taraweehNext: "التراويح القادمة",
  eidKicker: "صلاة العيد", eidCard: "صلاة العيد", eidTime: "موعد الصلاة", eidNow: "حان وقت الصلاة", eidWord: "الله أكبر", eidNext: "البث القادم",
  fundGoal: "الهدف", fundRaised: "تم جمعه", fundOf: "من", fundDonate: "تبرع الآن", fundPay: "تبرع", fundActions: "المبادرات", fundSponsors: "الداعمون", fundPerSponsor: "لكل داعم",
};
const nl = {
  soon: "Over enkele ogenblikken", left: "Nog", thanks: "Bedankt voor het kijken", connect: "Blijf verbonden", website: "Gebedstijden, nieuws en meer", follow: "Volg", whatsapp: "WhatsApp-kanaal", dayHour: "d u", night: "Nacht", juz: "Juz",
  jumuahKicker: "Vrijdagpreek", jumuahCard: "Vrijdaggebed", jumuahTime: "Adhan om", jumuahNow: "De adhan begint", jumuahNext: "Volgende vrijdagpreek",
  lectureKicker: "Lezing", lectureCard: "Lezing", lectureTime: "Aanvang", lectureNext: "Volgende lezing",
  fundraiserKicker: "Benefiet", fundraiserCard: "Benefiet", fundraiserTime: "Aanvang", fundraiserNow: "We beginnen", fundraiserNext: "Volgende uitzending",
  taraweehKicker: "Taraweeh", taraweehCard: "Ramadan", taraweehTime: "Adhan Isha", taraweehNow: "De adhan begint", taraweehNext: "Volgende Taraweeh",
  eidKicker: "Eid-gebed", eidCard: "Eid-gebed", eidTime: "Gebed om", eidNow: "Het gebed begint", eidNext: "Volgende uitzending",
  fundGoal: "Doel", fundRaised: "opgehaald", fundOf: "van", fundDonate: "Doneer nu!", fundPay: "Betaalverzoek", fundActions: "Acties", fundSponsors: "Dragers", fundPerSponsor: "per drager",
};
const en = {
  soon: "Starting shortly", left: "Starts in", thanks: "Thank you for watching", connect: "Stay connected", website: "Prayer times, news and more", follow: "Follow", whatsapp: "WhatsApp channel", dayHour: "d h", night: "Night", juz: "Juz",
  jumuahKicker: "Friday sermon", jumuahCard: "Friday prayer", jumuahTime: "Adhan at", jumuahNow: "The adhan begins", jumuahNext: "Next Friday sermon",
  lectureKicker: "Lecture", lectureCard: "Lecture", lectureTime: "Starts at", lectureNext: "Next lecture",
  fundraiserKicker: "Fundraiser", fundraiserCard: "Fundraiser", fundraiserTime: "Starts at", fundraiserNow: "We are starting", fundraiserNext: "Next livestream",
  taraweehKicker: "Taraweeh", taraweehCard: "Ramadan", taraweehTime: "Isha adhan", taraweehNow: "The adhan begins", taraweehNext: "Next Taraweeh",
  eidKicker: "Eid prayer", eidCard: "Eid prayer", eidTime: "Prayer at", eidNow: "The prayer begins", eidNext: "Next livestream",
  fundGoal: "Goal", fundRaised: "raised", fundOf: "of", fundDonate: "Donate now!", fundPay: "Scan to donate", fundActions: "Actions", fundSponsors: "Sponsors", fundPerSponsor: "per sponsor",
};
const pair = (own) => Object.fromEntries(Object.keys(ar).map((k) => [k, [own[k] || "", ar[k]]]));
module.exports = { nl: pair(nl), en: pair(en) };
