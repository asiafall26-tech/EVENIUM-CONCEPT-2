/*
 * Evenium — kit commun des modèles d'invitation éditables dans le studio du site.
 *
 * Modes (paramètres de l'adresse) :
 *   ?studio=1               → édition dans le studio (barre du site : Modifier en ligne · Aperçu · Sauvegarder)
 *   ?studio=1&view=preview  → aperçu tel que l'invité le verra, avec le brouillon en cours
 *   sinon                   → lecture seule (invité, démo) : contenu de l'événement injecté par le site (#inv-data)
 *
 * Dialogue avec le studio (même domaine) :
 *   → evenium:content-change { content: { config } }   à chaque modification
 *   → loy:busy { busy }                                 envoi de médias en cours
 *   → loy:ready                                         page prête
 *   ← loy:tab { tab: "edit" | "preview" }               bascule d'affichage
 *   ← loy:get                                           redemande le contenu courant
 *   → ev:rsvp { rsvp }                                  réponse d'un invité (enregistrée par le site)
 */
(function () {
  if (window.EVS) return;

  var QS = new URLSearchParams(location.search);
  var STUDIO = QS.get("studio") === "1";
  var PREVIEW = STUDIO && QS.get("view") === "preview";
  var EDIT = STUDIO && !PREVIEW;
  var EMBED = window.parent !== window;
  var slug =
    (location.pathname.match(/^\/m\/([a-z0-9-]+)\//) || [])[1] ||
    (location.pathname.match(/\/invitations\/([a-z0-9-]+)\//) || [])[1] ||
    "modele";

  // Le formulaire de réponse du modèle est relié par le kit : ev-runtime ne le capture pas une seconde fois
  window.__evOwnRsvp = true;

  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var isObj = function (o) { return o && typeof o === "object" && !Array.isArray(o); };
  function merge(base, over) {
    var out = clone(base || {});
    if (!isObj(over)) return out;
    Object.keys(over).forEach(function (k) {
      var v = over[k];
      if (v === undefined) return;
      out[k] = isObj(v) && isObj(out[k]) ? merge(out[k], v) : clone(v);
    });
    return out;
  }
  var draftKey = function () { return "evenium-" + slug + "-draft-v1"; };
  function toParent(msg) {
    if (!EMBED) return;
    try { window.parent.postMessage(msg, location.origin); } catch (e) { }
  }
  function readEventConfig() {
    try {
      var el = document.getElementById("inv-data");
      if (!el) return null;
      var d = JSON.parse(el.textContent || "null");
      return (d && (d.config || (d.values && d.values.config))) || null;
    } catch (e) { return null; }
  }
  function readDraft() {
    try { return JSON.parse(localStorage.getItem(draftKey()) || "null"); } catch (e) { return null; }
  }

  /* ---------- styles du kit (studio uniquement) ---------- */
  var CSS =
    ".evs-toast{position:fixed;z-index:2147483000;left:50%;bottom:22px;transform:translateX(-50%) translateY(20px);opacity:0;pointer-events:none;max-width:92vw;" +
    "background:#221812;color:#fff;border-radius:999px;padding:10px 18px;font:600 14px/1.3 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.25);transition:.25s}" +
    ".evs-toast.show{opacity:1;transform:translateX(-50%)}" +
    ".evs-busy{position:fixed;z-index:2147483001;left:50%;top:14px;transform:translateX(-50%);display:none;align-items:center;gap:10px;background:#221812;color:#fff;border-radius:999px;" +
    "padding:9px 16px;font:600 13px/1.2 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.25)}" +
    ".evs-busy.show{display:flex}.evs-busy i{width:15px;height:15px;border-radius:50%;border:2px solid rgba(255,255,255,.35);border-top-color:#e8cf8f;animation:evsspin .8s linear infinite}" +
    "@keyframes evsspin{to{transform:rotate(360deg)}}" +
    /* édition directe sur la page */
    "html.evs-edit [data-e]{outline:1px dashed rgba(176,138,74,.55);outline-offset:3px;border-radius:2px;cursor:text;min-width:1ch;-webkit-user-select:text;user-select:text}" +
    "html.evs-edit [data-e]:hover{outline-color:#b08a4a;background-color:rgba(232,207,143,.14)}" +
    "html.evs-edit [data-e]:focus{outline:2px solid #b08a4a;background-color:rgba(232,207,143,.18)}" +
    "html.evs-edit [data-e-src]{cursor:pointer}" +
    ".evs-chip{position:absolute;z-index:2147482990;display:none;align-items:center;gap:7px;border:0;border-radius:999px;background:#221812;color:#fff;padding:9px 14px;" +
    "font:700 13px/1 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3);cursor:pointer}" +
    ".evs-chip.show{display:inline-flex}.evs-chip svg{width:16px;height:16px}" +
    /* panneau de réglages */
    ".evs-panel{position:fixed;z-index:2147482980;background:#FAF7F3;color:#221812;font:15px/1.45 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;overflow-y:auto;-webkit-overflow-scrolling:touch}" +
    ".evs-panel *{box-sizing:border-box;font-family:inherit}" +
    /* le panneau garde son propre style, quel que soit celui des formulaires du modèle */
    ".evs-panel label,.evs-panel label>span,.evs-panel summary,.evs-panel h4,.evs-panel p,.evs-panel small,.evs-panel button{text-transform:none!important;letter-spacing:normal!important;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif!important}" +
    ".evs-panel input,.evs-panel textarea,.evs-panel select{border:1px solid #DCCFC3!important;border-radius:10px!important;background:#FDFBF9!important;color:#221812!important;font:16px/1.4 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif!important;padding:10px 12px!important;text-transform:none!important;letter-spacing:normal!important}" +
    ".evs-panel h4{margin:0 0 4px;font-size:16px;font-weight:700}" +
    ".evs-panel .evs-hint{margin:0 0 14px;font-size:13px;color:#6B5A50}" +
    ".evs-panel details{background:#fff;border:1px solid #E8DED5;border-radius:14px;margin-bottom:10px}" +
    ".evs-panel summary{list-style:none;cursor:pointer;padding:14px 16px;font-weight:700;display:flex;justify-content:space-between;align-items:center;min-height:48px}" +
    ".evs-panel summary::-webkit-details-marker{display:none}.evs-panel summary::after{content:'+';font-size:22px;font-weight:400;color:#7d5f27}" +
    ".evs-panel details[open] summary::after{content:'–'}" +
    ".evs-panel .evs-body{padding:2px 16px 16px;display:grid;gap:12px}" +
    ".evs-panel label{display:grid;gap:5px}.evs-panel label>span{font-size:13px;font-weight:600;color:#5A4A40}" +
    ".evs-panel input,.evs-panel textarea,.evs-panel select{width:100%;font-size:16px;color:#221812;background:#FDFBF9;border:1px solid #DCCFC3;border-radius:10px;padding:10px 12px;min-height:44px}" +
    ".evs-panel textarea{min-height:76px;resize:vertical}" +
    ".evs-panel input:focus,.evs-panel textarea:focus,.evs-panel select:focus{outline:2px solid #b08a4a;border-color:transparent}" +
    ".evs-panel .evs-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}" +
    ".evs-panel .evs-reset{background:none;border:0;color:#9a2b2b;font-weight:600;font-size:14px;text-decoration:underline;min-height:44px;cursor:pointer;padding:0}" +
    ".evs-fab{position:fixed;z-index:2147482985;right:14px;bottom:18px;display:none;align-items:center;gap:8px;border:0;border-radius:999px;background:#221812;color:#fff;" +
    "padding:12px 18px;font:700 14px/1 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.3);cursor:pointer}" +
    ".evs-banner{position:sticky;top:0;z-index:2147482970;background:#221812;color:#f3e6cf;text-align:center;padding:9px 14px;font:600 13px/1.35 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}" +
    "@media (min-width:900px){" +
    " html.evs-edit.evs-has-panel body{padding-left:360px!important}" +
    " .evs-panel{top:0;left:0;bottom:0;width:360px;border-right:1px solid #E6DAD0;padding:18px 16px 40px;box-shadow:4px 0 20px rgba(0,0,0,.04)}" +
    " .evs-panel .evs-close{display:none}" +
    "}" +
    "@media (max-width:899px){" +
    " .evs-panel{left:0;right:0;bottom:0;max-height:78vh;border-radius:20px 20px 0 0;padding:14px 16px 28px;box-shadow:0 -12px 40px rgba(0,0,0,.25);transform:translateY(105%);transition:transform .3s ease}" +
    " .evs-panel.open{transform:none}" +
    " html.evs-has-panel .evs-fab{display:inline-flex}" +
    " .evs-panel .evs-close{position:sticky;top:0;float:right;border:0;background:#EFE6DC;border-radius:999px;width:36px;height:36px;font-size:18px;cursor:pointer}" +
    "}";

  function injectCss() {
    if (document.getElementById("evs-css")) return;
    var st = document.createElement("style");
    st.id = "evs-css";
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  /* ---------- état ---------- */
  var state = null;
  var validate = function (s) { return isObj(s); };
  var metaFn = null;
  var saveTimer = null;

  function publish() {
    if (!STUDIO || !state) return;
    if (metaFn) { try { state.meta = metaFn(state) || {}; } catch (e) { } }
    toParent({ type: "evenium:content-change", content: { config: clone(state) } });
  }
  function persist() {
    if (!STUDIO || !state) return;
    if (metaFn) { try { state.meta = metaFn(state) || {}; } catch (e) { } }
    try { localStorage.setItem(draftKey(), JSON.stringify(state)); } catch (e) { }
    publish();
  }

  /* ---------- messages ---------- */
  var uploading = 0;
  function setBusy(d) {
    uploading = Math.max(0, uploading + d);
    var b = document.getElementById("evs-busy");
    if (!b && uploading > 0) {
      injectCss();
      b = document.createElement("div");
      b.id = "evs-busy";
      b.className = "evs-busy";
      b.setAttribute("role", "status");
      b.innerHTML = "<i></i><span>Envoi du média…</span>";
      document.body.appendChild(b);
    }
    if (b) b.classList.toggle("show", uploading > 0);
    toParent({ type: "loy:busy", busy: uploading });
  }
  function toast(t) {
    injectCss();
    var el = document.getElementById("evs-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "evs-toast";
      el.className = "evs-toast";
      document.body.appendChild(el);
    }
    el.textContent = t;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove("show"); }, 2600);
  }
  function goView(view) {
    var u = new URL(location.href);
    if (view === "preview") u.searchParams.set("view", "preview");
    else u.searchParams.delete("view");
    u.hash = "";
    if (u.toString() !== location.href) location.replace(u.toString());
  }
  window.addEventListener("message", function (ev) {
    if (ev.origin !== location.origin || !ev.data || !STUDIO) return;
    var m = ev.data;
    if (m.type === "loy:tab") {
      persist();
      goView(m.tab === "preview" ? "preview" : "edit");
    } else if (m.type === "loy:get") {
      publish();
      toParent({ type: "loy:busy", busy: uploading });
    }
  });

  /* ---------- envoi des médias ---------- */
  var LIMITS = { image: 15, video: 50, audio: 25 };
  function shrinkImage(file) {
    // Photos de téléphone : réduites (2000 px max) pour une invitation qui s'ouvre vite sur WhatsApp
    return new Promise(function (resolve) {
      if (!/^image\/(jpe?g|png|webp)$/i.test(file.type) || file.size < 600 * 1024) return resolve(file);
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        var max = 2000, k = Math.min(1, max / Math.max(img.width, img.height));
        if (k >= 1 && file.size < 2.5 * 1024 * 1024) { URL.revokeObjectURL(url); return resolve(file); }
        var c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) {
          resolve(b ? new File([b], (file.name || "photo").replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : file);
        }, "image/jpeg", 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });
  }
  function upload(file, kind) {
    kind = kind || (/^video\//.test(file.type) ? "video" : /^audio\//.test(file.type) ? "audio" : "image");
    var max = LIMITS[kind] || 25;
    if (file.size > max * 1024 * 1024) {
      toast("Fichier trop lourd (" + max + " Mo maximum)");
      return Promise.reject(new Error("size"));
    }
    setBusy(1);
    return (kind === "image" ? shrinkImage(file) : Promise.resolve(file))
      .then(function (f) {
        var fd = new FormData();
        fd.append("file", f);
        fd.append("folder", slug.replace(/[^a-z0-9-]/g, "").slice(0, 40) || "modeles");
        return fetch("/api/upload", { method: "POST", body: fd });
      })
      .then(function (r) {
        return r.json().then(function (j) {
          if (!r.ok || !j.url) throw new Error(j.error || "upload");
          return j.url;
        });
      })
      .catch(function (err) {
        if (!err || err.message !== "size") toast(err && err.message && err.message !== "upload" ? err.message : "Envoi impossible, réessayez");
        throw err;
      })
      .finally(function () { setBusy(-1); });
  }
  /** Ouvre le sélecteur de fichiers puis envoie le fichier choisi */
  function pickFile(accept, kind) {
    return new Promise(function (resolve, reject) {
      var inp = document.createElement("input");
      inp.type = "file";
      inp.accept = accept;
      inp.style.cssText = "position:fixed;left:-9999px;opacity:0";
      document.body.appendChild(inp);
      inp.addEventListener("change", function () {
        var f = inp.files && inp.files[0];
        inp.remove();
        if (!f) return reject(new Error("cancel"));
        upload(f, kind).then(resolve, reject);
      });
      inp.click();
    });
  }

  /* ---------- réponses des invités ---------- */
  function rsvp(r) {
    toParent({
      type: "ev:rsvp",
      id: "evs-" + Date.now(),
      rsvp: {
        name: String(r.name || "").slice(0, 200),
        attending: !!r.attending,
        guests: r.attending ? Math.max(1, Number(r.guests) || 1) : 0,
        message: String(r.message || "").slice(0, 2000),
      },
    });
  }

  /* ---------- édition directe sur la page (modèles sans éditeur) ---------- */
  var ALLOWED = { EM: 1, I: 1, B: 1, STRONG: 1, BR: 1, SMALL: 1, SUP: 1, SUB: 1, SPAN: 1, U: 1 };
  function sanitize(html) {
    var box = document.createElement("div");
    box.innerHTML = html;
    (function clean(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 1) {
          if (!ALLOWED[c.tagName]) {
            clean(c);
            while (c.firstChild) node.insertBefore(c.firstChild, c);
            c.remove();
            return;
          }
          Array.prototype.slice.call(c.attributes).forEach(function (a) {
            if (!(c.tagName === "SPAN" && a.name === "class")) c.removeAttribute(a.name);
          });
          clean(c);
        } else if (c.nodeType !== 3) c.remove();
      });
    })(box);
    return box.innerHTML.replace(/(<br>\s*)+$/i, "");
  }
  function setMedia(el, url) {
    if (!url) return;
    if (el.tagName === "VIDEO") {
      el.removeAttribute("poster");
      if (el.getAttribute("src") !== url) {
        el.setAttribute("src", url);
        try { el.load(); } catch (e) { }
      }
    } else if (el.tagName === "SOURCE") {
      el.setAttribute("src", url);
      var v = el.closest("video,audio");
      if (v) { v.removeAttribute("poster"); try { v.load(); } catch (e) { } }
    } else if (el.tagName === "IMG") {
      el.setAttribute("src", url);
      el.removeAttribute("srcset");
    } else {
      el.style.backgroundImage = 'url("' + url + '")';
    }
  }
  var EDIT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h3l1.6-2.5h5.8L16.5 7h3A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/><circle cx="12" cy="12.8" r="3.6"/></svg>';

  /**
   * Textes [data-e="id"] et médias [data-e-src="id"] de la page :
   * appliqués depuis l'état, et modifiables sur place en mode édition.
   */
  function inline() {
    if (!state) return;
    state.texts = state.texts || {};
    state.media = state.media || {};
    var texts = document.querySelectorAll("[data-e]");
    var media = document.querySelectorAll("[data-e-src]");
    Array.prototype.forEach.call(texts, function (el) {
      var v = state.texts[el.getAttribute("data-e")];
      if (typeof v === "string") el.innerHTML = sanitize(v);
    });
    Array.prototype.forEach.call(media, function (el) {
      var v = state.media[el.getAttribute("data-e-src")];
      if (typeof v === "string" && v) setMedia(el, v);
    });
    if (!EDIT) return;

    injectCss();
    document.documentElement.classList.add("evs-edit");
    var timer = null;
    Array.prototype.forEach.call(texts, function (el) {
      el.setAttribute("contenteditable", "true");
      el.setAttribute("spellcheck", "true");
      el.addEventListener("input", function () {
        state.texts[el.getAttribute("data-e")] = sanitize(el.innerHTML);
        clearTimeout(timer);
        timer = setTimeout(persist, 250);
      });
      el.addEventListener("paste", function (e) {
        e.preventDefault();
        var t = (e.clipboardData || window.clipboardData).getData("text/plain");
        document.execCommand("insertText", false, t);
      });
      el.addEventListener("keydown", function (e) {
        // Un texte dans un bouton : espace et Entrée écrivent au lieu de cliquer
        if (e.key === " " && el.closest("button")) { e.preventDefault(); e.stopPropagation(); document.execCommand("insertText", false, " "); }
        if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); document.execCommand("insertLineBreak"); }
      });
      el.addEventListener("blur", function () { persist(); });
    });

    // Liens et formulaires inactifs pendant l'édition
    document.addEventListener("click", function (e) {
      var t = e.target;
      if (t.closest && t.closest(".evs-panel,.evs-chip,.evs-fab")) return;
      if (t.closest && (t.closest("[data-e]") || t.closest("a[href]"))) { e.preventDefault(); }
    }, true);
    document.addEventListener("submit", function (e) { e.preventDefault(); e.stopPropagation(); }, true);

    // Photos et vidéos : bouton « Changer » posé sur l'élément touché (même sous un texte superposé)
    var chip = document.createElement("button");
    chip.type = "button";
    chip.className = "evs-chip";
    document.body.appendChild(chip);
    var current = null;
    function place(el) {
      current = el;
      var r = el.getBoundingClientRect();
      var isVid = el.tagName === "VIDEO" || el.tagName === "SOURCE";
      chip.innerHTML = EDIT_ICON + (isVid ? "Changer la vidéo" : "Changer la photo");
      chip.classList.add("show");
      var top = Math.max(8, r.top) + window.scrollY + 10;
      var left = Math.max(8, r.left) + window.scrollX + 10;
      chip.style.top = top + "px";
      chip.style.left = left + "px";
    }
    function mediaAt(x, y) {
      var list = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [];
      for (var i = 0; i < list.length; i++) {
        var el = list[i];
        if (el.hasAttribute && el.hasAttribute("data-e-src")) return el;
        if (el.tagName === "VIDEO") { var s = el.querySelector("source[data-e-src]"); if (s) return s; }
      }
      return null;
    }
    document.addEventListener("pointerdown", function (e) {
      if (e.target === chip || chip.contains(e.target)) return;
      if (e.target.closest && e.target.closest(".evs-panel,.evs-fab,[data-e]")) { chip.classList.remove("show"); return; }
      var m = mediaAt(e.clientX, e.clientY);
      if (m) place(m); else chip.classList.remove("show");
    }, true);
    window.addEventListener("scroll", function () { if (current && chip.classList.contains("show")) place(current); }, { passive: true });
    chip.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (!current) return;
      var el = current;
      var isVid = el.tagName === "VIDEO" || el.tagName === "SOURCE";
      pickFile(isVid ? "video/*" : "image/*", isVid ? "video" : "image").then(function (url) {
        state.media[el.getAttribute("data-e-src")] = url;
        setMedia(el, url);
        persist();
        toast(isVid ? "Vidéo remplacée" : "Photo remplacée");
      }, function () { });
    });
  }

  /* ---------- panneau de réglages ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  /**
   * groups : [{ title, fields: [{ key, label, type: text|area|date|time|tel|number|color, placeholder, half }] }]
   * Valeurs rangées dans state.settings ; onChange(key) met la page à jour.
   */
  function panel(groups, opts) {
    opts = opts || {};
    if (!EDIT || !state) return;
    state.settings = state.settings || {};
    injectCss();
    document.documentElement.classList.add("evs-has-panel");
    var p = document.createElement("aside");
    p.className = "evs-panel";
    p.setAttribute("aria-label", "Réglages de l'invitation");
    var h = '<button type="button" class="evs-close" aria-label="Fermer">✕</button>';
    h += "<h4>Modifier en ligne</h4><p class=\"evs-hint\">" + esc(opts.hint ||
      "Touchez un texte de l'invitation pour l'écrire directement. Touchez une photo ou une vidéo pour la remplacer. Les réglages ci-dessous mettent à jour la date, le compte à rebours et l'itinéraire.") + "</p>";
    groups.forEach(function (g, gi) {
      h += "<details " + (gi === 0 ? "open" : "") + "><summary>" + esc(g.title) + "</summary><div class=\"evs-body\">";
      var row = [];
      function field(f) {
        var v = state.settings[f.key];
        var input = f.type === "area"
          ? '<textarea data-k="' + f.key + '" placeholder="' + esc(f.placeholder || "") + '">' + esc(v) + "</textarea>"
          : '<input data-k="' + f.key + '" type="' + (f.type || "text") + '" value="' + esc(v) + '" placeholder="' + esc(f.placeholder || "") + '"' + (f.type === "tel" ? ' inputmode="tel"' : "") + ">";
        return "<label><span>" + esc(f.label) + "</span>" + input + (f.help ? '<small style="color:#6B5A50;font-size:12px">' + esc(f.help) + "</small>" : "") + "</label>";
      }
      g.fields.forEach(function (f) {
        if (f.half) { row.push(field(f)); if (row.length === 2) { h += '<div class="evs-two">' + row.join("") + "</div>"; row = []; } }
        else { if (row.length) { h += row.join(""); row = []; } h += field(f); }
      });
      if (row.length) h += row.join("");
      h += "</div></details>";
    });
    h += '<button type="button" class="evs-reset">Revenir au modèle d\'origine</button>';
    p.innerHTML = h;
    document.body.appendChild(p);

    var fab = document.createElement("button");
    fab.type = "button";
    fab.className = "evs-fab";
    fab.innerHTML = "⚙ Réglages";
    document.body.appendChild(fab);
    fab.addEventListener("click", function () { p.classList.add("open"); });
    if (window.innerWidth < 900) setTimeout(function () { toast("Touchez un texte pour l'écrire, une photo pour la changer"); }, 700);
    p.querySelector(".evs-close").addEventListener("click", function () { p.classList.remove("open"); });

    var timer = null;
    p.addEventListener("input", function (e) {
      var k = e.target.getAttribute && e.target.getAttribute("data-k");
      if (!k) return;
      state.settings[k] = e.target.value;
      clearTimeout(timer);
      timer = setTimeout(function () { persist(); if (opts.onChange) opts.onChange(k); }, 200);
    });
    p.querySelector(".evs-reset").addEventListener("click", function () {
      if (!confirm("Effacer toutes vos modifications et revenir au modèle d'origine ?")) return;
      try { localStorage.removeItem(draftKey()); } catch (e) { }
      state = null;
      location.reload();
    });
  }

  /* ---------- date, heure et itinéraire (réglages) ---------- */
  var JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  var MOIS_COURT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  var pad = function (n) { return String(n).padStart(2, "0"); };
  /** Date et heure de l'événement (heure de Dakar = UTC) */
  function eventDate() {
    var s = (state && state.settings) || {};
    var d = String(s.date || "").split("-").map(Number);
    var t = String(s.time || "00:00").split(":").map(Number);
    if (!d[0] || !d[1] || !d[2]) return null;
    return new Date(Date.UTC(d[0], d[1] - 1, d[2], t[0] || 0, t[1] || 0));
  }
  /** Gabarit : {weekday} {Weekday} {WEEKDAY} {day} {dd} {month} {Month} {MONTH} {mon} {Mon} {MON} {year} {time} {TIME} {hour} {br} */
  function fmt(tpl, d) {
    d = d || eventDate();
    if (!d) return "";
    var wd = JOURS[d.getUTCDay()], mo = MOIS[d.getUTCMonth()], mc = MOIS_COURT[d.getUTCMonth()];
    var h = d.getUTCHours(), m = d.getUTCMinutes();
    var map = {
      weekday: wd, Weekday: cap(wd), WEEKDAY: wd.toUpperCase(),
      day: String(d.getUTCDate()), dd: pad(d.getUTCDate()),
      month: mo, Month: cap(mo), MONTH: mo.toUpperCase(),
      mon: mc, Mon: cap(mc), MON: mc.replace(".", "").toUpperCase(),
      year: String(d.getUTCFullYear()),
      time: pad(h) + "h" + pad(m), TIME: h + "H" + pad(m), hour: String(h), hm: pad(h) + ":" + pad(m),
    };
    return String(tpl).replace(/\{(\w+)\}/g, function (all, k) { return k === "br" ? "\n" : map[k] != null ? map[k] : all; });
  }
  function applyDates() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-d]"), function (el) {
      var v = fmt(el.getAttribute("data-d"));
      if (!v) return;
      el.innerHTML = esc(v).replace(/\n/g, "<br>");
    });
  }
  function mapsUrl() {
    var q = String(((state && state.settings) || {}).maps || "").trim();
    if (!q) return "";
    return /^https?:\/\//i.test(q) ? q : "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
  }
  function applyMaps() {
    var url = mapsUrl();
    if (!url) return;
    Array.prototype.forEach.call(document.querySelectorAll('a[href*="google.com/maps"],a[href*="maps.app.goo.gl"],a[href*="goo.gl/maps"],a[data-maps]'), function (a) {
      a.setAttribute("href", url);
      a.setAttribute("data-maps", "1");
    });
  }
  var settingsListeners = [];
  function settingsChanged(key) {
    applyDates();
    applyMaps();
    settingsListeners.forEach(function (fn) { try { fn(key); } catch (e) { } });
  }
  /** Texte d'un élément [data-e] tel qu'affiché (sans balises) */
  function textOf(id) {
    var el = document.querySelector('[data-e="' + id + '"]');
    return el ? (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim() : "";
  }

  /**
   * Modèle sans éditeur intégré : textes et médias modifiables sur la page + réglages (date, heure, itinéraire).
   * À appeler juste avant le script du modèle (la page au-dessus est déjà construite).
   */
  function setupStatic(opts) {
    var defaults = EVS_merge({ settings: {}, texts: {}, media: {} }, opts.defaults || {});
    window.EVS.load(defaults, {
      slug: opts.slug,
      validate: function (s) { return isObj(s) && (isObj(s.settings) || isObj(s.texts)); },
      meta: function (st) {
        var d = eventDate();
        return {
          title: opts.title ? opts.title(textOf) : "",
          date: d ? d.toISOString().slice(0, 10) : "",
          time: d ? pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) : "",
          location: (st.settings && st.settings.maps) || "",
        };
      },
    });
    inline();
    applyDates();
    applyMaps();
    if (EDIT) {
      if (opts.editCss) window.EVS.editCss(opts.editCss);
      panel(opts.panel || [
        { title: "Date et heure", fields: [
          { key: "date", label: "Date", type: "date", half: true },
          { key: "time", label: "Heure de début", type: "time", half: true },
        ] },
        { title: "Itinéraire", fields: [
          { key: "maps", label: "Adresse pour Google Maps", placeholder: "Ex. Cité Keur Gorgui, Dakar", help: "Ou collez directement un lien Google Maps." },
        ] },
      ], { onChange: settingsChanged, hint: opts.hint });
    }
    if (opts.rsvp) {
      // Réponse d'un invité : envoyée au site (suivi RSVP de l'organisateur)
      var f = document.querySelector(opts.rsvp.form);
      if (f) f.addEventListener("submit", function () {
        var nameEl = document.querySelector(opts.rsvp.name);
        var name = nameEl ? nameEl.value.trim() : "";
        if (!name) return;
        var yesEl = document.querySelector(opts.rsvp.yes);
        var countEl = opts.rsvp.count ? document.querySelector(opts.rsvp.count) : null;
        var msgEl = opts.rsvp.message ? document.querySelector(opts.rsvp.message) : null;
        rsvp({ name: name, attending: !!(yesEl && yesEl.checked), guests: countEl ? countEl.value : 1, message: msgEl ? msgEl.value.trim() : "" });
      });
    }
  }
  var EVS_merge = merge;

  window.EVS = {
    STUDIO: STUDIO,
    PREVIEW: PREVIEW,
    EDIT: EDIT,
    EMBED: EMBED,
    /**
     * Contenu à afficher : celui de l'événement (invité), sinon le brouillon du studio, sinon celui d'origine.
     * opts.validate(s) : le contenu enregistré est-il utilisable ? opts.meta(state) : titre, date, lieu pour le site.
     */
    load: function (defaults, opts) {
      opts = opts || {};
      if (opts.slug) slug = opts.slug;
      if (opts.validate) validate = opts.validate;
      if (opts.meta) metaFn = opts.meta;
      var ev = readEventConfig();
      var s = ev && validate(ev) ? ev : STUDIO ? readDraft() : null;
      state = merge(defaults, s && validate(s) ? s : null);
      if (STUDIO) {
        persist();
        var ready = function () { toParent({ type: "loy:ready" }); };
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
        else setTimeout(ready, 0);
      }
      return state;
    },
    get state() { return state; },
    /** Remplace l'état (éditeur propre au modèle) puis l'enregistre */
    save: function (next) {
      if (next) state = clone(next);
      clearTimeout(saveTimer);
      saveTimer = setTimeout(persist, 150);
    },
    saveNow: function (next) { if (next) state = clone(next); persist(); },
    merge: merge,
    clone: clone,
    upload: upload,
    pickFile: pickFile,
    rsvp: rsvp,
    toast: toast,
    inline: inline,
    panel: panel,
    sanitize: sanitize,
    toParent: toParent,
    setupStatic: setupStatic,
    date: eventDate,
    /** Horodatage de l'événement pour les comptes à rebours */
    target: function (fallback) { var d = eventDate(); return d ? d.getTime() : new Date(fallback).getTime(); },
    fmt: fmt,
    mapsUrl: mapsUrl,
    onSettings: function (fn) { settingsListeners.push(fn); },
    /** Feuille de style appliquée seulement en mode édition */
    editCss: function (css) {
      if (!EDIT) return;
      var st = document.createElement("style");
      st.textContent = css;
      (document.head || document.documentElement).appendChild(st);
    },
  };
})();
