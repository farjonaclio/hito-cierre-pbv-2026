(function () {
  "use strict";

  var C = window.HITO_CONFIG;
  var app = document.getElementById("app");
  var params, tiendaId, vista, tienda;
  function leerUrl() {
    params = new URLSearchParams(location.search);
    tiendaId = (params.get("tienda") || "").toLowerCase();
    vista = (params.get("vista") || "").toLowerCase();
    tienda = C.TIENDAS[tiendaId];
  }
  leerUrl();
  // Navegación del relator sin recargar la página (así no se sale de pantalla completa).
  var GEN = 0, LIMPIAR = [];
  function escuchar(tipo, fn, cap) { document.addEventListener(tipo, fn, cap); LIMPIAR.push(function () { document.removeEventListener(tipo, fn, cap); }); }
  function cada(fn, ms) { var id = setInterval(fn, ms); LIMPIAR.push(function () { clearInterval(id); }); }
  function navegar(q) { history.pushState(null, "", url(q)); arrancar(); }
  window.addEventListener("popstate", function () { arrancar(); });
  var DEMO = !C.API_URL;
  var DEMO_KEY = "hito-pbv-demo-v3";
  var TEMA = {}; C.TEMAS.forEach(function (t) { TEMA[t.id] = t; });
  var ROL = {}; C.ROLES.forEach(function (r) { ROL[r.id] = r; });
  var MOM = {}; C.MOMENTOS.forEach(function (m) { MOM[m.id] = m; });

  // ---------- utilidades ----------
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.indexOf("on") === 0) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    });
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function url(q) { var u = new URL(location.href); u.search = q; u.hash = ""; return u.toString(); }
  function ir(q) { location.search = q; }
  function demoBanner() {
    return DEMO ? el("div", { class: "demo", text: "Modo demostración: las respuestas se guardan solo en este navegador." }) : null;
  }
  function clioFoot(extra) {
    return el("div", { class: "clio" }, [el("img", { src: "clio.png", alt: "CliO Consulting" }), el("span", { text: extra || "CliO para IKEA · Plan Buen Vecino 2026" })]);
  }
  function rolEmoji(r) { return (ROL[r] && ROL[r].emoji) || "✨"; }
  function qrSvg(texto, node) {
    try { var q = window.qrcode(0, "M"); q.addData(texto); q.make(); node.innerHTML = q.createSvgTag({ scalable: true, margin: 0 }); }
    catch (e) { node.textContent = "QR"; }
    return node;
  }
  // Círculo al estilo del sello PBV: color, anillo blanco y emoji al centro.
  function circulo(color, emoji, num, extraClass) {
    return el("div", { class: "circ" + (extraClass ? " " + extraClass : ""), style: "background:" + color }, [
      el("span", { class: "circ-em", text: emoji }),
      num ? el("span", { class: "circ-n", text: String(num) }) : null
    ]);
  }

  // ---------- datos ----------
  function demoAll() { return JSON.parse(localStorage.getItem(DEMO_KEY) || "[]"); }
  function demoSave(a) { localStorage.setItem(DEMO_KEY, JSON.stringify(a)); }
  function post(payload) {
    // text/plain evita la verificación previa (CORS) de Apps Script.
    return fetch(C.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); });
  }
  function enviar(payload) {
    if (DEMO) {
      var all = demoAll();
      all.push({
        id: String(Date.now()) + Math.random().toString(36).slice(2, 6), ts: Date.now(), tienda: payload.tienda,
        rol: payload.rol, nombre: payload.autorizacion ? payload.nombre : "", experiencia: payload.experiencia || null,
        comentario: payload.comentario, logro: payload.logro, mejora: payload.mejora, sueno: payload.sueno, visible: "SI"
      });
      demoSave(all);
      return Promise.resolve({ ok: true });
    }
    return post(payload);
  }
  function traer(t) {
    if (DEMO) {
      return Promise.resolve(demoAll().filter(function (r) { return r.visible !== "NO" && (t === "todas" || r.tienda === t); }));
    }
    return fetch(C.API_URL + "?action=data&tienda=" + encodeURIComponent(t) + "&t=" + Date.now())
      .then(function (r) { return r.json(); })
      .then(function (d) { if (!d.ok) throw new Error(d.error || "error"); return d.respuestas; });
  }
  function aTarjetas(respuestas) {
    var out = [];
    respuestas.forEach(function (r) {
      C.TEMAS.forEach(function (t) {
        if (r[t.id]) out.push({ id: r.id + "-" + t.id, ts: r.ts, tema: t.id, texto: r[t.id], rol: r.rol, nombre: r.nombre, tienda: r.tienda });
      });
    });
    return out.sort(function (a, b) { return b.ts - a.ts; });
  }

  // =====================================================================
  //  CELULAR
  // =====================================================================
  function vistaParticipar() {
    var s = { paso: 0, volver: false, tienda: tienda ? tiendaId : "", rol: "", nombre: "", anonimo: false, autorizacion: false, experiencia: 0, comentario: "", logro: "", mejora: "", sueno: "", dir: 1 };
    var PASOS = ["inicio", "rol", "nombre", "experiencia"].concat(C.TEMAS.map(function (t) { return t.id; })).concat(["comentario", "revisar"]);
    var REVISAR = PASOS.length - 1, TOTAL = PASOS.length - 1;
    document.body.classList.add("ap-body");

    function ir(n) { s.dir = n >= s.paso ? 1 : -1; s.paso = n; render(); }
    function atras() { if (s.volver) { s.volver = false; ir(REVISAR); } else if (s.paso > 0) ir(s.paso - 1); }
    function siguiente() { if (s.volver) { s.volver = false; ir(REVISAR); } else ir(s.paso + 1); }

    // Pantalla tipo app: barra superior fija, contenido, botón fijo abajo.
    function pantalla(o) {
      clear(app);
      var t = C.TIENDAS[s.tienda];
      var top = el("header", { class: "ap-top" }, [
        s.paso > 0 ? el("button", { type: "button", class: "ap-back", "aria-label": s.volver ? "Volver a revisar" : "Atrás", onclick: atras, text: "←" }) : el("img", { class: "ap-sello", src: "pbv-sello.png", alt: "Plan Buen Vecino IKEA" }),
        el("div", { class: "ap-where", text: s.paso > 0 && t ? t.emoji + " " + t.nombre : "Plan Buen Vecino" }),
        s.paso > 0 ? el("div", { class: "ap-step", text: Math.min(s.paso, TOTAL) + "/" + TOTAL }) : el("div", { class: "ap-step" })
      ]);
      var prog = el("div", { class: "ap-prog" }, [el("span", { style: "width:" + Math.round(100 * s.paso / TOTAL) + "%" })]);
      var body = el("main", { class: "ap-body-in " + (s.dir > 0 ? "in-r" : "in-l") }, [
        o.chip ? el("div", { class: "ap-chip", style: "background:" + o.chip.color + ";color:" + o.chip.texto, text: o.chip.txt }) : null,
        o.emoji ? el("div", { class: "ap-emoji", text: o.emoji }) : null,
        el("h1", { class: "ap-h1", text: o.titulo }),
        o.sub ? el("p", { class: "ap-sub", text: o.sub }) : null
      ].concat(o.body || []));
      var foot = o.boton ? el("footer", { class: "ap-foot" }, [].concat(o.boton)) : null;
      app.appendChild(el("div", { class: "ap" }, [demoBanner(), top, prog, body, foot]));
      window.scrollTo(0, 0);
    }
    function btn(txt, fn, cls) { return el("button", { type: "button", class: "ap-btn " + (cls || "pri"), text: txt, onclick: fn }); }
    // Lista de opciones grandes: tocar = elegir y avanzar.
    function opciones(items, actual, elegir, cls) {
      return el("div", { class: "ap-opts " + (cls || ""), role: "radiogroup" }, items.map(function (it) {
        var on = actual === it.v;
        return el("button", { type: "button", class: "ap-opt" + (on ? " on" : ""), role: "radio", "aria-checked": String(on), onclick: function (e) {
          Array.prototype.forEach.call(e.currentTarget.parentNode.children, function (b) { b.classList.remove("on"); });
          e.currentTarget.classList.add("on");
          setTimeout(function () { elegir(it.v); }, 180);
        } }, [el("span", { class: "em", text: it.emoji }), el("span", { class: "tx", text: it.txt })]);
      }));
    }

    function render() {
      var p = PASOS[s.paso];
      if (p === "inicio") return inicio();
      if (p === "rol") return rol();
      if (p === "nombre") return nombre();
      if (p === "experiencia") return experiencia();
      if (p === "comentario") return comentario();
      if (p === "revisar") return revisar();
      return tema(TEMA[p]);
    }

    function inicio() {
      pantalla({
        titulo: "Hagamos que siga pasando",
        sub: "3 preguntas sobre el Plan Buen Vecino 2026. Toma unos 3 minutos.",
        body: [
          el("div", { class: "ap-hero" }, C.TEMAS.map(function (t) { return circulo(t.color, t.emoji, null, "ap-c"); })),
          el("p", { class: "ap-q", text: "¿En qué tienda estás?" }),
          opciones(Object.keys(C.TIENDAS).map(function (id) { return { v: id, emoji: C.TIENDAS[id].emoji, txt: C.TIENDAS[id].nombre }; }), s.tienda,
            function (v) { s.tienda = v; ir(1); }, "fila"),
          el("div", { class: "ap-clio" }, [el("img", { src: "clio.png", alt: "CliO Consulting" })])
        ]
      });
    }

    function rol() {
      pantalla({
        emoji: "🙋", titulo: "¿Cómo participaste este año?", sub: "Toca una opción.",
        body: [opciones(C.ROLES.map(function (r) { return { v: r.id, emoji: r.emoji, txt: r.id }; }), s.rol, function (v) { s.rol = v; siguiente(); })]
      });
    }

    function nombre() {
      var inp = el("input", { type: "text", class: "ap-input", maxlength: "60", autocomplete: "given-name", placeholder: "Tu nombre", "aria-label": "Tu nombre" });
      inp.value = s.anonimo ? "" : s.nombre;
      var si = btn("✅ Sí, mostrar mi nombre", function () {
        if (!inp.value.trim()) { inp.focus(); return; }
        s.nombre = inp.value.trim(); s.anonimo = false; s.autorizacion = true; siguiente();
      });
      function upd() { si.disabled = !inp.value.trim(); }
      inp.addEventListener("input", upd); upd();
      pantalla({
        emoji: "✍️", titulo: "¿Quieres que aparezca tu nombre?", sub: "Es opcional. Puedes participar sin nombre.",
        body: [inp, el("p", { class: "ap-legal", text: C.AUTORIZACION })],
        boton: [si, btn("🙈 Prefiero participar sin nombre", function () { s.nombre = ""; s.anonimo = true; s.autorizacion = false; siguiente(); }, "sec")]
      });
    }

    function experiencia() {
      pantalla({
        emoji: "🔥", titulo: "¿Cómo te fue en el PBV 2026?", sub: "Toca una carita.",
        body: [opciones(C.EXPERIENCIA.slice().reverse().map(function (e) { return { v: e.v, emoji: e.emoji, txt: e.txt }; }), s.experiencia, function (v) { s.experiencia = v; siguiente(); }, "caras")]
      });
    }

    function tema(t) {
      var ta = el("textarea", { class: "ap-ta", maxlength: String(C.MAX_CHARS), placeholder: t.ayuda, "aria-label": t.pregunta });
      ta.value = s[t.id];
      var b = btn("", siguiente);
      function upd() { s[t.id] = ta.value; b.textContent = ta.value.trim() ? (s.volver ? "Guardar ✓" : "Siguiente →") : (s.volver ? "Guardar ✓" : "Saltar esta pregunta"); b.className = "ap-btn " + (ta.value.trim() || s.volver ? "pri" : "sec"); }
      ta.addEventListener("input", upd); upd();
      var ideas = el("div", { class: "ap-ideas hidden" }, t.ejemplos.map(function (x) {
        return el("button", { type: "button", text: x, onclick: function () { ta.value = x; upd(); ideas.classList.add("hidden"); verIdeas.classList.remove("hidden"); ta.focus(); } });
      }));
      var verIdeas = el("button", { type: "button", class: "ap-link", text: "💡 ¿Sin ideas? Ver ejemplos", onclick: function () { ideas.classList.remove("hidden"); verIdeas.classList.add("hidden"); } });
      pantalla({
        chip: { txt: t.emoji + " " + t.titulo, color: t.color, texto: t.texto }, titulo: t.pregunta,
        body: [ta, verIdeas, ideas],
        boton: [b]
      });
    }

    function comentario() {
      var ta = el("textarea", { class: "ap-ta corto", maxlength: String(C.MAX_CHARS), placeholder: "Escribe aquí (opcional)", "aria-label": "Comentario" });
      ta.value = s.comentario;
      var b = btn("", siguiente);
      function upd() { s.comentario = ta.value; b.textContent = ta.value.trim() || s.volver ? (s.volver ? "Guardar ✓" : "Siguiente →") : "Saltar"; b.className = "ap-btn " + (ta.value.trim() || s.volver ? "pri" : "sec"); }
      ta.addEventListener("input", upd); upd();
      pantalla({ emoji: "💬", titulo: "¿Algo más que quieras contarnos?", sub: "Es opcional.", body: [ta], boton: [b] });
    }

    function revisar() {
      var err = el("p", { class: "ap-err hidden" });
      function fila(txt, n, extra) {
        return el("button", { type: "button", class: "ap-rev" + (extra ? " " + extra.cls : ""), style: extra ? extra.style : null, onclick: function () { s.volver = true; ir(n); } },
          [el("span", { class: "tx", text: txt }), el("span", { class: "ed", text: "✏️" })]);
      }
      var exp = C.EXPERIENCIA.filter(function (e) { return e.v === s.experiencia; })[0];
      var filas = [
        fila(rolEmoji(s.rol) + " " + s.rol, 1),
        fila(s.nombre && s.autorizacion ? "✍️ " + s.nombre : "🙈 Sin nombre", 2),
        fila(exp ? exp.emoji + " " + exp.txt : "Sin calificación", 3)
      ];
      C.TEMAS.forEach(function (t, i) {
        var txt = s[t.id].trim();
        filas.push(fila(t.emoji + " " + (txt || "Sin respuesta"), 4 + i, txt ? { cls: "tarjeta", style: "background:" + t.color + ";color:" + t.texto } : { cls: "vacia" }));
      });
      filas.push(fila(s.comentario.trim() ? "💬 " + s.comentario.trim() : "💬 Agregar un comentario (opcional)", 7, s.comentario.trim() ? null : { cls: "vacia" }));
      var send = btn("Colgar en el tendedero 🚀", function () {
        if (!C.TEMAS.some(function (t) { return s[t.id].trim(); })) { err.textContent = "✍️ Escribe al menos una respuesta."; err.classList.remove("hidden"); return; }
        send.disabled = true; send.textContent = "Enviando…";
        var conNombre = !s.anonimo && !!s.nombre && s.autorizacion;
        var payload = { tienda: s.tienda, rol: s.rol, nombre: conNombre ? s.nombre : "", anonimo: !conNombre, autorizacion: conNombre, experiencia: s.experiencia || null, comentario: s.comentario.trim() };
        C.TEMAS.forEach(function (t) { payload[t.id] = s[t.id].trim(); });
        enviar(payload).then(function (r) {
          if (!r || !r.ok) throw new Error((r && r.error) || "error");
          gracias();
        }).catch(function () {
          err.textContent = "😕 No se pudo enviar. Revisa tu conexión e intenta de nuevo."; err.classList.remove("hidden");
          send.disabled = false; send.textContent = "Colgar en el tendedero 🚀";
        });
      });
      pantalla({ emoji: "👀", titulo: "Revisa tus respuestas", sub: "Toca una para cambiarla.", body: [el("div", { class: "ap-revs" }, filas), err], boton: [send] });
    }

    function gracias() {
      clear(app);
      app.appendChild(el("div", { class: "ap" }, [
        el("main", { class: "ap-body-in ap-gracias" }, [
          el("div", { class: "ap-big", text: "🎉" }),
          el("h1", { class: "ap-h1", text: "¡Gracias!" }),
          el("p", { class: "ap-sub", text: "Tus tarjetas ya están en el tendedero. Mira la pantalla 👀" }),
          el("p", { class: "ap-tag", text: "Hagamos que siga pasando 💙" }),
          el("div", { class: "ap-clio" }, [el("img", { src: "clio.png", alt: "CliO Consulting" })])
        ]),
        el("footer", { class: "ap-foot" }, [btn("Responder otra vez", function () { location.reload(); }, "sec")])
      ]));
    }

    render();
  }

  // =====================================================================
  //  RELATOR (proyector)
  // =====================================================================

  // Portada del relator: se elige la ciudad una sola vez.
  function marcoTop(sub, nav) {
    return el("header", { class: "r2-top" }, [
      el("img", { class: "r2-sello", src: "pbv-sello.png", alt: "Plan Buen Vecino IKEA" }),
      el("div", { class: "r2-tit" }, [el("h1", { text: "Hagamos que siga pasando" }), el("div", { class: "r2-sub", text: sub })]),
      nav || el("div")
    ]);
  }
  function marcoFoot(tools) {
    return el("footer", { class: "r2-foot" }, [el("img", { class: "r2-clio", src: "clio.png", alt: "CliO Consulting" }), el("div", { class: "r2-tools" }, tools || [])]);
  }
  function qrMini() {
    return el("div", { class: "r2-qr" }, [qrSvg(url("?tienda=" + tiendaId), el("div", { class: "code", "aria-label": "Código QR para participar" })), el("div", { class: "txt" }, [el("b", { text: "📱 Escanea" }), el("span", { text: "y participa" })])]);
  }

  function vistaRelatorInicio() {
    app.appendChild(el("div", { class: "big-screen r2" }, [
      demoBanner(),
      marcoTop("Plan Buen Vecino 2026 · Hito de cierre · 🎤 Relator"),
      el("div", { class: "r-home" }, [
        el("h2", { text: "¿En qué tienda estamos hoy?" }),
        el("div", { class: "r-ciudades" }, Object.keys(C.TIENDAS).map(function (id) {
          return el("a", { class: "r-ciudad", href: "?tienda=" + id + "&vista=instrucciones", onclick: function (e) { e.preventDefault(); navegar("?tienda=" + id + "&vista=instrucciones"); } }, [
            circulo("#0058A3", C.TIENDAS[id].emoji, null, "xl"), el("b", { text: C.TIENDAS[id].nombre })
          ]);
        })),
        el("p", { class: "r-otros" }, [
          el("a", { href: "?tienda=todas&vista=resumen", text: "✨ Resumen de las tres tiendas", onclick: function (e) { e.preventDefault(); navegar("?tienda=todas&vista=resumen"); } }), " · ",
          el("a", { href: "?vista=moderar", text: "🛡️ Moderar respuestas (en otro computador)" })
        ])
      ]),
      marcoFoot([])
    ]));
  }

  // Marco de las pantallas del relator: franja superior, franja de información opcional, contenido y pie.
  function pantalla(activa, contenido, opts) {
    opts = opts || {};
    var nav = null;
    if (tienda) {
      nav = el("nav", { class: "r2-nav", "aria-label": "Pantallas del relator" }, [
        ["instrucciones", "1", "Instrucciones"], ["tendedero", "2", "Tendedero"], ["resumen", "3", "Resumen"], ["cierre", "4", "Cierre"]
      ].map(function (o) {
        return el("button", { type: "button", class: o[0] === activa ? "on" : "", "aria-current": o[0] === activa ? "page" : null, onclick: function () { navegar("?tienda=" + tiendaId + "&vista=" + o[0]); } },
          [el("span", { class: "n", text: o[1] }), o[2]]);
      }));
    }
    var estado = el("span", { class: "estado", text: "" });
    var full = el("button", { type: "button", text: "⛶ Pantalla completa", onclick: function () {
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen();
    } });
    var sub = "Plan Buen Vecino 2026 · " + (tienda ? tienda.emoji + " " + tienda.nombre : "Bogotá · Cali · Envigado");
    app.appendChild(el("div", { class: "big-screen r2" }, [
      demoBanner(),
      marcoTop(sub, nav),
      opts.strip || null,
      contenido,
      marcoFoot([estado].concat(opts.tools || []).concat([
        el("button", { type: "button", text: "⌨️ Atajos", title: "1-4: pantallas · Espacio: reloj · R: recorrer · F: pantalla completa · Esc: cerrar", onclick: function () { aviso("⌨️ 1-4 pantallas · Espacio reloj · R recorrer · F pantalla completa · Esc cerrar"); } }),
        el("button", { type: "button", text: "🏬 Cambiar de tienda", onclick: function () { navegar("?vista=relator"); } }),
        full
      ]))
    ]));
    escuchar("keydown", function (e) {
      var tg = e.target;
      if (ZOOM_ABIERTO || e.metaKey || e.ctrlKey || e.altKey || (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA"))) return;
      var vistas = { "1": "instrucciones", "2": "tendedero", "3": "resumen", "4": "cierre" };
      if (tienda && vistas[e.key] && vistas[e.key] !== activa) navegar("?tienda=" + tiendaId + "&vista=" + vistas[e.key]);
      else if (e.key === " " && RELOJ_ACTIVO) { e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); RELOJ_ACTIVO.toggle(); }
      else if (e.key === "f" || e.key === "F") full.click();
      else if ((e.key === "r" || e.key === "R") && ATAJOS.r) ATAJOS.r();
    });
    return estado;
  }
  // Franja de información: título de la vista a la izquierda; reloj y QR a la derecha, a la misma altura.
  function franja(icono, titulo, extra, derecha) {
    return el("div", { class: "r2-strip" }, [
      el("div", { class: "r2-strip-l" }, [el("span", { class: "r2-strip-ic", text: icono }), el("h2", { text: titulo })].concat(extra || [])),
      el("div", { class: "r2-strip-r" }, derecha || [])
    ]);
  }
  var RELOJ_ACTIVO = null, ATAJOS = {}, ZOOM_ABIERTO = false;

  // ---------- campanita al terminar el reloj ----------
  var AC = null;
  function audioListo() { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch (e) {} }
  document.addEventListener("pointerdown", audioListo);
  function campana() {
    try {
      audioListo(); if (!AC) return;
      [0, 0.4, 0.8].forEach(function (d, i) {
        [880, 1320].forEach(function (f, j) {
          var o = AC.createOscillator(), g = AC.createGain(), t0 = AC.currentTime + d;
          o.type = "sine"; o.frequency.value = f * (i === 2 ? 1.25 : 1);
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(j ? 0.08 : 0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2);
          o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + 1.3);
        });
      });
    } catch (e) {}
  }

  // ---------- tarjeta en grande ----------
  function zoom(lista, i, t) {
    var caja = el("div", { class: "zoom", role: "dialog", "aria-modal": "true" });
    function pinta() {
      var c = lista[i];
      clear(caja);
      caja.appendChild(el("div", { class: "zoom-card", style: "background:" + t.color + ";color:" + t.texto }, [
        el("div", { class: "zoom-t", text: t.emoji + " " + t.titulo }),
        el("p", { class: "zoom-txt", text: c.texto }),
        el("div", { class: "zoom-by", text: (c.nombre ? c.nombre + " · " : "") + rolEmoji(c.rol) + " " + (c.rol || "Participante") })
      ]));
      caja.appendChild(el("div", { class: "zoom-nav" }, [
        el("button", { type: "button", text: "←", "aria-label": "Anterior", disabled: i === 0 ? "disabled" : null, onclick: function (e) { e.stopPropagation(); if (i > 0) { i--; pinta(); } } }),
        el("span", { text: (i + 1) + " / " + lista.length }),
        el("button", { type: "button", text: "→", "aria-label": "Siguiente", disabled: i >= lista.length - 1 ? "disabled" : null, onclick: function (e) { e.stopPropagation(); if (i < lista.length - 1) { i++; pinta(); } } }),
        el("button", { type: "button", text: "✕ Cerrar", onclick: function (e) { e.stopPropagation(); cerrar(); } })
      ]));
    }
    function tecla(e) {
      if (e.key === "Escape") { e.stopPropagation(); cerrar(); }
      else if (e.key === "ArrowRight" && i < lista.length - 1) { i++; pinta(); }
      else if (e.key === "ArrowLeft" && i > 0) { i--; pinta(); }
    }
    function cerrar() { document.removeEventListener("keydown", tecla, true); if (caja.parentNode) caja.parentNode.removeChild(caja); ZOOM_ABIERTO = false; }
    LIMPIAR.push(cerrar);
    caja.addEventListener("click", function (e) { if (e.target === caja) cerrar(); });
    document.addEventListener("keydown", tecla, true);
    ZOOM_ABIERTO = true;
    pinta(); document.body.appendChild(caja);
  }
  function bucle(fn, estado) {
    var g = GEN;
    function ciclo() {
      if (g !== GEN) return;
      fn().then(function () {
        estado.textContent = "🟢 En vivo";
      }).catch(function () { estado.textContent = "🟠 Reconectando…"; })
        .then(function () { if (g === GEN) setTimeout(ciclo, C.REFRESH_MS); });
    }
    ciclo();
  }

  // ---------- reloj por momento ----------
  var RELOJ_KEY = "hito-pbv-reloj-v2";
  function relojNuevo(id) { return { momento: id, restante: MOM[id].min * 60000, fin: null }; }
  function relojEstado() {
    try { var r = JSON.parse(localStorage.getItem(RELOJ_KEY)); if (r && MOM[r.momento] && typeof r.restante === "number") return r; } catch (e) {}
    return relojNuevo(C.MOMENTOS[0].id);
  }
  function relojGuardar(r) { try { localStorage.setItem(RELOJ_KEY, JSON.stringify(r)); } catch (e) {} }
  function reloj(modo, alCambiar) {
    var grande = modo === true || modo === "grande";
    var r = relojEstado(), ultimo = null, editando = false;
    var cifra = el("button", { type: "button", class: "rl-cifra", title: "Toca para cambiar el tiempo" });
    var editor = el("input", { type: "text", class: "rl-edit hidden", inputmode: "numeric", "aria-label": "Tiempo (minutos o mm:ss)" });
    var etiqueta = el("div", { class: "rl-mom" });
    var play = el("button", { type: "button", class: "rl-play" });
    var expandir = el("button", { type: "button", class: "rl-exp", title: "Reloj en pantalla completa", text: "⛶" });
    var momentos = el("div", { class: "rl-moms", role: "radiogroup", "aria-label": "Momento" }, C.MOMENTOS.map(function (m) {
      return el("button", { type: "button", "data-m": m.id, title: m.titulo + " · " + m.min + " min", onclick: function () { r = relojNuevo(m.id); relojGuardar(r); pintar(); } }, [m.emoji]);
    }));
    function sumar(ms) {
      if (r.fin) r.fin = Math.max(Date.now(), r.fin + ms); else r.restante = Math.max(0, r.restante + ms);
      relojGuardar(r); pintar();
    }
    var box = el("div", { class: "reloj" + (grande ? " grande" : "") + (modo === "linea" ? " linea" : "") }, [
      expandir, momentos,
      el("div", { class: "rl-mid" }, [etiqueta, el("div", { class: "rl-top" }, [cifra, editor])]),
      el("div", { class: "rl-btns" }, [
        play,
        el("button", { type: "button", class: "rl-mas", text: "−1", title: "Quitar 1 minuto", onclick: function () { sumar(-60000); } }),
        el("button", { type: "button", class: "rl-mas", text: "+1", title: "Sumar 1 minuto", onclick: function () { sumar(60000); } }),
        el("button", { type: "button", text: "↺", "aria-label": "Reiniciar", onclick: function () { r = relojNuevo(r.momento); relojGuardar(r); pintar(); } })
      ]),
      el("button", { type: "button", class: "rl-cerrar", text: "✕ Volver", onclick: function () { cerrar(); } }),
      tienda ? el("div", { class: "rl-qr" }, [qrSvg(url("?tienda=" + tiendaId), el("div", { class: "code", "aria-label": "Código QR para participar" })), el("b", { text: "📱 Escanea y participa" })]) : null
    ]);
    function abrir() {
      box.classList.add("expandido");
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
    }
    function cerrar() { box.classList.remove("expandido"); }
    expandir.addEventListener("click", function () { if (box.classList.contains("expandido")) cerrar(); else abrir(); });
    escuchar("keydown", function (e) { if (e.key === "Escape" && !editando) cerrar(); });
    // Editar el tiempo: escribir "3" (minutos) o "2:30".
    cifra.addEventListener("click", function () {
      editando = true;
      var ms = r.fin ? Math.max(0, r.fin - Date.now()) : r.restante, seg = Math.ceil(ms / 1000);
      editor.value = Math.floor(seg / 60) + ":" + String(seg % 60).padStart(2, "0");
      cifra.classList.add("hidden"); editor.classList.remove("hidden"); editor.focus(); editor.select();
    });
    function aplicar() {
      if (!editando) return;
      editando = false;
      var v = editor.value.trim().replace(",", ":").replace(".", ":"), p = v.split(":"), ms = NaN;
      if (p.length === 1) ms = parseFloat(p[0]) * 60000;
      else if (p.length === 2) ms = (parseInt(p[0] || "0", 10) * 60 + parseInt(p[1] || "0", 10)) * 1000;
      if (isFinite(ms) && ms >= 0 && ms <= 120 * 60000) {
        if (r.fin) r.fin = Date.now() + ms; else r.restante = ms;
        relojGuardar(r);
      }
      editor.classList.add("hidden"); cifra.classList.remove("hidden"); editor.blur(); pintar();
    }
    editor.addEventListener("keydown", function (e) { if (e.key === "Enter") aplicar(); if (e.key === "Escape") { editando = false; editor.classList.add("hidden"); cifra.classList.remove("hidden"); } });
    editor.addEventListener("blur", aplicar);
    RELOJ_ACTIVO = { toggle: function () { play.click(); } };
    play.addEventListener("click", function () {
      audioListo();
      if (r.fin) { r.restante = Math.max(0, r.fin - Date.now()); r.fin = null; }
      else { if (r.restante <= 0) r.restante = MOM[r.momento].min * 60000; r.fin = Date.now() + r.restante; }
      relojGuardar(r); pintar();
    });
    function pintar() {
      var ms = r.fin ? Math.max(0, r.fin - Date.now()) : r.restante;
      var seg = Math.ceil(ms / 1000);
      var m = MOM[r.momento];
      etiqueta.textContent = m.emoji + " " + m.titulo;
      cifra.textContent = ms <= 0 ? "¡Tiempo! ⏰" : String(Math.floor(seg / 60)).padStart(2, "0") + ":" + String(seg % 60).padStart(2, "0");
      Array.prototype.forEach.call(momentos.children, function (b) {
        var on = b.getAttribute("data-m") === r.momento;
        b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on));
      });
      box.classList.toggle("corre", !!r.fin && ms > 0);
      box.classList.toggle("urgente", !!r.fin && ms > 0 && ms <= 30000);
      box.classList.toggle("fin", ms <= 0);
      play.textContent = r.fin && ms > 0 ? "⏸ Pausar" : "▶ Iniciar";
      if (r.fin && ms <= 0) { if (Date.now() - r.fin < 3000) campana(); r = { momento: r.momento, restante: 0, fin: null }; relojGuardar(r); }
      if (alCambiar && ultimo !== r.momento) { ultimo = r.momento; alCambiar(m); }
    }
    pintar();
    cada(pintar, 250);
    return box;
  }

  function aviso(texto) {
    var t = el("div", { class: "toast", text: texto });
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add("out"); }, 3200);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3800);
  }

  // ---------- 1 · instrucciones ----------
  // Pasos y temas con el mismo componente: círculo + texto.
  function ficha(color, emoji, num, txt) {
    return el("div", { class: "r2-ficha" }, [circulo(color, emoji, num, "r2c"), el("b", { text: txt })]);
  }
  function vistaInstrucciones() {
    var pasos = [["📱", "Escanea el QR"], ["✍️", "Responde 3 preguntas"], ["🧺", "¡Cuelga tus tarjetas!"]];
    var contenido = el("div", { class: "r2-ins" }, [
      el("div", { class: "r2-ins-l" }, [
        el("div", { class: "r2-sec" }, [el("h3", { text: "¿Cómo participar?" }), el("div", { class: "r2-fichas" }, pasos.map(function (p, i) { return ficha("#0058A3", p[0], i + 1, p[1]); }))]),
        el("div", { class: "r2-sec" }, [el("h3", { text: "Las 3 preguntas" }), el("div", { class: "r2-fichas" }, C.TEMAS.map(function (t) { return ficha(t.color, t.emoji, t.num, t.titulo); }))])
      ]),
      el("div", { class: "r2-ins-r" }, [
        el("div", { class: "r2-panel r2-qrbig" }, [qrSvg(url("?tienda=" + tiendaId), el("div", { class: "bigqr", "aria-label": "Código QR para participar" })), el("b", { text: "📱 Escanea y participa" })]),
        el("div", { class: "r2-panel" }, [reloj("grande")])
      ])
    ]);
    pantalla("instrucciones", contenido);
  }

  // ---------- 2 · tendedero ----------
  function vistaTendedero() {
    var vistos = {}, primera = true, cols = {};
    var lines = el("div", { class: "lines" });
    C.TEMAS.forEach(function (t) {
      var k = el("span", { class: "circ-n", text: "0" });
      var cards = el("div", { class: "cards" });
      var amp = el("span", { class: "col-amp", text: "⤢ Ampliar" });
      var sec = el("section", { class: "col", "aria-label": t.titulo }, [
        el("button", { type: "button", class: "col-head col-btn", title: "Ver solo esta sección", onclick: function () { enfocar(t.id); } }, [el("div", { class: "circ sm", style: "background:" + t.color }, [el("span", { class: "circ-em", text: t.emoji }), k]), el("h2", { text: t.titulo }), amp]),
        el("div", { class: "rope", style: "background:" + t.color }),
        cards
      ]);
      cols[t.id] = { k: k, cards: cards, sec: sec, amp: amp };
      lines.appendChild(sec);
    });
    // Ver una sola sección en todo el espacio (clic en el título; Esc o «Ver las tres» para volver).
    var foco = null;
    function enfocar(id) {
      foco = foco === id ? null : id;
      lines.classList.toggle("enfoque", !!foco);
      C.TEMAS.forEach(function (t) {
        cols[t.id].sec.classList.toggle("full", foco === t.id);
        cols[t.id].amp.textContent = foco === t.id ? "✕ Ver las tres" : "⤢ Ampliar";
      });
    }
    escuchar("keydown", function (e) { if (e.key === "Escape" && foco && !ZOOM_ABIERTO) enfocar(foco); });
    function destacar(m) {
      C.TEMAS.forEach(function (t) {
        cols[t.id].sec.classList.toggle("activa", m.tema === t.id);
        cols[t.id].sec.classList.toggle("tenue", !!m.tema && m.tema !== t.id);
      });
    }
    var recorriendo = false, acum = {}, pausa = {};
    var bRec = el("button", { type: "button", text: "▶ Recorrer", title: "Las cuerdas bajan solas (tecla R)", onclick: function () { toggleRec(); } });
    function toggleRec() { recorriendo = !recorriendo; bRec.textContent = recorriendo ? "⏸ Detener recorrido" : "▶ Recorrer"; bRec.classList.toggle("on", recorriendo); }
    ATAJOS.r = toggleRec;
    cada(function () {
      if (!recorriendo || ZOOM_ABIERTO) return;
      C.TEMAS.forEach(function (t) {
        var c = cols[t.id].cards, id = t.id, now = Date.now(), max = c.scrollHeight - c.clientHeight;
        if (max <= 2 || (pausa[id] && now < pausa[id])) return;
        if (acum[id] === undefined || Math.abs(acum[id] - c.scrollTop) > 3) acum[id] = c.scrollTop;
        acum[id] += 0.6;
        if (acum[id] >= max) { pausa[id] = now + 3800; acum[id] = 0; setTimeout(function () { c.scrollTo({ top: 0, behavior: "smooth" }); }, 2500); return; }
        c.scrollTop = acum[id];
      });
    }, 30);
    var total = el("span", { class: "r2-chip", text: "0 tarjetas" });
    var estado = pantalla("tendedero", lines, { strip: franja("🧺", "Tendedero en vivo", [total], [reloj("linea", destacar), qrMini()]), tools: [bRec] });

    bucle(function () {
      return traer(tiendaId).then(function (resp) {
        var tarjetas = aTarjetas(resp);
        total.textContent = tarjetas.length + (tarjetas.length === 1 ? " tarjeta" : " tarjetas");
        C.TEMAS.forEach(function (t) {
          var lista = tarjetas.filter(function (c) { return c.tema === t.id; });
          var box = cols[t.id];
          box.k.textContent = String(lista.length);
          var sc = box.cards.scrollTop;
          clear(box.cards);
          if (!lista.length) { box.cards.appendChild(el("p", { class: "empty", text: "📱 ¡Cuelga la primera!" })); return; }
          lista.slice(0, C.MAX_TARJETAS_POR_TEMA).forEach(function (c, i) {
            var by = (c.nombre ? c.nombre + " · " : "") + rolEmoji(c.rol) + " " + (c.rol || "Participante");
            box.cards.appendChild(el("div", { class: "card" + (primera ? " entra" : "") + (!primera && !vistos[c.id] ? " nueva" : ""), style: "background:" + t.color + ";color:" + t.texto, role: "button", tabindex: "0", title: "Ver en grande", onclick: function () { zoom(lista, i, t); } }, [
              el("span", { class: "clip", "aria-hidden": "true" }), el("p", { text: c.texto }), el("div", { class: "by", text: by })
            ]));
          });
          box.cards.scrollTop = sc;
        });
        if (!primera) {
          var nuevas = resp.filter(function (r) { return !vistos[r.id + "-v"]; });
          nuevas.slice(0, 3).forEach(function (r, i) { setTimeout(function () { aviso("🎉 ¡Nuevas tarjetas! " + rolEmoji(r.rol) + " " + (r.nombre || r.rol)); }, i * 900); });
        }
        resp.forEach(function (r) { vistos[r.id + "-v"] = true; });
        tarjetas.forEach(function (c) { vistos[c.id] = true; });
        primera = false;
      });
    }, estado);
  }

  // ---------- 4 · cierre ----------
  // Carrusel: la tarjeta central en grande y las vecinas asomándose; alterna las tres preguntas.
  function vistaCierre() {
    var nP = el("b", { text: "0" }), nT = el("b", { text: "0" });
    var pista = el("div", { class: "car-pista" }), puntos = el("div", { class: "car-puntos" });
    var titulo = el("div", { class: "car-t" }), caras = el("span", { class: "r2-chip caras xl" });
    var box = el("div", { class: "cierre" }, [
      el("div", { class: "cierre-big", text: "¡Gracias, " + tienda.nombre + "! 💙" }),
      el("div", { class: "cierre-stats" }, [
        el("span", { class: "r2-chip grande" }, ["👥 ", nP, " personas"]),
        el("span", { class: "r2-chip grande" }, ["🗂️ ", nT, " tarjetas"]),
        caras
      ]),
      el("div", { class: "car" }, [titulo, pista, puntos]),
      el("div", { class: "cierre-lema", text: "Hagamos que siga pasando" })
    ]);
    var estado = pantalla("cierre", box);
    var lista = [], k = 0, firma = "";
    function tarjeta(c, cls) {
      var t = TEMA[c.tema];
      return el("div", { class: "car-card " + cls, style: "background:" + t.color + ";color:" + t.texto }, [
        el("p", { text: "“" + c.texto + "”" }),
        el("small", { text: t.emoji + " · " + (c.nombre ? c.nombre + " · " : "") + rolEmoji(c.rol) + " " + c.rol })
      ]);
    }
    function pintar(dir) {
      clear(pista); clear(puntos);
      var n = lista.length;
      if (!n) { titulo.textContent = "✨ Lo que construimos juntos"; pista.appendChild(el("p", { class: "car-vacio", text: "📱 Aún no hay respuestas" })); return; }
      var i = ((k % n) + n) % n, t = TEMA[lista[i].tema];
      titulo.textContent = t.emoji + " " + t.titulo; titulo.style.color = t.id === "mejora" ? "#7a5c00" : t.color;
      if (n > 2) pista.appendChild(tarjeta(lista[(i - 1 + n) % n], "lado izq"));
      pista.appendChild(tarjeta(lista[i], "centro"));
      if (n > 1) pista.appendChild(tarjeta(lista[(i + 1) % n], "lado der"));
      pista.classList.remove("mueve"); void pista.offsetWidth; if (dir) pista.classList.add("mueve");
      if (n <= 15) for (var j = 0; j < n; j++) puntos.appendChild(el("span", { class: j === i ? "on" : "" }));
      else puntos.appendChild(el("span", { class: "txt", text: (i + 1) + " / " + n }));
    }
    cada(function () { if (lista.length > 1) { k++; pintar(1); } }, 4000);
    bucle(function () {
      return traer(tiendaId).then(function (resp) {
        var tj = aTarjetas(resp);
        nP.textContent = String(resp.length); nT.textContent = String(tj.length); pintarCaras(caras, resp);
        // Intercala: logro, mejora, 2027, logro, mejora, 2027…
        var por = C.TEMAS.map(function (t) { return tj.filter(function (c) { return c.tema === t.id; }); });
        var mezcla = [], max = Math.max.apply(null, por.map(function (x) { return x.length; }).concat([0]));
        for (var r = 0; r < max; r++) por.forEach(function (x) { if (x[r]) mezcla.push(x[r]); });
        var f = mezcla.map(function (c) { return c.id; }).join("|");
        if (f !== firma) { firma = f; lista = mezcla; pintar(0); }
      });
    }, estado);
  }

  // ---------- 3 · resumen ----------
  var STOP = ("a al algo algun alguna algunas alguno algunos ante antes aqui asi aun cada como con contra cual cuales cuando de del desde donde dos el ella ellas ellos en entre era eramos es esa esas ese eso esos esta estaba estamos estan estar estas este esto estos fue fueron gran ha hace hacer hacia han hasta hay la las le les lo los mas me mi mis mucho muchos muy nada ni no nos nosotros nuestra nuestras nuestro nuestros o otra otras otro otros para pero poco por porque que quien se ser si sin sobre son su sus tambien tan te tener tenemos ti tiene todo todos tu tus un una unas uno unos y ya yo año años 2026 2027 cosas cosa poder puede pueden sea").split(" ");
  function sinTilde(w) { return w.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function palabras(textos, n) {
    var cuenta = {}, forma = {};
    textos.forEach(function (tx) {
      (tx.toLowerCase().match(/[a-záéíóúñü]+/g) || []).forEach(function (w) {
        var k = sinTilde(w);
        if (k.length < 4 || STOP.indexOf(k) !== -1) return;
        cuenta[k] = (cuenta[k] || 0) + 1;
        if (!forma[k]) forma[k] = w;
      });
    });
    return Object.keys(cuenta).sort(function (a, b) { return cuenta[b] - cuenta[a]; }).slice(0, n).map(function (k) { return { w: forma[k], n: cuenta[k] }; });
  }

  // Caritas de "¿Cómo te fue?": 🤩 4 🙂 7 😐 1 …
  function pintarCaras(nodo, resp) {
    clear(nodo);
    var conExp = resp.filter(function (r) { return r.experiencia; });
    C.EXPERIENCIA.slice().reverse().forEach(function (e) {
      var n = conExp.filter(function (r) { return r.experiencia === e.v; }).length;
      nodo.appendChild(el("span", { class: "cara" + (n ? "" : " cero") }, [e.emoji, el("b", { text: String(n) })]));
    });
  }

  function vistaResumen() {
    var actual = tienda ? tiendaId : "todas";
    var nP = el("b", { text: "0" }), nT = el("b", { text: "0" });
    var caras = el("span", { class: "r2-chip caras xl" });
    var cols = {};
    var grid = el("div", { class: "lines res2" }, C.TEMAS.map(function (t) {
      var k = el("span", { class: "circ-n", text: "0" }), cuerpo = el("div", { class: "res2-body" });
      cols[t.id] = { k: k, cuerpo: cuerpo };
      return el("section", { class: "col", "aria-label": t.titulo }, [
        el("div", { class: "col-head" }, [el("div", { class: "circ sm", style: "background:" + t.color }, [el("span", { class: "circ-em", text: t.emoji }), k]), el("h2", { text: t.titulo })]),
        el("div", { class: "rope", style: "background:" + t.color }),
        cuerpo
      ]);
    }));
    var box = el("div", { class: "res2-wrap solo-palabras" }, [grid]);
    var estado = pantalla("resumen", box, {
      strip: franja("✨", "Resumen en vivo", [el("span", { class: "r2-chip" }, ["👥 ", nP, " personas"]), el("span", { class: "r2-chip" }, ["🗂️ ", nT, " tarjetas"]), caras], tienda ? [qrMini()] : [])
    });
    bucle(function () { return traer(actual).then(pintar); }, estado);

    function pintar(resp) {
      var tarjetas = aTarjetas(resp);
      nP.textContent = String(resp.length); nT.textContent = String(tarjetas.length);
      pintarCaras(caras, resp);
      C.TEMAS.forEach(function (t) {
        var lista = tarjetas.filter(function (c) { return c.tema === t.id; });
        var top = palabras(lista.map(function (c) { return c.texto; }), 12);
        var max = top.length ? top[0].n : 1;
        var col = cols[t.id]; col.k.textContent = String(lista.length); clear(col.cuerpo);
        col.cuerpo.appendChild(el("div", { class: "res2-lbl", text: "Palabras que más se repiten" }));
        col.cuerpo.appendChild(el("div", { class: "cloud" }, top.length ? top.map(function (x) {
          return el("span", { style: "font-size:" + (1.2 + 1.1 * x.n / max).toFixed(2) + "vw;border-color:" + t.color, text: x.w });
        }) : [el("span", { class: "nada", text: "Aún sin palabras" })]));
      });
    }
  }

  // =====================================================================
  //  MODERACIÓN (en otro computador, con clave)
  // =====================================================================
  var CLAVE_KEY = "hito-pbv-clave";
  function modListar(clave, t) {
    if (DEMO) return Promise.resolve({ ok: true, respuestas: demoAll().filter(function (r) { return t === "todas" || r.tienda === t; }) });
    return post({ accion: "moderar", clave: clave, tienda: t });
  }
  function modVisible(clave, id, visible) {
    if (DEMO) {
      var all = demoAll(); all.forEach(function (r) { if (r.id === id) r.visible = visible; }); demoSave(all);
      return Promise.resolve({ ok: true });
    }
    return post({ accion: "visible", clave: clave, id: id, visible: visible });
  }

  function vistaModerar() {
    var clave = sessionStorage.getItem(CLAVE_KEY) || "";
    var actual = tienda ? tiendaId : "todas";
    var lista = el("div", { class: "mod-lista" });
    var estado = el("span", { class: "mod-estado" });
    var selector = el("div", { class: "mod-sel" }, [["todas", "Todas"]].concat(Object.keys(C.TIENDAS).map(function (id) { return [id, C.TIENDAS[id].emoji + " " + C.TIENDAS[id].nombre]; })).map(function (o) {
      return el("button", { type: "button", class: o[0] === actual ? "on" : "", text: o[1], onclick: function () { ir("?vista=moderar" + (o[0] === "todas" ? "" : "&tienda=" + o[0])); } });
    }));

    // Dejar una tienda en blanco: oculta todas sus respuestas (no las borra; se pueden volver a mostrar).
    var ultimas = [];
    var bBlanco = el("button", { type: "button", class: "mod-btn warn", text: "🧹 Dejar en blanco", onclick: function () { masa("NO", bBlanco); } });
    var bTodas = el("button", { type: "button", class: "mod-btn", text: "👁️ Volver a mostrar todas", onclick: function () { masa("SI", bTodas); } });
    var masivo = el("div", { class: "mod-masivo" + (tienda ? "" : " hidden") }, [
      el("span", { text: tienda ? "Para " + tienda.emoji + " " + tienda.nombre + ":" : "" }), bBlanco, bTodas,
      el("small", { text: "Ocultar no borra: las respuestas quedan guardadas en la hoja." })
    ]);
    function masa(valor, b) {
      var objetivo = ultimas.filter(function (r) { return r.tienda === tiendaId && (String(r.visible).toUpperCase() === "NO") !== (valor === "NO"); });
      if (!objetivo.length) { estado.textContent = valor === "NO" ? "✅ La tienda ya está en blanco." : "✅ No hay respuestas ocultas."; return; }
      if (!b.dataset.ok) {
        b.dataset.ok = "1"; var txt = b.textContent;
        b.textContent = (valor === "NO" ? "¿Ocultar " : "¿Mostrar ") + objetivo.length + "? Toca otra vez";
        setTimeout(function () { delete b.dataset.ok; b.textContent = txt; }, 4000);
        return;
      }
      delete b.dataset.ok; bBlanco.disabled = bTodas.disabled = true;
      var hechas = 0, fallas = 0;
      (function sig(i) {
        if (i >= objetivo.length) {
          bBlanco.disabled = bTodas.disabled = false;
          bBlanco.textContent = "🧹 Dejar en blanco"; bTodas.textContent = "👁️ Volver a mostrar todas";
          cargar(); setTimeout(function () { estado.textContent = (fallas ? "⚠️ " + fallas + " no se pudieron cambiar. " : "✅ Listo: ") + hechas + (valor === "NO" ? " ocultas." : " visibles."); }, 1500);
          return;
        }
        estado.textContent = "⏳ " + (i + 1) + " de " + objetivo.length + "…";
        modVisible(clave, objetivo[i].id, valor).then(function (d) { if (d.ok) hechas++; else fallas++; }).catch(function () { fallas++; }).then(function () { sig(i + 1); });
      })(0);
    }

    app.appendChild(el("div", { class: "mod" }, [
      demoBanner(),
      el("header", { class: "mod-head" }, [
        el("div", {}, [el("div", { class: "eyebrow", text: "Plan Buen Vecino 2026 · Hito de cierre" }), el("h1", { text: "🛡️ Moderar respuestas" }),
          el("p", { class: "hint", text: "Oculta lo que no deba verse en el tendedero ni en el resumen. Se puede volver a mostrar." })]),
        clioFoot("")
      ]),
      el("div", { class: "mod-bar" }, [selector, el("button", { type: "button", class: "mod-btn", text: "🔄 Actualizar", onclick: cargar }), estado]),
      masivo,
      lista
    ]));

    function pedirClave(msg) {
      clear(lista);
      var inp = el("input", { type: "password", placeholder: "Clave de moderación", autocomplete: "off" });
      var f = el("form", { class: "mod-clave", onsubmit: function (e) { e.preventDefault(); clave = inp.value.trim(); sessionStorage.setItem(CLAVE_KEY, clave); cargar(); } }, [
        el("label", { class: "lbl", text: "🔑 Clave de moderación" }), inp, el("button", { type: "submit", class: "mod-btn pri", text: "Entrar" }),
        msg ? el("p", { class: "err", text: msg }) : null
      ]);
      lista.appendChild(f); inp.focus();
    }

    function cargar() {
      if (!clave && !DEMO) return pedirClave();
      estado.textContent = "Cargando…";
      modListar(clave, actual).then(function (d) {
        if (!d.ok) { sessionStorage.removeItem(CLAVE_KEY); clave = ""; estado.textContent = ""; return pedirClave(d.error === "clave" ? "Clave incorrecta." : "No se pudo cargar (" + d.error + ")."); }
        ultimas = d.respuestas;
        var vis = function (r) { return String(r.visible).toUpperCase() === "NO" ? 1 : 0; };
        pintar(d.respuestas.sort(function (a, b) { return vis(a) - vis(b) || b.ts - a.ts; }));
        estado.textContent = d.respuestas.length + " respuestas · " + new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
      }).catch(function () { estado.textContent = "🟠 Sin conexión"; });
    }

    function pintar(rs) {
      clear(lista);
      if (!rs.length) { lista.appendChild(el("p", { class: "hint", text: "Aún no hay respuestas." })); return; }
      rs.forEach(function (r) {
        var oculta = String(r.visible).toUpperCase() === "NO";
        var textos = [];
        if (r.comentario) textos.push(el("div", { class: "mod-t" }, [el("b", { text: "💬 " }), r.comentario]));
        C.TEMAS.forEach(function (t) { if (r[t.id]) textos.push(el("div", { class: "mod-t", style: "border-color:" + t.color }, [el("b", { text: t.emoji + " " }), r[t.id]])); });
        var btn = el("button", { type: "button", class: "mod-btn" + (oculta ? "" : " warn"), text: oculta ? "👁️ Mostrar" : "🙈 Ocultar", onclick: function () {
          btn.disabled = true;
          modVisible(clave, r.id, oculta ? "SI" : "NO").then(function (d) { if (!d.ok) throw new Error(d.error); cargar(); })
            .catch(function () { btn.disabled = false; estado.textContent = "😕 No se pudo cambiar. Intenta de nuevo."; });
        } });
        lista.appendChild(el("div", { class: "mod-item" + (oculta ? " oculta" : "") }, [
          el("div", { class: "mod-meta" }, [
            el("b", { text: (r.nombre || "🙈 Anónimo") + " · " + rolEmoji(r.rol) + " " + r.rol }),
            el("span", { text: (C.TIENDAS[r.tienda] ? C.TIENDAS[r.tienda].emoji + " " + C.TIENDAS[r.tienda].nombre + " · " : "") + new Date(r.ts).toLocaleString("es-CO", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + (oculta ? " · OCULTA" : "") })
          ]),
          el("div", { class: "mod-textos" }, textos),
          btn
        ]));
      });
    }

    cargar();
    setInterval(function () { if (clave || DEMO) cargar(); }, 15000);
  }

  // ---------- arranque ----------
  function arrancar() {
    GEN++;
    LIMPIAR.splice(0).forEach(function (f) { try { f(); } catch (e) {} });
    RELOJ_ACTIVO = null; ATAJOS = {}; ZOOM_ABIERTO = false;
    leerUrl(); clear(app); window.scrollTo(0, 0);
  if (vista === "moderar") vistaModerar();
  else if (vista === "relator") vistaRelatorInicio();
  else if ((vista === "resumen" || vista === "tablero") && (tienda || tiendaId === "todas")) vistaResumen();
  else if (tienda && vista === "instrucciones") vistaInstrucciones();
  else if (tienda && vista === "cierre") vistaCierre();
  else if (tienda && (vista === "tendedero" || vista === "pantalla")) vistaTendedero();
  else if (vista) vistaRelatorInicio();
  else vistaParticipar();
  }
  arrancar();
})();
