"use strict";
(() => {
  const form = $("#submission");
  const student = $("#student");
  const schoolClass = $("#schoolClass");
  const recipient = $("#recipient").textContent.trim();
  const status = $("#deliveryStatus");
  const preview = $("#mailText");
  const campaign = "[URLO-2026-27]";
  let suggestedName = "";

  function message() {
    const title = $("#titleText").value.trim() || "Senza titolo";
    const name = student.value.trim();
    const group = schoolClass.value.trim().toUpperCase();
    const subject = [campaign, group, title].join(" | ");
    const body = [
      "Nome: " + name,
      "Classe: " + group,
      "Titolo: " + title,
      "",
      "Testo:",
      $("#poem").value.trim(),
      "",
      "--- Fine poesia ---",
    ].join("\n");
    return { subject, body };
  }

  function update() {
    if (student.value === suggestedName) {
      suggestedName = $("#author").value.trim();
      student.value = suggestedName;
    }
    const { subject, body } = message();
    preview.value = "A: " + recipient + "\nOggetto: " + subject + "\n\n" + body;
    status.textContent = "";
  }
  $(".studio").addEventListener("input", update);
  $("#delivery").addEventListener("toggle", update);
  update();

  function base64(text) {
    return btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(""));
  }
  function encodedSubject(subject) {
    // Fold between Unicode characters, keeping each RFC 2047 word below 75 bytes.
    return subject
      .match(/.{1,11}/gu)
      .map((part) => "=?UTF-8?B?" + base64(part) + "?=")
      .join("\r\n ");
  }
  function wrap(data) {
    return data.match(/.{1,76}/g).join("\r\n");
  }
  function downloadDraft(subject, body) {
    const boundary = "urlo_2026_27";
    const png = $("#card").toDataURL("image/png").split(",")[1];
    const data = [
      "X-Unsent: 1",
      "To: " + recipient,
      "Subject: " + encodedSubject(subject),
      "MIME-Version: 1.0",
      'Content-Type: multipart/mixed; boundary="' + boundary + '"',
      "",
      "--" + boundary,
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      wrap(base64(body.replaceAll("\n", "\r\n"))),
      "--" + boundary,
      'Content-Type: image/png; name="poesia.png"',
      'Content-Disposition: attachment; filename="poesia.png"',
      "Content-Transfer-Encoding: base64",
      "",
      wrap(png),
      "--" + boundary + "--",
      "",
    ].join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([data], { type: "message/rfc822" }));
    link.download = "poesia.eml";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    if ($("#save").disabled) {
      status.textContent = $("#status").textContent || "Controlla i versi prima dell’invio.";
      return;
    }
    const { subject, body } = message();
    if (event.submitter === $("#webmail")) {
      status.textContent = "Allega il PNG e verifica che il testo sia completo prima di inviare.";
      location.href =
        "mailto:" +
        recipient +
        "?subject=" +
        encodeURIComponent(subject) +
        "&body=" +
        encodeURIComponent(body.replaceAll("\n", "\r\n"));
      return;
    }
    try {
      downloadDraft(subject, body);
      status.textContent = "Apri poesia.eml e premi Invia per completare la consegna.";
    } catch {
      status.textContent = "Impossibile creare la bozza. Usa la procedura per la webmail.";
    }
  };
})();
