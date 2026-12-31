const formEl = document.getElementById("create-form");
const statusEl = document.getElementById("status");
const dateEl = document.getElementById("voucherDate");

if (!dateEl.value) {
  const today = new Date();
  dateEl.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

formEl.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    voucherNumber: document.getElementById("voucherNumber").value.trim(),
    voucherDate: dateEl.value
  };
  const reference = document.getElementById("reference").value.trim();
  if (reference) payload.reference = reference;

  statusEl.textContent = "Sending POST /api/v1/vouchers…";
  try {
    const res = await fetch("/api/v1/vouchers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      statusEl.textContent = `HTTP ${res.status}: ${data.error || JSON.stringify(data)}`;
      return;
    }
    statusEl.textContent = `Created voucher ${data.voucherNumber} (ID ${data.id}) — HTTP ${res.status}.`;
    formEl.reset();
    dateEl.value = payload.voucherDate;
  } catch (err) {
    statusEl.textContent = `Request failed: ${err.message}`;
  }
});
