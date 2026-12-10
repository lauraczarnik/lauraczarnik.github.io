/* Envía los formularios de contacto por AJAX (FormSubmit) sin salir de la página.
   Sin JavaScript, el formulario sigue funcionando con su envío normal. */
(function () {
  var HOST = "https://formsubmit.co/";
  var TIMEOUT_MS = 20000;
  var FALLBACK = {
    send_btn: "Enviar",
    sending: "Enviando...",
    sent: "¡Mensaje enviado! Gracias por escribirme.",
    send_error: "No se ha podido enviar el mensaje. Puede contactarme a través del correo"
  };

  // Cambia el texto y su data-i18n, para que también se traduzca al cambiar de idioma.
  function setText(el, key) {
    var dict = (window.SITE_I18N || {})[document.documentElement.lang] || {};
    el.setAttribute("data-i18n", "contact." + key);
    el.textContent = (dict.contact && dict.contact[key]) || FALLBACK[key];
  }

  function setup(form) {
    var button = form.querySelector('button[type="submit"]');
    var endpoint = form.action.replace(HOST, HOST + "ajax/");
    var email = form.action.slice(HOST.length);
    var sending = false;

    // Campo trampa invisible: si un bot lo rellena, FormSubmit descarta el mensaje.
    var honey = document.createElement("input");
    honey.type = "text";
    honey.name = "_honey";
    honey.tabIndex = -1;
    honey.autocomplete = "off";
    honey.style.display = "none";
    form.appendChild(honey);

    var status = document.createElement("p");
    status.setAttribute("role", "status");
    form.appendChild(status);

    function showStatus(key) {
      var text = document.createElement("span");
      setText(text, key);
      status.textContent = "";
      status.appendChild(text);
      if (key === "send_error") {
        var link = document.createElement("a");
        link.href = "mailto:" + email;
        link.textContent = email;
        link.style.cssText = "color:#fff;text-decoration:underline;font-weight:bold;overflow-wrap:anywhere";
        status.appendChild(document.createTextNode(" "));
        status.appendChild(link);
      }
      status.style.cssText = "margin:15px 0 0;padding:12px;border-radius:5px;" +
        "text-align:center;font-size:16px;color:#fff;background:" +
        (key === "sent" ? "#131819" : "#8f1d1d");
    }

    function clearStatus() {
      status.removeAttribute("style");
      status.textContent = "";
    }

    // Abre la conexión cuando se empieza a escribir, para que el envío sea más rápido.
    form.addEventListener("focusin", function () {
      var link = document.createElement("link");
      link.rel = "preconnect";
      link.href = HOST;
      link.crossOrigin = "anonymous";
      document.head.appendChild(link);
    }, { once: true });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (sending) return;

      var data = {};
      new FormData(form).forEach(function (value, name) { data[name] = value; });

      sending = true;
      button.disabled = true;
      setText(button, "sending");
      clearStatus();

      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);

      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(data),
        signal: controller.signal
      })
        .then(function (res) {
          return res.json().then(function (body) {
            // FormSubmit devuelve success como texto: "true" / "false".
            if (!res.ok || String(body.success) !== "true") {
              throw new Error(body.message || "HTTP " + res.status);
            }
          });
        })
        .then(function () {
          form.reset();
          showStatus("sent");
        })
        .catch(function (err) {
          console.error("Formulario de contacto:", err);
          showStatus("send_error"); // el texto escrito se conserva
        })
        .then(function () {
          clearTimeout(timer);
          sending = false;
          button.disabled = false;
          setText(button, "send_btn");
        });
    });
  }

  document.querySelectorAll('form[action^="' + HOST + '"]').forEach(setup);
})();
