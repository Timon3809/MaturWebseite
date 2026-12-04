// Französisch-Voci: lädt die Vokabeln, bietet die Auswahl nach Thema oder Seitenbereich
// und übergibt die Auswahl an den gemeinsamen Lernmodus (Scripts/glossar-quiz.js).
// Datenformat: [{ fr, de, topic, subtopic, page, verwandt?: { synonyme, antonyme, familie } }]
(() => {
  const DATA_KEY = "voci-franzoesisch-daten";
  const SELECTION_KEY = "voci-franzoesisch-auswahl";
  const byId = (id) => document.getElementById(id);

  const read = (key) => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  };
  const clean = (value) => String(value ?? "").replace(/[<>]/g, "").replace(/&/g, "&amp;").replace(/"/g, "”").trim();
  const words = (list) => Array.isArray(list) ? list.map(clean).filter(Boolean) : [];
  const usable = (rows) => Array.isArray(rows)
    ? rows.filter((row) => row && row.fr && row.de && row.topic && Number.isInteger(row.page))
    : [];

  const local = usable(window.vociRaw);
  const rows = local.length ? local : usable(read(DATA_KEY));

  if (!rows.length) {
    byId("voci-import").hidden = false;
    byId("voci-file").addEventListener("change", async (event) => {
      const error = byId("voci-import-error");
      try {
        const imported = usable(JSON.parse(await event.target.files[0].text()));
        if (!imported.length) throw new Error("Die Datei enthält keine Vokabeln.");
        localStorage.setItem(DATA_KEY, JSON.stringify(imported));
        location.reload();
      } catch (problem) {
        error.textContent = `Import nicht möglich: ${problem.message}`;
        error.hidden = false;
      }
    });
    return;
  }

  const categories = {};
  const subtopics = new Map();
  rows.forEach((row) => {
    const topic = clean(row.topic);
    const subtopic = clean(row.subtopic);
    if (!categories[topic]) {
      categories[topic] = [];
      subtopics.set(topic, new Set());
    }
    if (subtopic) subtopics.get(topic).add(subtopic);
    categories[topic].push({
      term: clean(row.fr),
      definition: clean(row.de),
      subtopic,
      page: row.page,
      related: {
        synonyme: words(row.verwandt?.synonyme),
        antonyme: words(row.verwandt?.antonyme),
        familie: words(row.verwandt?.familie)
      },
      label: `${subtopic || topic} · S. ${row.page}`
    });
  });

  const pages = rows.map((row) => row.page);
  const firstPage = pages.reduce((a, b) => Math.min(a, b));
  const lastPage = pages.reduce((a, b) => Math.max(a, b));

  const topicNames = Object.keys(categories);
  // Gleich benannte Unterthemen verschiedener Themen bleiben getrennt.
  const subKey = (topic, subtopic) => `${topic} › ${subtopic}`;
  const subKeys = (topic) => [...subtopics.get(topic)].map((name) => subKey(topic, name));

  const saved = read(SELECTION_KEY) ?? {};
  // topics: null = alle Themen. excluded: abgewählte Unterthemen.
  let savedTopics = Array.isArray(saved.topics) ? saved.topics.filter((topic) => categories[topic]) : null;
  let savedExcluded = Array.isArray(saved.excluded) ? saved.excluded : [];
  // Frühere Einzelauswahl übernehmen.
  if (categories[saved.topic]) {
    savedTopics = [saved.topic];
    if (subtopics.get(saved.topic).has(saved.subtopic)) {
      savedExcluded = subKeys(saved.topic).filter((key) => key !== subKey(saved.topic, saved.subtopic));
    }
  }
  const selection = {
    by: saved.by === "page" ? "page" : "topic",
    topics: savedTopics,
    excluded: savedExcluded,
    from: Number.isInteger(saved.from) ? saved.from : firstPage,
    to: Number.isInteger(saved.to) ? saved.to : firstPage
  };

  const subtopicMount = byId("voci-subtopic");
  const chosenTopics = () => selection.topics ?? topicNames;
  const fromInput = byId("voci-from");
  const toInput = byId("voci-to");
  const hint = byId("voci-range-hint");

  const topicPicker = window.createMultiSelect(byId("learn-topic"), {
    label: "Themen",
    allText: "Alle Themen",
    noneText: "Kein Thema",
    unit: "Themen",
    onChange(topics) {
      selection.topics = topics.length === topicNames.length ? null : topics;
      fillSubtopics();
      apply();
    }
  });

  const subtopicPicker = window.createMultiSelect(subtopicMount, {
    label: "Unterthemen",
    allText: "Alle Unterthemen",
    noneText: "Kein Unterthema",
    unit: "Unterthemen",
    onChange(keys) {
      const visible = chosenTopics().flatMap(subKeys);
      selection.excluded = [
        ...selection.excluded.filter((key) => !visible.includes(key)),
        ...visible.filter((key) => !keys.includes(key))
      ];
      apply();
    }
  });

  function fillSubtopics() {
    const topics = chosenTopics();
    const items = topics.flatMap((topic) => [...subtopics.get(topic)].map((name) => ({
      value: subKey(topic, name),
      label: name,
      group: topics.length > 1 ? topic : undefined
    })));
    subtopicMount.hidden = !items.length;
    subtopicPicker.setItems(items, items.map((item) => item.value).filter((key) => !selection.excluded.includes(key)));
  }

  topicPicker.setItems(topicNames.map((topic) => ({ value: topic, label: topic })), chosenTopics());

  [fromInput, toInput].forEach((input) => {
    input.min = firstPage;
    input.max = lastPage;
  });
  fromInput.value = selection.from;
  toInput.value = selection.to;

  const rangeValid = () => Number.isInteger(selection.from) && Number.isInteger(selection.to) && selection.from <= selection.to;

  function showControls() {
    byId("voci-by-topic").hidden = selection.by !== "topic";
    byId("voci-by-page").hidden = selection.by !== "page";
    byId("voci-select-by").querySelectorAll("button").forEach((button) => {
      const active = button.dataset.by === selection.by;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    const valid = rangeValid();
    hint.classList.toggle("is-wrong", !valid);
    hint.textContent = valid
      ? `Verfügbar: Seite ${firstPage}–${lastPage}`
      : "Die Anfangsseite darf nicht nach der Endseite liegen, beide Felder müssen ausgefüllt sein.";
  }

  function apply() {
    showControls();
    try { localStorage.setItem(SELECTION_KEY, JSON.stringify(selection)); } catch { /* Speicher nicht verfügbar */ }
    document.dispatchEvent(new Event("glossar-quiz:rebuild"));
  }

  byId("voci-select-by").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-by]");
    if (!button) return;
    selection.by = button.dataset.by;
    apply();
  });
  [fromInput, toInput].forEach((input) => input.addEventListener("change", () => {
    selection.from = Number.parseInt(fromInput.value, 10);
    selection.to = Number.parseInt(toInput.value, 10);
    apply();
  }));

  if (!local.length) {
    const forget = byId("voci-forget");
    forget.hidden = false;
    forget.addEventListener("click", () => {
      if (!confirm("Importierte Vokabeln aus diesem Browser entfernen?")) return;
      localStorage.removeItem(DATA_KEY);
      location.reload();
    });
  }

  fillSubtopics();
  showControls();
  byId("voci-learn").hidden = false;

  window.subjectData = { glossary: { categories } };
  window.glossaryLearn = {
    labels: { term: "Französisch", definition: "Deutsch" },
    filter(entry) {
      if (selection.by === "page") {
        return rangeValid() && entry.page >= selection.from && entry.page <= selection.to;
      }
      return chosenTopics().includes(entry.topic) &&
        !selection.excluded.includes(subKey(entry.topic, entry.subtopic));
    },
    sourceLabel() {
      if (selection.by === "page") return `den Seiten ${selection.from}–${selection.to}`;
      const topics = chosenTopics();
      const all = topics.flatMap(subKeys);
      const active = all.filter((key) => !selection.excluded.includes(key));
      if (topics.length === 1) {
        if (active.length === all.length) return topics[0];
        return active.length === 1 ? active[0] : `ausgewählten Unterthemen von ${topics[0]}`;
      }
      if (topics.length === topicNames.length && active.length === all.length) return "allen Themen";
      return "den ausgewählten Themen";
    }
  };

  const quiz = document.createElement("script");
  quiz.src = "../Scripts/glossar-quiz.js";
  document.body.append(quiz);
})();
