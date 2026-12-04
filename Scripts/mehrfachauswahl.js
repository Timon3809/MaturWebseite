// Dropdown mit Mehrfachauswahl (Themen in den Lernmodi), mit «Alle hinzufügen» und «Alle entfernen».
// createMultiSelect(mount, { label, allText, noneText, unit, onChange(values) })
// liefert { setItems(items, selectedValues) } mit items = [{ value, label, group? }].
(() => {
  window.createMultiSelect = (mount, { label, allText, noneText, unit, onChange }) => {
    mount.classList.add("multi-select");
    mount.innerHTML = `
      <details>
        <summary class="field-control glossary-filter" aria-label="${label}"><span></span></summary>
        <div class="multi-select-panel" role="group" aria-label="${label}">
          <div class="multi-select-tools">
            <button class="learn-mode" type="button" data-select="all">Alle hinzufügen</button>
            <button class="learn-mode" type="button" data-select="none">Alle entfernen</button>
          </div>
          <div class="multi-select-list"></div>
        </div>
      </details>`;
    const details = mount.querySelector("details");
    const summary = mount.querySelector("summary");
    const list = mount.querySelector(".multi-select-list");
    let items = [];
    let selected = new Set();

    const values = () => items.filter((item) => selected.has(item.value)).map((item) => item.value);

    function update() {
      const chosen = items.filter((item) => selected.has(item.value));
      summary.querySelector("span").innerHTML =
        chosen.length === items.length ? allText
        : !chosen.length ? noneText
        : chosen.length === 1 ? chosen[0].label
        : `${chosen.length} von ${items.length} ${unit}`;
      list.querySelectorAll("input").forEach((box) => {
        box.checked = selected.has(items[Number(box.dataset.index)].value);
      });
    }

    function setItems(nextItems, selectedValues) {
      items = nextItems;
      selected = new Set(selectedValues);
      let group = null;
      list.innerHTML = items.map((item, index) => {
        const heading = item.group && item.group !== group ? `<span class="multi-select-group">${item.group}</span>` : "";
        group = item.group;
        return `${heading}<label class="multi-select-option"><input type="checkbox" data-index="${index}"><span>${item.label}</span></label>`;
      }).join("");
      update();
    }

    list.addEventListener("change", (event) => {
      const { value } = items[Number(event.target.dataset.index)];
      if (event.target.checked) selected.add(value);
      else selected.delete(value);
      update();
      onChange(values());
    });

    mount.querySelector(".multi-select-tools").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-select]");
      if (!button) return;
      selected = new Set(button.dataset.select === "all" ? items.map((item) => item.value) : []);
      update();
      onChange(values());
    });

    // Schliessen beim Klick daneben oder mit Escape; der Fokus bleibt nicht im Dropdown hängen.
    document.addEventListener("pointerdown", (event) => {
      if (!details.open || mount.contains(event.target)) return;
      details.open = false;
      if (mount.contains(document.activeElement)) document.activeElement.blur();
    });
    mount.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !details.open) return;
      details.open = false;
      summary.focus();
    });

    return { setItems };
  };
})();
