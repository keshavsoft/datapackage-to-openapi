const statusEl = document.getElementById("status");
const rowsEl = document.getElementById("rows");
const refreshBtn = document.getElementById("refresh");

function makeEl(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== "") node.textContent = text;
  return node;
}

function makeLink(href, label, className) {
  const a = makeEl("a", className, label);
  a.href = href;
  return a;
}

function renderRow(row) {
  const id = encodeURIComponent(String(row.id));
  const card = makeEl("article", "card");
  const head = makeEl("div", "card-head");
  head.append(makeEl("h2", "", row.voucherNumber || "(unnamed)"), makeEl("code", "", `ID ${row.id}`));

  const meta = makeEl("dl", "meta");
  meta.append(makeEl("dt", "", "Date"), makeEl("dd", "", row.voucherDate || "—"));
  meta.append(makeEl("dt", "", "Reference"), makeEl("dd", "", row.reference || "—"));

  const actions = makeEl("div", "actions");
  actions.append(
    makeLink(`../03-urlencoded-edit/index.html?id=${id}`, "Edit (PATCH)", "act act-edit"),
    makeLink(`../04-urlencoded-delete/index.html?id=${id}`, "Delete (DELETE)", "act act-del")
  );

  card.append(head, meta, actions);
  return card;
}

async function load() {
  statusEl.textContent = "Loading vouchers…";
  rowsEl.textContent = "";
  try {
    const res = await fetch("/api/v1/vouchers", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) {
      statusEl.textContent = "No vouchers yet. Start with Story 01.";
      return;
    }
    statusEl.textContent = `Showing ${data.length} voucher${data.length === 1 ? "" : "s"}.`;
    for (const row of data) rowsEl.append(renderRow(row));
  } catch (err) {
    statusEl.textContent = `Could not load vouchers: ${err.message}`;
  }
}

refreshBtn.addEventListener("click", load);
load();
