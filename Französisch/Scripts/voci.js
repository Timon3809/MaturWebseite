// Französisch-Voci: lädt die Vokabeln, bietet die Auswahl nach Thema oder Seitenbereich
// und übergibt die Auswahl an den gemeinsamen Lernmodus (Scripts/glossar-quiz.js).
// Datenformat: [{ fr, de, topic, subtopic, page }]
(() => {
  const DATA_KEY = "voci-franzoesisch-daten";
  const SELECTION_KEY = "voci-franzoesisch-auswahl";
  const byId = (id) => document.getElementById(id);

  const read = (key) => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  };
  const clean = (value) => String(value ?? "").replace(/[<>]/g, "").replace(/&/g, "&amp;").replace(/"/g, "”").trim();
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
      label: `${subtopic || topic} · S. ${row.page}`
    });
  });

  const pages = rows.map((row) => row.page);
  const firstPage = pages.reduce((a, b) => Math.min(a, b));
  const lastPage = pages.reduce((a, b) => Math.max(a, b));

  const saved = read(SELECTION_KEY) ?? {};
  const selection = {
    by: saved.by === "page" ? "page" : "topic",
    topic: categories[saved.topic] ? saved.topic : "all",
    subtopic: subtopics.get(saved.topic)?.has(saved.subtopic) ? saved.subtopic : "all",
    from: Number.isInteger(saved.from) ? saved.from : firstPage,
    to: Number.isInteger(saved.to) ? saved.to : firstPage
  };

  const topicSelect = byId("learn-topic");
  const subtopicSelect = byId("voci-subtopic");
  const fromInput = byId("voci-from");
  const toInput = byId("voci-to");
  const hint = byId("voci-range-hint");
  const option = (value) => `<option value="${value}">${value}</option>`;

  topicSelect.insertAdjacentHTML("beforeend", Object.keys(categories).map(option).join(""));
  topicSelect.value = selection.topic;

  function fillSubtopics() {
    const names = [...(subtopics.get(selection.topic) ?? [])];
    subtopicSelect.hidden = !names.length;
    subtopicSelect.innerHTML = `<option value="all">Alle Unterthemen</option>${names.map(option).join("")}`;
    subtopicSelect.value = selection.subtopic;
  }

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
  topicSelect.addEventListener("change", () => {
    selection.topic = topicSelect.value;
    selection.subtopic = "all";
    fillSubtopics();
    apply();
  });
  subtopicSelect.addEventListener("change", () => {
    selection.subtopic = subtopicSelect.value;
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
      return (selection.topic === "all" || entry.topic === selection.topic) &&
        (selection.subtopic === "all" || entry.subtopic === selection.subtopic);
    },
    sourceLabel() {
      if (selection.by === "page") return `den Seiten ${selection.from}–${selection.to}`;
      if (selection.topic === "all") return "allen Themen";
      return selection.subtopic === "all" ? selection.topic : selection.subtopic;
    }
  };

  const quiz = document.createElement("script");
  quiz.src = "../Scripts/glossar-quiz.js";
  document.body.append(quiz);
})();
