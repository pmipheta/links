const state = { data: null, query: "" };

const element = (id) => document.getElementById(id);

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return map[character];
  });
}

function matches(item, query) {
  if (!query) return true;
  const haystack = [item.name, item.url, item.user, item.note, ...(item.tags || [])]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function renderCard(item) {
  const tags = (item.tags || [])
    .map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`)
    .join("");

  const target =
    item.kind === "command"
      ? `<code class="cmd">${escapeHtml(item.url)}</code>`
      : `<a class="url" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.url)}</a>`;

  const rows = [];
  if (item.user) {
    rows.push(
      `<div class="row"><span class="label">user</span><code>${escapeHtml(item.user)}</code>` +
        `<button class="copy" data-copy="${escapeHtml(item.user)}">copy</button></div>`,
    );
  }
  if (item.password) {
    rows.push(
      `<div class="row"><span class="label">pass</span>` +
        `<code class="secret" data-secret="${escapeHtml(item.password)}" data-hidden="true">••••••••</code>` +
        `<button class="reveal">show</button>` +
        `<button class="copy" data-copy="${escapeHtml(item.password)}">copy</button></div>`,
    );
  }

  return (
    `<article class="card">` +
    `<div class="card-head"><h3>${escapeHtml(item.name)}</h3>${tags}</div>` +
    `<div class="target">${target}</div>` +
    rows.join("") +
    (item.note ? `<p class="note">${escapeHtml(item.note)}</p>` : "") +
    `</article>`
  );
}

function render() {
  const query = state.query.trim().toLowerCase();
  const container = element("groups");
  let visible = 0;

  const html = (state.data?.groups || [])
    .map((group) => {
      const items = group.items.filter((item) => matches(item, query));
      if (!items.length) return "";
      visible += items.length;
      return (
        `<section class="group"><h2>${escapeHtml(group.name)} ` +
        `<span class="badge">${items.length}</span></h2>` +
        `<div class="grid">${items.map(renderCard).join("")}</div></section>`
      );
    })
    .join("");

  container.innerHTML = html;
  element("count").textContent = `${visible} links`;

  if (!visible) {
    container.innerHTML = `<p class="empty">ไม่พบรายการที่ตรงกับ "${escapeHtml(state.query)}"</p>`;
  }
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  if (button.classList.contains("reveal")) {
    const code = button.parentElement.querySelector(".secret");
    const hidden = code.dataset.hidden !== "false";
    code.textContent = hidden ? code.dataset.secret : "••••••••";
    code.dataset.hidden = hidden ? "false" : "true";
    button.textContent = hidden ? "hide" : "show";
    return;
  }

  if (button.classList.contains("copy")) {
    const original = button.textContent;
    try {
      await navigator.clipboard.writeText(button.dataset.copy || "");
      button.textContent = "copied";
    } catch {
      button.textContent = "failed";
    }
    setTimeout(() => {
      button.textContent = original;
    }, 1200);
  }
});

element("search").addEventListener("input", (event) => {
  state.query = event.target.value;
  render();
});

fetch("/api/links", { headers: { Accept: "application/json" } })
  .then(async (response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.data = await response.json();
    element("title").textContent = state.data.title || "Access Links";
    element("subtitle").textContent = state.data.subtitle || "";
    render();
  })
  .catch((error) => {
    element("groups").innerHTML = `<p class="empty">โหลดข้อมูลไม่สำเร็จ: ${escapeHtml(error.message)}</p>`;
  });
