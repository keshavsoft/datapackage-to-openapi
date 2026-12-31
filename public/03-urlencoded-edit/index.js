const statusEl = document.getElementById("status");
const pickerEl = document.getElementById("picker");
const pickerListEl = document.getElementById("picker-list");
const editorEl = document.getElementById("editor");
const formEl = document.getElementById("edit-form");
const numberEl = document.getElementById("voucherNumber");
const dateEl = document.getElementById("voucherDate");
const refEl = document.getElementById("reference");

const id = new URLSearchParams(window.location.search).get("id");

async function showPicker() {
  const res = await fetch("/api/v1/vouchers", { cache: "no-store" });
  const rows = await res.json();
  pickerListEl.textContent = "";
  if (!Array.isArray(rows) || rows.length === 0) {
    statusEl.textContent = "No vouchers found yet. Create one in Story 01 first.";
    return;
  }
  statusEl.textContent = "Select a voucher below to load its edit form.";
  pickerEl.hidden = false;
  for (const row of rows) {
    const a = document.createElement("a");
    a.href = `./index.html?id=${encodeURIComponent(String(row.id))}`;
    a.className = "picker-item";
    a.textContent = `${row.voucherNumber} — ${row.voucherDate || "no date"} (ID ${row.id})`;
    pickerListEl.append(a);
  }
}

async function loadRecord(recordId) {
  const endpoint = `/api/v1/vouchers/${encodeURIComponent(recordId)}`;
  const res = await fetch(endpoint, { cache: "no-store" });
  if (!res.ok) {
    statusEl.textContent = `Voucher ID ${recordId} not found (HTTP ${res.status}).`;
    return;
  }
  const row = await res.json();
  numberEl.value = row.voucherNumber ?? "";
  dateEl.value = row.voucherDate ?? "";
  refEl.value = row.reference ?? "";
  statusEl.textContent = `Editing ID ${recordId} — submit sends PATCH ${endpoint}.`;
  editorEl.hidden = false;

  formEl.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      voucherNumber: numberEl.value.trim(),
      voucherDate: dateEl.value
    };
    const reference = refEl.value.trim();
    if (reference) payload.reference = reference;

    statusEl.textContent = `Sending PATCH ${endpoint}…`;
    try {
      const patchRes = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await patchRes.json();
      if (!patchRes.ok) {
        statusEl.textContent = `HTTP ${patchRes.status}: ${data.error || JSON.stringify(data)}`;
        return;
      }
      statusEl.textContent = `Updated voucher ${data.voucherNumber} (ID ${data.id}) — HTTP ${patchRes.status}.`;
    } catch (err) {
      statusEl.textContent = `Request failed: ${err.message}`;
    }
  });
}

if (id) {
  loadRecord(id).catch((err) => { statusEl.textContent = err.message; });
} else {
  showPicker().catch((err) => { statusEl.textContent = err.message; });
}
