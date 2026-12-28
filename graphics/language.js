/* The language of the pages for the operator. (The texts on the screens themselves are in server/labels.js.)
   The pages are written in English; WORDS holds the other languages. t("Saved") gives the text in the language of this browser.
   {} stands for anything: a number, a name or another text. An unknown text stays English; tests/language.test.js finds what is missing.
   Automatic follows the browser, which follows the system. A choice made with the list in the menu is kept in this browser. */
(function (out) {
  const WORDS = {
    nl: {
      // the same in Dutch
      ...Object.fromEntries(["Livestream", "Intro", "Outro", "Thumbnail", "Jumuah", "Taraweeh", "YouTube", "Link", "Links", "IBAN", "Focus", "Overlay", "Logo", "Instagram", "Facebook", "Website",
        "WhatsApp", "Studio", "Stream", "Mic", "Adhan", "Khutbah 1", "Khutbah 2", "Iqama", "LIVE"].map((w) => [w, w])),
      Title: "Titel",

      // menu and kinds
      Language: "Taal", Automatic: "Automatisch", Fundraiser: "Benefiet", Looks: "Uiterlijk", Screens: "Schermen", "All screens": "Alle schermen", Control: "Bediening",
      Lecture: "Lezing", "Eid prayer": "Eid-gebed", "Friday sermon": "Vrijdagpreek", CURRENT: "NU",

      // livestream
      Date: "Datum", Start: "Aanvang", "Isha adhan": "Adhan Isha", "From the website": "Van de website", Night: "Nacht", Which: "Welke", Topic: "Onderwerp", Speaker: "Spreker",
      Arabic: "Arabisch", "(Arabic)": "(Arabisch)", Flyer: "Flyer", "in the intro": "in de intro", Remove: "Verwijderen", "Loading…": "Laden…",
      Default: "Standaard", "Own photo with text": "Eigen foto met tekst", "Own thumbnail": "Eigen thumbnail", Image: "Afbeelding",
      "Show title": "Titel tonen", Update: "Bijwerken", Refresh: "Vernieuwen", Broadcast: "Uitzending", "Current title": "Huidige titel", "New title": "Nieuwe titel",
      "Put on YouTube": "Op YouTube zetten", "On YouTube": "Staat op YouTube", "YouTube changed the title": "YouTube heeft de titel aangepast", "Working…": "Bezig…",
      "Pick a broadcast": "Kies een uitzending", "No planned broadcast": "Geen geplande uitzending", "Live now": "Nu live", Planned: "Gepland", "Update first": "Eerst bijwerken",
      "Translating…": "Vertalen…", "No suggestion ({})": "Geen suggestie ({})", unknown: "onbekend", "Matches the suggestion.": "Komt overeen met de suggestie.", "Suggestion:": "Suggestie:", Use: "Overnemen",
      "Cut from {} to {} characters.": "Ingekort van {} naar {} tekens.", "Max {} characters.": "Maximaal {} tekens.",
      "Leave without updating?": "Verlaten zonder bij te werken?", "Leave without saving?": "Verlaten zonder op te slaan?",
      "not found": "niet gevonden", "no server": "geen server", open: "openen",
      "No camera": "Geen camera", "Title bar": "Titelbalk", Donations: "Donaties", Verses: "Verzen", Reading: "Qira'a", Juz: "Juz",
      "Intro with a flyer": "Intro met flyer", "Intro at the start time": "Intro op de aanvangstijd", "For the operator": "Voor de bediening",

      // saving
      Save: "Opslaan", "Saving…": "Opslaan…", Saved: "Opgeslagen", "Not saved": "Niet opgeslagen", "not loaded yet": "nog niet geladen", "Save first": "Eerst opslaan",
      "No connection": "Geen verbinding", "Server error": "Serverfout", "Server error {}": "Serverfout {}",

      // fundraiser
      Numbers: "Cijfers", "From the sheet": "Uit de sheet", Raised: "Opgehaald", "New gift": "Nieuwe gift", "+ Add": "+ Toevoegen", Goal: "Doel", "Donate link": "Donatielink",
      Milestones: "Mijlpalen", "+ Milestone": "+ Mijlpaal", "No focus": "Geen focus", Actions: "Acties", "+ Action": "+ Actie", Sponsors: "Dragers",
      Count: "Aantal", Target: "Beoogd aantal", "Amount each": "Bedrag per drager", Name: "Naam", Amount: "Bedrag", Collected: "Opgehaald", Text: "Tekst", Done: "Klaar",
      "{}: at most {} characters": "{}: maximaal {} tekens", "{}: a number from 0": "{}: een getal vanaf 0", "{}: at most {} rows": "{}: maximaal {} rijen",
      "Milestone {}": "Mijlpaal {}", "Milestone {} amount": "Mijlpaal {}, bedrag", "Milestone {} collected": "Mijlpaal {}, opgehaald",
      "Action {}": "Actie {}", "Action {} text": "Actie {}, tekst", "Action {} count": "Actie {}, aantal", "Action {} target": "Actie {}, beoogd aantal",
      Milestone: "Mijlpaal", Action: "Actie", Unassigned: "Zonder bestemming", "Sponsor target": "Beoogd aantal dragers", "Amount per sponsor": "Bedrag per drager",
      "name missing": "naam ontbreekt", "amount missing": "bedrag ontbreekt", "title missing": "titel ontbreekt", "letters and digits only": "alleen letters en cijfers", "starts with https://": "begint met https://",
      "The numbers come from the sheet": "De cijfers komen uit de sheet", "Nothing to save": "Niets om op te slaan", "above 0": "meer dan 0", "names must differ": "elke naam moet anders zijn", "unknown milestone": "onbekende mijlpaal",
      "File not readable": "Bestand niet leesbaar", "No sheet set": "Geen sheet ingesteld", "no address set": "geen adres ingesteld", "not reachable": "niet bereikbaar",
      "not a JSON or CSV sheet": "geen JSON- of CSV-sheet", "cannot be read": "kan niet gelezen worden", "no rows": "geen rijen", "columns not found": "kolommen niet gevonden", "{} is not an amount": "{} is geen bedrag",

      // looks
      "Not saved yet": "Nog niet opgeslagen", "Undo changes": "Wijzigingen terugdraaien", "Colour sets": "Kleursets", Colours: "Kleuren", "Shape and fonts": "Vorm en lettertypen", Square: "Recht", Round: "Rond", Corners: "Hoeken",
      "Pattern in the background": "Patroon op de achtergrond", Fonts: "Lettertypen", Pictures: "Afbeeldingen", Names: "Namen", "Texts on the screens": "Teksten op de schermen", "Kind of livestream": "Soort livestream",
      Background: "Achtergrond", "Background dark": "Achtergrond donker", Glow: "Gloed", "Arabic and lines": "Arabisch en lijnen", "Lines on light": "Lijnen op licht", "Arabic on light": "Arabisch op licht",
      "Light background": "Lichte achtergrond", "Text on light": "Tekst op licht", "Quiet text": "Rustige tekst", "Buttons on this PC": "Knoppen op deze pc",
      "Navy & gold": "Marineblauw & goud", "Green & gold": "Groen & goud", Burgundy: "Bordeaux", Teal: "Petrol", Sand: "Zand", "Black & gold": "Zwart & goud",
      "Light text on Background": "Lichte tekst op Achtergrond", "Arabic and lines on Background": "Arabisch en lijnen op Achtergrond",
      "Background dark on Arabic and lines (label above the title)": "Achtergrond donker op Arabisch en lijnen (label boven de titel)", "Hard to read: {}": "Slecht leesbaar: {}",
      "Arabic titles": "Arabische titels", "Font on this PC…": "Lettertype op deze pc…", "Font name": "Naam lettertype", "{}, code": "{}, code", "{}: font name": "{}: naam lettertype", "{}, Arabic": "{}, Arabisch",
      Emblem: "Embleem", Pattern: "Patroon", "Thumbnail photo": "Foto thumbnail", "WhatsApp channel": "WhatsApp-kanaal",
      "Before the start": "Voor de aanvang", "Above the countdown": "Boven de aftelklok", "Thank you": "Bedankje", "Above the QR codes": "Boven de QR-codes", "Under the website": "Onder de website", Follow: "Volgen",
      "Days and hours, short": "Dagen en uren, kort", "Ramadan night": "Nacht van Ramadan", Of: "Van", "Above the account": "Boven het rekeningnummer", "Above the donate code": "Boven de donatiecode", "Per sponsor": "Per drager",
      "What it is": "Wat het is", "Above the clock": "Boven de klok", "Above the start time": "Boven de aanvangstijd", "When it starts": "Als het begint", "Large word at the start": "Groot woord bij het begin", "Next time": "Volgende keer",
      "All livestreams": "Alle livestreams", "Counter: {}": "Teller: {}", Reset: "Herstellen", "Not found on this PC": "Niet gevonden op deze pc", "Start with https://": "Begin met https://", "Letters, digits and spaces only": "Alleen letters, cijfers en spaties",
      "At most 10 MB": "Maximaal 10 MB", Replace: "Vervangen", "Replace: {}?\nIt is on the screens right away. The old one is kept.": "Vervangen: {}?\nHet staat meteen op de schermen. De oude blijft bewaard.",
      "Uploading…": "Uploaden…", Replaced: "Vervangen", "Not replaced": "Niet vervangen",
      "Unknown image": "Onbekende afbeelding", "PNG, JPG, WebP or SVG only": "Alleen PNG, JPG, WebP of SVG", "PNG or SVG only": "Alleen PNG of SVG", "PNG, JPG or WebP only": "Alleen PNG, JPG of WebP",
      "{}: text of at most {} characters": "{}: tekst van maximaal {} tekens", "Label {}": "Tekst {}", "Link {}": "Link {}", "Arabic name": "Arabische naam", "two texts, own language and Arabic": "twee teksten, eigen taal en Arabisch",
      "Colour {}": "Kleur {}", "use #rrggbb": "gebruik #rrggbb", "Font {}": "Lettertype {}", "letters, digits and spaces only": "alleen letters, cijfers en spaties", "0 to 2": "0 tot 2",

      // answers of the server
      "Unknown kind of livestream": "Onbekend soort livestream", "Invalid data": "Ongeldige gegevens", "Invalid data ({})": "Ongeldige gegevens ({})", "Too long: max {} characters ({})": "Te lang: maximaal {} tekens ({})",
      "Pick a date": "Kies een datum", "Pick a start time": "Kies een aanvangstijd", "1 to 30": "1 tot 30", "Unknown flyer": "Onbekende flyer", "Not prepared for today": "Niet klaargezet voor vandaag",
      "website returned {}": "website gaf {}", "The website has no Isha time for this day yet": "De website heeft nog geen Isha-tijd voor deze dag", "type the time in": "vul de tijd zelf in",
      "No website for the Isha time in masjid.json": "Geen website voor de Isha-tijd in masjid.json", "No jumuah time in masjid.json": "Geen jumuah-tijd in masjid.json", "jumuah time not found on the website": "jumuah-tijd niet gevonden op de website",
      "The new title has changed in the meantime": "De nieuwe titel is intussen veranderd", "The title on YouTube has changed in the meantime": "De titel op YouTube is intussen veranderd", "Broadcast not found": "Uitzending niet gevonden",
      "CF_ACCOUNT_ID and CF_AI_TOKEN are missing in keys/.env": "CF_ACCOUNT_ID en CF_AI_TOKEN ontbreken in keys/.env", "YT_CLIENT_ID or YT_CLIENT_SECRET is missing in keys/.env": "YT_CLIENT_ID of YT_CLIENT_SECRET ontbreekt in keys/.env",
      "Too large": "Te groot", "Not allowed": "Niet toegestaan", "Wrong type": "Verkeerd type", "Not logged in yet": "Nog niet ingelogd", "Log in again": "Log opnieuw in", "YouTube is not reachable": "YouTube is niet bereikbaar",

      // control
      "Skip livestream": "Livestream overslaan", Listener: "Luisteraar", Picture: "Beeld", Panic: "Paniek", "Practice mode: nothing is sent to {}": "Oefenmodus: er gaat niets naar {}", "Missing in {}: {}": "Ontbreekt in {}: {}",
      "Jumuah {}": "Jumuah {}", "No jumuah time": "Geen jumuah-tijd", "no jumuah time": "geen jumuah-tijd", "Jumuah time not refreshed, last known: {}": "Jumuah-tijd niet vernieuwd, laatst bekend: {}", "Automatic is off": "Automatisch staat uit",
      "{} gone": "{} weg", "Stream off": "Stream uit", "Stream on": "Stream aan", "Mic on": "Mic aan", "Mic off": "Mic uit", "Hears: {}": "Hoort: {}", "waiting for adhan": "wacht op adhan", "Not listening": "Luistert niet", "On now": "Nu bezig", "Go to {}?": "Naar {}?", "Follows: {}": "Volgt: {}", "waiting for recitation": "wacht op recitatie", "{} s behind": "{} s vertraging",
      "Stream delay not set": "Vertraging niet ingesteld", "no cameras in masjid.json": "geen camera's in masjid.json",
      Pause: "Pauze", Prayer: "Gebed", "End of prayer": "Einde gebed", Skip: "Overslaan", Restore: "Terugzetten", "Nothing planned today": "Vandaag niets gepland", "No more steps today": "Geen stappen meer vandaag",
      in: "over", "(manual) in": "(handmatig) over", planned: "gepland", now: "nu", done: "klaar", missed: "gemist", skipped: "overgeslagen", error: "fout",
      "Check studio": "Studio controleren", "Intro and stream on": "Intro en stream aan", "Mic on, Quran off": "Mic aan, Quran uit", "Outro (safety net)": "Outro (vangnet)", "Stream off, mic off": "Stream uit, mic uit",
      "Stop the stream?": "De stream stoppen?", "Go to the outro? After that the stream stops by itself.": "Naar de outro? Daarna stopt de stream vanzelf.", "Do nothing automatically today?": "Vandaag niets automatisch doen?",
      Failed: "Mislukt", "Agent not reachable": "Agent niet bereikbaar", "server error": "serverfout", "unknown action": "onbekende actie", "JSON only": "alleen JSON", starting: "start op",
      "vMix not reachable": "vMix niet bereikbaar", "vMix not responding": "vMix reageert niet", "vMix returned {}": "vMix gaf {}", "{} is missing in vMix": "{} ontbreekt in vMix",
      "OBS not reachable": "OBS niet bereikbaar", "OBS not responding": "OBS reageert niet", "OBS password is wrong": "OBS-wachtwoord klopt niet", 'no scene has "{}"': 'geen scène met "{}"',
    },
  };
  const LANGUAGES = { en: "English", nl: "Nederlands" };

  // Longest first, so "Milestone {} amount" goes before "Milestone {}"
  const patterns = {};
  for (const [lang, words] of Object.entries(WORDS)) {
    patterns[lang] = Object.entries(words).filter(([k]) => k.includes("{}")).sort(([a], [b]) => b.length - a.length)
      .map(([k, v]) => [new RegExp("^" + k.split("{}").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("([\\s\\S]+?)") + "$"), v]);
  }
  function translate(text, lang) {
    const words = WORDS[lang], s = String(text ?? "");
    if (!words || !s) return s;
    if (Object.hasOwn(words, s)) return words[s];
    for (const [re, to] of patterns[lang]) {
      const m = re.exec(s);
      if (m) { let i = 1; return to.replace(/\{\}/g, () => translate(m[i++], lang)); }
    }
    // several messages, or "what: why"
    for (const between of ["\n", "; ", ": "]) {
      const i = s.indexOf(between);
      if (i > 0) return translate(s.slice(0, i), lang) + between + translate(s.slice(i + between.length), lang);
    }
    return s;
  }

  // The first language of the browser that we have, else English
  function detect(wanted) {
    for (const l of wanted) { const k = String(l).toLowerCase().split("-")[0]; if (LANGUAGES[k]) return k; }
    return "en";
  }

  if (typeof document === "undefined") return Object.assign(out, { WORDS, LANGUAGES, translate, detect });

  // ---------- in the browser ----------
  const KEY = "language", store = { get() { try { return localStorage.getItem(KEY); } catch { return null; } }, set(v) { try { if (LANGUAGES[v]) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* this visit only */ } } };
  // the control page has another address, so the choice goes along in the link
  const asked = new URLSearchParams(location.search).get("lang");
  if (asked) store.set(asked);
  const chosen = LANGUAGES[store.get()] ? store.get() : LANGUAGES[asked] ? asked : "auto";
  const automatic = detect(navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]);
  const lang = chosen === "auto" ? automatic : chosen;
  const t = (text) => translate(text, lang);

  document.documentElement.lang = lang;
  document.title = t(document.title);
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, (n) => (/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
  while (walk.nextNode()) { const n = walk.currentNode, s = n.data.trim(); if (s) n.data = n.data.replace(s, () => t(s)); }
  for (const a of ["aria-label", "placeholder"]) for (const el of document.querySelectorAll(`[${a}]`)) el.setAttribute(a, t(el.getAttribute(a)));

  const bar = document.querySelector("nav.top") || document.querySelector("header");
  if (bar) {
    const pick = document.createElement("select");
    pick.className = "language"; pick.setAttribute("aria-label", t("Language"));
    pick.append(new Option(`${t("Automatic")} (${LANGUAGES[automatic]})`, "auto"), ...Object.entries(LANGUAGES).map(([k, name]) => new Option(name, k)));
    pick.value = chosen;
    pick.onchange = () => {
      if (window.unsaved && window.unsaved() && !confirm(t("Leave without saving?"))) { pick.value = chosen; return; }
      store.set(pick.value);
      const u = new URL(location.href); u.searchParams.delete("lang");
      if (u.href === location.href) location.reload(); else location.replace(u);
    };
    bar.append(pick);
  }
  Object.assign(window, { t, LANG: lang, LOCALE: { en: "en-GB", nl: "nl-NL" }[lang], languageParam: "?lang=" + chosen });
})(typeof module === "object" ? module.exports : {});
