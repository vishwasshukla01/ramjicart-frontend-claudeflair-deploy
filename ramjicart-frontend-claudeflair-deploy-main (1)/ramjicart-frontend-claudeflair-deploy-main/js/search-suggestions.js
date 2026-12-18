// Search only the currently available catalogue. Never fetch on keystrokes.
window.attachSuggestions = function (input, source, submit) {
    const list = document.createElement("div");
    list.className = "rc-suggestions";
    list.id = input.id + "-options";
    list.role = "listbox";
    list.hidden = true;
    document.body.append(list);
    input.autocomplete = "off";
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", list.id);
    let active = -1;
    function close() {
        active = -1;
        list.hidden = true;
        input.setAttribute("aria-expanded", "false");
        input.removeAttribute("aria-activedescendant");
    }
    function position() {
        if (list.hidden) return;
        const rect = input.getBoundingClientRect();
        const width = Math.min(innerWidth - 24, Math.max(260, rect.width));
        const height = window.visualViewport?.height || innerHeight;
        const above = height - rect.bottom < 155 && rect.top > height / 2;
        Object.assign(list.style, {
            left: Math.max(12, Math.min(rect.left, innerWidth - width - 12)) + "px",
            width: width + "px",
            top: (above ? rect.top - 8 : rect.bottom + 8) + "px",
            transform: above ? "translateY(-100%)" : "",
            maxHeight: Math.min(288, Math.max(0, (above ? rect.top : height - rect.bottom) - 16)) + "px"
        });
    }
    function select(option) {
        input.value = option.textContent;
        close();
        input.dispatchEvent(new Event("input", {bubbles:true}));
        close();
        if (submit) submit();
    }
    function refresh() {
        close();
        const query = input.value.trim().toLowerCase();
        if (!query || document.activeElement !== input) return;
        const groups = [[], [], []], seen = new Set();
        for (const label of source()) {
            if (typeof label !== "string") continue;
            const key = label.trim().toLowerCase();
            if (!key.includes(query) || seen.has(key)) continue;
            seen.add(key);
            groups[key.startsWith(query) ? 0 : key.includes(" " + query) ? 1 : 2].push(label.trim());
        }
        list.replaceChildren();
        for (const name of groups.flat().slice(0, 6)) {
            const row = document.createElement("div");
            row.id = list.id + "-" + list.childElementCount;
            row.setAttribute("role", "option");
            row.textContent = name;
            row.onmousedown = e => e.preventDefault();
            row.onclick = () => select(row);
            list.append(row);
        }
        if (!list.childElementCount) return;
        list.hidden = false;
        input.setAttribute("aria-expanded", "true");
        list.scrollTop = 0;
        position();
    }
    input.addEventListener("keydown", e => {
        if (list.hidden || e.isComposing) return;
        if (e.key === "Enter" && active < 0) return close();
        if (!["ArrowDown","ArrowUp","Enter","Escape"].includes(e.key)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key === "Escape") return close();
        const rows = list.children;
        if (e.key === "Enter") return select(rows[active]);
        if (active >= 0) rows[active].setAttribute("aria-selected", "false");
        active = e.key === "ArrowDown" ? (active+1)%rows.length : (active <= 0 ? rows.length : active)-1;
        rows[active].setAttribute("aria-selected", "true");
        input.setAttribute("aria-activedescendant", rows[active].id);
        rows[active].scrollIntoView({block:"nearest"});
    }, true);
    input.addEventListener("focus", refresh);
    input.addEventListener("input", refresh);
    input.addEventListener("blur", close);
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    window.visualViewport?.addEventListener("resize", position);
    close();
    return refresh;
};
