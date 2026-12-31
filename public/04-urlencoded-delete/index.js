const statusEl = document.getElementById("status");
const pickerEl = document.getElementById("picker");
const pickerListEl = document.getElementById("picker-list");
const confirmEl = document.getElementById("confirm");
const summaryEl = document.getElementById("summary");
const formEl = document.getElementById("delete-form");

const id = new URLSearchParams(window.location.search).get("id");

function addPair(dl, key, val) {
  const dt = document.createElement("dt");
  dt.textContent = key;
  const dd = document.createElement("dd");
  dd.textContent = val;
  dl.append(dt, dd);
}

async function showPicker() {
  const res = await fetch("/api/v1/vouchers", { cache: "no-store" });
  const rows = await res.json();
  pickerListEl.textContent = "";
  if (!Array.isArray(rows) || rows.length === 0) {
    statusEl.textContent = "No vouchers found to delete.";
    return;
  }
  statusEl.textContent = "Select a voucher to open its delete confirmation.";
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
  summaryEl.textContent = "";
  addPair(summaryEl, "ID", String(row.id));
  addPair(summaryEl, "Voucher Number", row.voucherNumber || "—");
  addPair(summaryEl, "Date", row.voucherDate || "—");
  addPair(summaryEl, "Reference", row.reference || "—");

  statusEl.textContent = `Ready to send DELETE ${endpoint}.`;
  confirmEl.hidden = false;

  formEl.addEventListener("submit", async (event) => {
    event.preventDefault();
    statusEl.textContent = `Sending DELETE ${endpoint}…`;
    try {
      const delRes = await fetch(endpoint, { method: "DELETE" });
      if (delRes.status === 204) {
        confirmEl.hidden = true;
        statusEl.textContent = `Deleted voucher ID ${recordId} — HTTP 204.`;
        return;
      }
      const data = await delRes.json();
      statusEl.textContent = `HTTP ${delRes.status}: ${data.error || JSON.stringify(data)}`;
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
