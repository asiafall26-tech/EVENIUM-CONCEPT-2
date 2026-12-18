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
  // Studio des modèles (admin) : on retouche le modèle lui-même ; la version publiée sert de base à tout le site
  var ADMIN = STUDIO && QS.get("admin") === "1";
  var ownTabs = false;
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
  var draftKey = function () { return (ADMIN ? "evenium-admin-" : "evenium-") + slug + "-draft-v1"; };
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
    ".evs-toast{position:fixed;z-index:2147483000;left:50%;bottom:calc(74px + env(safe-area-inset-bottom,0px));transform:translateX(-50%) translateY(20px);opacity:0;pointer-events:none;max-width:92vw;" +
    "background:#221812;color:#fff;border-radius:999px;padding:10px 18px;font:600 13.5px/1.3 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.28);transition:.25s;text-align:center}" +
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
    ".evs-chip{position:absolute;z-index:2147482970;display:none;align-items:center;gap:7px;border:0;border-radius:999px;background:#221812;color:#fff;padding:9px 14px;" +
    "font:700 13px/1 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3);cursor:pointer}" +
    ".evs-chip.show{display:inline-flex}.evs-chip svg{width:16px;height:16px}" +
    "@media (max-width:899px){html.evs-has-ed .evs-chip,html.evs-has-ed-np .evs-chip,html.evs-has-panel .evs-chip{display:none!important}}" +
    /* Panneau d'édition : même présentation que l'éditeur du modèle Loy (Mariage chrétien) */
    ".evs-panel{position:fixed;z-index:2147482980;background:#FAF7F3;color:#221812;font:15px/1.45 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;overflow-y:auto;-webkit-overflow-scrolling:touch;top:0;left:0;bottom:0;width:100%;padding:16px 16px 60px;text-align:left}" +
    ".evs-panel *{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif!important;text-transform:none!important;letter-spacing:normal!important;text-shadow:none!important}" +
    ".evs-panel .ehint{font-size:13px;color:#6B5A50;margin:0 0 12px}" +
    ".evs-panel details{background:#fff;border:1px solid #E8DED5;border-radius:14px;margin:0 0 10px}" +
    ".evs-panel summary{list-style:none;cursor:pointer;padding:14px 16px;font-weight:700;font-size:16px;color:#221812;display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:48px}" +
    ".evs-panel summary::-webkit-details-marker{display:none}.evs-panel summary::after{content:'+';font-size:22px;font-weight:400;color:#7d5f27}" +
    ".evs-panel details[open] summary::after{content:'–'}" +
    ".evs-panel .eb{padding:2px 16px 16px;display:grid;gap:12px}" +
    ".evs-panel .ef{display:grid;gap:5px;margin:0}.evs-panel .ef>span{font-size:13px;font-weight:600;color:#5A4A40}" +
    ".evs-panel input,.evs-panel textarea,.evs-panel select{width:100%!important;font-size:16px!important;line-height:1.4!important;color:#221812!important;background:#FDFBF9!important;border:1px solid #DCCFC3!important;border-radius:10px!important;padding:10px 12px!important;min-height:44px;margin:0!important;box-shadow:none!important}" +
    ".evs-panel textarea{min-height:76px;resize:vertical}" +
    ".evs-panel input:focus,.evs-panel textarea:focus,.evs-panel select:focus{outline:2px solid #b8893e!important;outline-offset:0;border-color:transparent!important}" +
    ".evs-panel .row2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}" +
    ".evs-panel .media-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}" +
    ".evs-panel .media-row img,.evs-panel .media-row .evs-vid{width:56px;height:56px;border-radius:10px;object-fit:cover;background:#E8DED5;flex:none;display:flex;align-items:center;justify-content:center;font-size:20px}" +
    ".evs-panel .media-name{flex:1;min-width:0;font-weight:600;font-size:14px;color:#33261F}" +
    ".evs-panel .ebtn{border:1px solid #DCCFC3;background:#fff;border-radius:10px;min-height:40px;padding:0 12px;font-weight:600;font-size:14px;line-height:1;color:#33261F;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}" +
    ".evs-panel .ebtn.primary{background:#7d5f27;color:#fff;border-color:#7d5f27}" +
    ".evs-panel .reset{background:none;border:0;color:#9a2b2b;font-weight:600;font-size:14px;text-decoration:underline;min-height:44px;cursor:pointer;padding:0}" +
    "@keyframes evsflash{0%,100%{box-shadow:0 0 0 0 rgba(184,137,62,0)}30%{box-shadow:0 0 0 6px rgba(184,137,62,.45)}}" +
    ".evs-flash{animation:evsflash 1.2s ease 2}" +
    "@media (min-width:900px){" +
    " .evs-panel{width:420px;border-right:1px solid #E6DAD0}" +
    " html.evs-edit.evs-has-panel body{padding-left:420px!important}" +
    "}" +
    /* mobile : le formulaire en plein écran ; l'invitation se voit avec l'onglet « Aperçu » */
    "@media (max-width:899px){ html.evs-has-panel body{overflow:hidden!important} }";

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
    if (ev.origin !== location.origin || !ev.data || !STUDIO || ownTabs) return;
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
  var lastUploadedName = "";
  function safeJson(r) {
    return r.text().then(function (txt) {
      try { return JSON.parse(txt || "{}"); } catch (e) { return { error: r.status === 413 ? "Fichier trop volumineux" : "" }; }
    });
  }
  function directSignedUpload(f, kind, folder) {
    var ct = f.type || (kind === "audio" ? "audio/mpeg" : kind === "video" ? "video/mp4" : "image/jpeg");
    return fetch("/api/upload/sign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: f.name || ("media." + (kind === "audio" ? "mp3" : kind === "video" ? "mp4" : "jpg")),
        contentType: ct,
        folder: folder,
        size: f.size,
        kind: kind,
      }),
    })
      .then(function (r) {
        return safeJson(r).then(function (j) {
          if (!r.ok || !j.signedUrl || !j.publicUrl) throw new Error(j.error || "Préparation de l'envoi impossible");
          return j;
        });
      })
      .then(function (signed) {
        return fetch(signed.signedUrl, {
          method: "PUT",
          headers: {
            "Content-Type": signed.contentType || ct,
            "x-upsert": "true",
          },
          body: f,
        }).then(function (putRes) {
          if (!putRes.ok) throw new Error("Échec de l'envoi du fichier (" + putRes.status + ")");
          return signed.publicUrl;
        });
      });
  }
  function upload(file, kind) {
    kind = kind || (/^video\//.test(file.type) ? "video" : /^audio\//.test(file.type) || /\.(mp3|m4a|wav|aac|ogg|flac|webm|weba)$/i.test(file.name || "") ? "audio" : "image");
    var max = LIMITS[kind] || 25;
    if (file.size > max * 1024 * 1024) {
      toast("Fichier trop lourd (" + max + " Mo maximum)");
      return Promise.reject(new Error("size"));
    }
    lastUploadedName = String(file.name || "").replace(/\.[^.]+$/, "").trim();
    setBusy(1);
    var folder = slug.replace(/[^a-z0-9-]/g, "").slice(0, 40) || "modeles";
    return (kind === "image" ? shrinkImage(file) : Promise.resolve(file))
      .then(function (f) {
        // Audio, vidéo ou fichiers > 3,5 Mo : envoi direct par URL signée Supabase (évite la limite 4,5 Mo de Vercel et l'erreur Safari)
        if (kind === "audio" || kind === "video" || f.size > 3.5 * 1024 * 1024) {
          return directSignedUpload(f, kind, folder);
        }
        var fd = new FormData();
        fd.append("file", f);
        fd.append("folder", folder);
        return fetch("/api/upload", { method: "POST", body: fd })
          .then(function (r) {
            return safeJson(r).then(function (j) {
              if (!r.ok || !j.url) throw new Error(j.error || "Envoi impossible, réessayez");
              return j.url;
            });
          });
      })
      .catch(function (err) {
        if (!err || err.message !== "size") {
          var msg = (err && err.message && !/expected pattern/i.test(err.message)) ? err.message : "Envoi impossible, vérifiez le format du fichier";
          toast(msg);
        }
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
  /**
   * Envoie la réponse au site, qui l'enregistre dans l'espace de l'organisateur.
   * Renvoie une promesse : true = enregistrée, false = refusée ou page hors du site, null = le site n'a pas réagi dans les 15 s.
   */
  function rsvp(r) {
    var id = "evs-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);
    var done = new Promise(function (resolve) {
      if (!EMBED) return resolve(false);
      var t = setTimeout(function () { window.removeEventListener("message", on); resolve(null); }, 15000);
      function on(e) {
        var m = e.data;
        if (!m || m.id !== id) return;
        // Demande bien reçue : l'invité saisit son numéro dans la fenêtre du site, on attend le vrai résultat
        if (m.type === "ev:rsvp-pending") { clearTimeout(t); return; }
        if (m.type !== "ev:rsvp-result") return;
        clearTimeout(t);
        window.removeEventListener("message", on);
        resolve(!!m.ok);
      }
      window.addEventListener("message", on);
    });
    toParent({
      type: "ev:rsvp",
      id: id,
      rsvp: {
        name: String(r.name || "").slice(0, 200),
        attending: !!r.attending,
        guests: r.attending ? Math.max(1, Number(r.guests) || 1) : 0,
        message: String(r.message || "").slice(0, 2000),
        phone: String(r.phone || "").slice(0, 40),
      },
    });
    return done;
  }

  /* ---------- vidéos d'ouverture ---------- */
  /**
   * Charge les vidéos d'une ouverture l'une après l'autre, dans l'ordre où elles sont jouées.
   * Au moment de jouer, une vidéo pas encore prête est lue en direct (elle démarre sans attendre d'être entière)
   * et les suivantes patientent, pour lui laisser toute la connexion.
   * liste : [[video, adresse], …] ; surSource(video, adresse) à chaque vidéo prête.
   * Renvoie { prete(video) : chargée ou lancée en direct, joue(video) : idem puis lecture, source(video) : quand l'adresse est posée }
   */
  function films(liste, surSource) {
    var enDirect = null, enCours = null;
    var file = liste.map(function (x) {
      var it = { v: x[0], url: x[1], posee: false };
      it.attente = new Promise(function (r) { it.ok = r; });
      return it;
    });
    function trouve(v) { return file.filter(function (it) { return it.v === v; })[0]; }
    function pose(it, src) {
      if (it.posee) return;
      it.posee = true;
      it.v.src = src;
      if (surSource) surSource(it.v, src);
      it.ok();
    }
    function suite() {
      if (enDirect || enCours) return;
      var it = file.filter(function (x) { return !x.posee; })[0];
      if (!it) return;
      enCours = it;
      it.stop = typeof AbortController === "function" ? new AbortController() : null;
      fetch(it.url, it.stop ? { signal: it.stop.signal } : undefined)
        .then(function (q) { if (!q.ok) throw new Error("video"); return q.blob(); })
        .then(function (b) { if (!it.posee) pose(it, URL.createObjectURL(new Blob([b], { type: "video/mp4" }))); })
        .catch(function () { if (!it.libere) pose(it, it.url); })
        .then(function () { if (enCours === it) enCours = null; suite(); });
    }
    function direct(it) {
      if (it.posee) return;
      // Le chargement en cours (celui-ci ou un autre) laisse la place ; il reprendra ensuite
      if (enCours) { var c = enCours; enCours = null; c.libere = true; if (c.stop) c.stop.abort(); }
      enDirect = it;
      var v = it.v;
      var fini = function () {
        if (enDirect !== it) return;
        enDirect = null;
        v.removeEventListener("progress", avance);
        file.forEach(function (x) { x.libere = false; });
        suite();
      };
      var avance = function () {
        try { if (v.duration && v.buffered.length && v.buffered.end(v.buffered.length - 1) >= v.duration - 0.3) fini(); } catch (e) {}
      };
      v.addEventListener("progress", avance);
      v.addEventListener("ended", fini);
      v.addEventListener("error", fini);
      setTimeout(fini, 20000);
      pose(it, it.url);
    }
    function prete(v) {
      var it = trouve(v);
      if (!it || it.posee) return Promise.resolve();
      return Promise.race([it.attente, new Promise(function (r) { setTimeout(r, 400); })]).then(function () { direct(it); });
    }
    function joue(v) {
      return prete(v).then(function () {
        try { if (v.currentTime) v.currentTime = 0; } catch (e) {}
        return Promise.race([v.play(), new Promise(function (_, non) { setTimeout(function () { non(new Error("video")); }, 12000); })]);
      });
    }
    suite();
    return { prete: prete, joue: joue, source: function (v) { var it = trouve(v); return it ? it.attente : Promise.resolve(); } };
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
  var inlineTimer = null;
  // Textes et médias d'une partie de la page : valeurs enregistrées appliquées, textes modifiables sur place (studio)
  function applyInline(root) {
    var texts = root.querySelectorAll("[data-e]");
    var media = root.querySelectorAll("[data-e-src]");
    Array.prototype.forEach.call(texts, function (el) {
      var v = state.texts[el.getAttribute("data-e")];
      if (typeof v === "string") el.innerHTML = sanitize(v);
    });
    Array.prototype.forEach.call(media, function (el) {
      var v = state.media[el.getAttribute("data-e-src")];
      if (typeof v === "string" && v) setMedia(el, v);
    });
    if (EDIT) bindTexts(texts);
    return texts;
  }
  function bindTexts(texts) {
    Array.prototype.forEach.call(texts, function (el) {
      if (el.__evsBound) return;
      el.__evsBound = true;
      el.setAttribute("contenteditable", "true");
      el.setAttribute("spellcheck", "true");
      el.addEventListener("input", function () {
        state.texts[el.getAttribute("data-e")] = sanitize(el.innerHTML);
        syncField(el.getAttribute("data-e"), el);
        clearTimeout(inlineTimer);
        inlineTimer = setTimeout(persist, 250);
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
  }

  function inline() {
    if (!state) return;
    state.texts = state.texts || {};
    state.media = state.media || {};
    applyInline(document);
    if (!EDIT) return;

    injectCss();
    document.documentElement.classList.add("evs-edit");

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
      if (window.innerWidth < 900 && (document.documentElement.classList.contains("evs-has-ed") || document.documentElement.classList.contains("evs-has-ed-np") || document.documentElement.classList.contains("evs-has-panel"))) {
        chip.classList.remove("show");
        return;
      }
      if (e.target.closest && e.target.closest(".evs-panel,.evs-ed-host,.evs-fab,[data-e]")) { chip.classList.remove("show"); return; }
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

  /* ---------- panneau d'édition (présentation Loy) ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  /* ---------- couleurs nommées en français (code vestimentaire, thème…) ---------- */
  var COLOR_NAMES = [
    ["Blanc", "#FFFFFF"], ["Blanc cassé", "#F5F1E8"], ["Ivoire", "#FFFDEB"], ["Crème", "#F5E9D3"], ["Écru", "#EDE3CC"],
    ["Champagne", "#F1DDB8"], ["Beige", "#E8D5B0"], ["Sable", "#D8C3A0"], ["Nude", "#E3BC9A"], ["Taupe", "#8B7D6B"],
    ["Caramel", "#C68E50"], ["Camel", "#C19A6B"], ["Marron", "#6B4226"], ["Chocolat", "#4B2E20"], ["Terracotta", "#C4643F"],
    ["Rouille", "#A0522D"], ["Orange", "#F28C28"], ["Pêche", "#FFCBA4"], ["Corail", "#F88379"], ["Saumon", "#FA8072"],
    ["Rouge", "#D32F2F"], ["Bordeaux", "#6D1A2A"], ["Grenat", "#7B1F2E"], ["Lie-de-vin", "#722F37"], ["Prune", "#5E2750"],
    ["Aubergine", "#3D0C2C"], ["Rose poudré", "#F3CFD6"], ["Rose pâle", "#F8E1E7"], ["Rose", "#F4A6B8"], ["Vieux rose", "#C08081"],
    ["Fuchsia", "#E6007E"], ["Framboise", "#C72C48"], ["Lilas", "#C8A2C8"], ["Lavande", "#B9A7D6"], ["Mauve", "#9A6E9E"],
    ["Violet", "#6A3D9A"], ["Pourpre", "#7A1F5C"], ["Bleu ciel", "#A9D3EE"], ["Bleu pâle", "#D3E6F3"], ["Bleu poudré", "#B0C4DE"],
    ["Bleu roi", "#1D3FBB"], ["Bleu", "#2F6FD0"], ["Bleu nuit", "#14213D"], ["Bleu marine", "#1B2A4A"], ["Bleu canard", "#046A72"],
    ["Turquoise", "#30C5C0"], ["Bleu pétrole", "#1D4E5F"], ["Vert d'eau", "#B4DCC6"], ["Vert menthe", "#98D7B6"], ["Vert sauge", "#9CAF88"],
    ["Vert olive", "#708238"], ["Kaki", "#8A8455"], ["Vert émeraude", "#0F7B55"], ["Vert bouteille", "#1E4D2B"], ["Vert sapin", "#2C4A3E"], ["Rose nude", "#E5B9B0"],["Vert pomme", "#8DC63F"],
    ["Vert", "#3A8F3A"], ["Jaune pâle", "#FBF1B5"], ["Jaune", "#F5D02A"], ["Moutarde", "#D4A017"], ["Ocre", "#CC9933"],
    ["Doré", "#C9A15A"], ["Or", "#D4AF37"], ["Or champagne", "#E3C99A"], ["Or rose", "#E8B4A0"], ["Cuivre", "#B87333"],
    ["Bronze", "#8C6239"], ["Argent", "#C0C0C0"], ["Gris perle", "#DADADA"], ["Gris", "#8E8E8E"], ["Anthracite", "#3A3A3A"], ["Noir", "#111111"],
  ];
  /** Teintes proposées d'un toucher dans les champs couleur */
  var COLOR_PRESETS = ["Blanc", "Ivoire", "Beige", "Champagne", "Doré", "Rose poudré", "Vieux rose", "Corail", "Rouge", "Bordeaux", "Lilas", "Violet",
    "Bleu ciel", "Bleu roi", "Bleu marine", "Turquoise", "Vert sauge", "Vert émeraude", "Marron", "Argent", "Gris", "Noir"];
  function hexOf(v) {
    var raw = String(v || "").trim(), s = raw.replace(/^#/, "");
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.replace(/./g, "$&$&");
    if (/^[0-9a-f]{6}/i.test(s)) return "#" + s.slice(0, 6).toUpperCase();
    // Dégradé ou rgb() (ex. « radial-gradient(#f3dea6,#c09347,#8a6024) ») : la teinte du milieu
    var all = [];
    raw.replace(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi, function (h) { all.push(h); return h; });
    raw.replace(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/gi, function (m, r, g, b) { all.push("#" + [r, g, b].map(function (x) { return pad16(Number(x)); }).join("")); return m; });
    if (!all.length) return "";
    return hexOf(all[Math.floor((all.length - 1) / 2)]);
  }
  function pad16(n) { return ("0" + Math.max(0, Math.min(255, n)).toString(16)).slice(-2); }
  function labOf(hex) {
    var n = parseInt(hex.slice(1), 16);
    var c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (x) { x /= 255; return x > 0.04045 ? Math.pow((x + 0.055) / 1.055, 2.4) : x / 12.92; });
    var X = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047, Y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, Z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
    var f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; };
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  }
  var COLOR_LAB = null;
  /** Nom français le plus proche d'une couleur (« #F3CFD6 » → « Rose poudré ») */
  function colorName(v) {
    var hex = hexOf(v);
    if (!hex) return "";
    COLOR_LAB = COLOR_LAB || COLOR_NAMES.map(function (c) { return labOf(c[1]); });
    var l = labOf(hex), best = 0, bd = Infinity;
    COLOR_LAB.forEach(function (o, i) { var d = Math.pow(l[0] - o[0], 2) + Math.pow(l[1] - o[1], 2) + Math.pow(l[2] - o[2], 2); if (d < bd) { bd = d; best = i; } });
    return COLOR_NAMES[best][0];
  }
  function presetHex(name) { for (var i = 0; i < COLOR_NAMES.length; i++) if (COLOR_NAMES[i][0] === name) return COLOR_NAMES[i][1]; return ""; }
  /** Nom de couleur laissé automatique (vide, par défaut, code « #… » ou nom déduit de l'ancienne teinte) */
  function isAutoColorLabel(label, oldColor) {
    var s = String(label == null ? "" : label).trim();
    if (!s || /^nouvelle couleur$/i.test(s) || /^couleur( \d+)?$/i.test(s) || /^#?[0-9a-f]{3,8}$/i.test(s) || s === colorName(oldColor)) return true;
    // Simple nom de couleur (« Ivoire », « Or royal », « Vert sauge ») : il suit la teinte ; un nom personnalisé est gardé
    var low = " " + s.toLowerCase().replace(/[^\p{L}' -]/gu, " ") + " ";
    return s.split(/\s+/).length <= 3 && COLOR_NAMES.some(function (c) { return low.indexOf(" " + c[0].toLowerCase() + " ") >= 0; });
  }
  /** Libellé lisible : les codes « #F3CFD6 » deviennent des noms de couleur */
  function humanizeColors(s) { return String(s == null ? "" : s).replace(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi, function (h) { return colorName(h) || h; }); }

  /** Texte d'un élément de la page, retours à la ligne compris */
  function plainOf(el) {
    var c = el.cloneNode(true);
    Array.prototype.forEach.call(c.querySelectorAll("br"), function (br) { br.replaceWith("\n"); });
    return (c.textContent || "").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
  }
  function setPlain(el, v) {
    el.innerHTML = esc(v).replace(/\n/g, "<br>");
  }
  /** Rubrique de la page qui contient un élément */
  function sectionOf(el) {
    var cur = el;
    while (cur.parentElement && cur.parentElement !== document.body) {
      if (/^(SECTION|HEADER|FOOTER|ARTICLE)$/.test(cur.tagName)) return cur;
      var p = cur.parentElement;
      if (p.matches && p.matches("main,.wrap,.page,.container,.content,.deck")) return cur;
      cur = p;
    }
    return cur;
  }
  function labelOf(el) {
    var t = el.tagName, txt = plainOf(el);
    if (t === "TIME") return "Heure";
    if (t === "H1") return "Titre principal";
    if (/^H[2-6]$/.test(t)) return "Titre";
    if (t === "A") return "Texte du lien";
    if (t === "B" || t === "STRONG") return "Intitulé";
    if (t === "SMALL") return "Petit texte";
    if (t === "P" || t === "BLOCKQUOTE") return txt.length > 70 ? "Texte" : "Phrase";
    return "Texte";
  }
  var SECTION_HINTS = [
    [/programme|program|timeline|deroul|planning|agenda|horaire/, "Programme"],
    [/rsvp|repon|confirm|presence/, "Réponse des invités"],
    [/dress|tenue|vestim|couleur|palette/, "Code vestimentaire"],
    [/countdown|compte|rebours|timer/, "Compte à rebours"],
    [/galer|gallery|album|photos/, "Galerie photos"],
    [/histoire|story|rencontre/, "Notre histoire"],
    [/cadeau|gift|registry|cagnotte/, "Cadeaux"],
    [/verset|citation|quote|coran|bible|priere/, "Citation"],
    [/famil|parent/, "Les familles"],
    [/lieu|venue|location|adresse|map|itineraire|acces/, "Lieu"],
    [/contact|telephone|whatsapp/, "Contact"],
    [/footer|merci|remerci|fin$|outro|closing/, "Mot de la fin"],
    [/hero|cover|couverture|intro|ouverture|accueil|welcome|header/, "Ouverture"],
  ];
  /** Nom d'une rubrique sans grand titre : son petit titre, sinon un nom déduit de sa nature */
  function sectionName(sec) {
    var small = sec.querySelector("h4,h5,h6,legend,[class*=title],[class*=titre],[class*=eyebrow],[class*=kicker],[class*=overline],[class*=label]");
    var st = small ? plainOf(small).replace(/\s+/g, " ") : "";
    if (st && st.length <= 36 && !/^[\d\s:h.\-–]+$/i.test(st)) {
      if (st === st.toUpperCase()) st = st.charAt(0) + st.slice(1).toLowerCase();
      return snip(st, 34);
    }
    var key = ((sec.id || "") + " " + (typeof sec.className === "string" ? sec.className : "") + " " + (sec.getAttribute("aria-label") || "") + " " + (sec.getAttribute("data-sec") || "")).toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "");
    for (var i = 0; i < SECTION_HINTS.length; i++) if (SECTION_HINTS[i][0].test(key)) return SECTION_HINTS[i][1];
    var txt = plainOf(sec).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").slice(0, 400);
    if (/\b(rsvp|confirmez|repondre|serez-vous)\b/.test(txt)) return "Réponse des invités";
    if (/\b(dress code|tenue)\b/.test(txt)) return "Code vestimentaire";
    if (/\b(programme|deroulement)\b/.test(txt)) return "Programme";
    if (/\b(jours?)\b.*\b(heures?)\b.*\b(min)/.test(txt)) return "Compte à rebours";
    return "";
  }
  var snip = function (t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).trim() + "…" : t; };
  /** Rubriques du formulaire déduites de la page : un champ par texte, une ligne par photo ou vidéo */
  function autoGroups() {
    var groups = [], bySec = [];
    Array.prototype.forEach.call(document.querySelectorAll("[data-e]"), function (el) {
      var txt = plainOf(el);
      // Unités du compte à rebours : rien à modifier
      if (/^(jours?|heures?|min|sec|minutes?|secondes?)$/i.test(txt)) return;
      var sec = sectionOf(el), g = null;
      for (var i = 0; i < bySec.length; i++) if (bySec[i].sec === sec) g = bySec[i];
      if (!g) {
        // data-ev-title : nom de rubrique choisi par le modèle (ex. « L'annonce » plutôt que les prénoms du titre)
        var head = sec.querySelector("h1,h2,h3");
        var title = sec.getAttribute("data-ev-title") || (head ? snip(plainOf(head), 34) : "");
        g = { sec: sec, title: title, fields: [] };
        bySec.push(g);
      }
      g.fields.push({ el: el.getAttribute("data-e"), label: labelOf(el), area: txt.length > 60 || txt.indexOf("\n") >= 0 });
    });
    // Rubriques sans titre : nommées d'après leur contenu (programme, lieu, tenue…), sinon d'après leur premier texte
    bySec.forEach(function (g, i) {
      if (g.title) return;
      g.title = sectionName(g.sec, i, bySec.length) || (i === 0 ? "Ouverture" : g.sec.tagName === "FOOTER" || i === bySec.length - 1 ? "Mot de la fin" : "");
      if (!g.title) {
        var first = g.fields[0] && document.querySelector('[data-e="' + g.fields[0].el + '"]');
        g.title = first ? "« " + snip(plainOf(first), 30) + " »" : "Textes";
      }
    });
    // Deux rubriques au même nom : numérotées
    var seen = {};
    bySec.forEach(function (g, i) {
      seen[g.title] = (seen[g.title] || 0) + 1;
      if (seen[g.title] < 2) return;
      // Dernière rubrique qui reprend un titre (ex. les prénoms en bas de page) : c'est le mot de la fin
      if ((i === bySec.length - 1 || g.sec.tagName === "FOOTER") && !seen["Mot de la fin"]) { g.title = "Mot de la fin"; seen[g.title] = 1; }
      else if (g.title === "Ouverture") g.title = "Suite de l'ouverture";
      else g.title += " (" + seen[g.title] + ")";
    });
    bySec.forEach(function (g) { groups.push({ title: g.title, fields: g.fields }); });
    var media = document.querySelectorAll("[data-e-src]");
    if (media.length) {
      groups.push({
        title: "Photos et vidéos",
        fields: Array.prototype.map.call(media, function (m, i) {
          var isVid = m.tagName === "VIDEO" || m.tagName === "SOURCE";
          return { media: m.getAttribute("data-e-src"), label: isVid ? "Vidéo" : "Photo " + (i + 1) };
        }),
      });
    }
    return groups;
  }
  function mediaThumb(el) {
    if (el.tagName === "IMG") return '<img alt="" src="' + esc(el.getAttribute("src")) + '">';
    var v = el.tagName === "SOURCE" ? el.closest("video") : el;
    var poster = v && v.getAttribute("poster");
    return poster ? '<img alt="" src="' + esc(poster) + '">' : '<span class="evs-vid">🎬</span>';
  }
  /**
   * Panneau d'édition, même présentation que l'éditeur Loy :
   * rubriques repliables, un champ par information, photos et vidéos à remplacer.
   * groups : [{ title, fields: [ réglage { key, label, type, half, placeholder, help } | texte { el, label, area } | média { media, label } ] }]
   */
  function panel(groups, opts) {
    opts = opts || {};
    if (!EDIT || !state) return;
    state.settings = state.settings || {};
    state.texts = state.texts || {};
    state.media = state.media || {};
    injectCss();
    document.documentElement.classList.add("evs-has-panel");
    var p = document.createElement("aside");
    p.className = "evs-panel";
    p.setAttribute("aria-label", "Modifier l'invitation");
    var h = '<p class="ehint">' + esc(opts.hint || "Chaque champ modifie l'invitation en direct. Passez sur « Aperçu » pour la voir comme vos invités, puis « Sauvegarder » pour la valider.") + "</p>";
    groups.forEach(function (g, gi) {
      h += "<details" + (gi === 0 ? " open" : "") + "><summary>" + esc(g.title) + '</summary><div class="eb">';
      var row = [];
      function field(f) {
        if (f.music) return '<div class="evs-music-mount"></div>';
        if (f.media) {
          var m = document.querySelector('[data-e-src="' + f.media + '"]');
          if (!m) return "";
          var isVid = m.tagName === "VIDEO" || m.tagName === "SOURCE";
          return '<div class="media-row" data-m="' + f.media + '"><span class="evs-th">' + mediaThumb(m) + '</span><span class="media-name">' + esc(f.label) +
            '</span><button type="button" class="ebtn primary" data-pick="' + f.media + '">' + (isVid ? "Remplacer la vidéo" : "Remplacer") + "</button></div>";
        }
        if (f.el) {
          var el = document.querySelector('[data-e="' + f.el + '"]');
          if (!el) return "";
          var v = plainOf(el);
          var input = f.area ? '<textarea data-t="' + f.el + '">' + esc(v) + "</textarea>" : '<input type="text" data-t="' + f.el + '" value="' + esc(v) + '">';
          return '<label class="ef"><span>' + esc(f.label) + "</span>" + input + "</label>";
        }
        var sv = state.settings[f.key];
        var inp = f.type === "area"
          ? '<textarea data-k="' + f.key + '" placeholder="' + esc(f.placeholder || "") + '">' + esc(sv) + "</textarea>"
          : '<input data-k="' + f.key + '" type="' + (f.type || "text") + '" value="' + esc(sv) + '" placeholder="' + esc(f.placeholder || "") + '"' + (f.type === "tel" ? ' inputmode="tel"' : "") + ">";
        return '<label class="ef"><span>' + esc(f.label) + "</span>" + inp + (f.help ? '<small class="ehint" style="margin:0">' + esc(f.help) + "</small>" : "") + "</label>";
      }
      g.fields.forEach(function (f) {
        if (f.half) { row.push(field(f)); if (row.length === 2) { h += '<div class="row2">' + row.join("") + "</div>"; row = []; } }
        else { if (row.length) { h += row.join(""); row = []; } h += field(f); }
      });
      if (row.length) h += row.join("");
      h += "</div></details>";
    });
    h += '<button type="button" class="reset">Revenir au modèle d\'origine</button>';
    p.innerHTML = h;
    document.body.appendChild(p);
    Array.prototype.forEach.call(p.querySelectorAll(".evs-music-mount"), function (box) {
      musicEditor(box, function () { return state.music; }, function (m) { state.music = m; persist(); });
    });

    var timer = null;
    p.addEventListener("input", function (e) {
      var t = e.target;
      var k = t.getAttribute && t.getAttribute("data-k");
      var id = t.getAttribute && t.getAttribute("data-t");
      if (k) {
        state.settings[k] = t.value;
        clearTimeout(timer);
        timer = setTimeout(function () { persist(); if (opts.onChange) opts.onChange(k); }, 200);
      } else if (id) {
        var el = document.querySelector('[data-e="' + id + '"]');
        if (!el) return;
        setPlain(el, t.value);
        state.texts[id] = sanitize(el.innerHTML);
        clearTimeout(timer);
        timer = setTimeout(persist, 250);
      }
    });
    // Le champ choisi est montré sur l'invitation (ordinateur)
    p.addEventListener("focusin", function (e) {
      var id = e.target.getAttribute && e.target.getAttribute("data-t");
      if (!id || window.innerWidth < 900) return;
      var el = document.querySelector('[data-e="' + id + '"]');
      if (!el || !el.getClientRects().length) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.remove("evs-flash"); void el.offsetWidth; el.classList.add("evs-flash");
    });
    p.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-pick]");
      if (!b) return;
      var id = b.getAttribute("data-pick");
      var m = document.querySelector('[data-e-src="' + id + '"]');
      if (!m) return;
      var isVid = m.tagName === "VIDEO" || m.tagName === "SOURCE";
      pickFile(isVid ? "video/*" : "image/*", isVid ? "video" : "image").then(function (url) {
        state.media[id] = url;
        setMedia(m, url);
        persist();
        var th = p.querySelector('[data-m="' + id + '"] .evs-th');
        if (th) th.innerHTML = isVid ? '<span class="evs-vid">🎬</span>' : '<img alt="" src="' + esc(url) + '">';
        toast(isVid ? "Vidéo remplacée" : "Photo remplacée");
      }, function () { });
    });
    p.querySelector(".reset").addEventListener("click", function () {
      if (!confirm("Effacer toutes vos modifications et revenir au modèle d'origine ?")) return;
      try { localStorage.removeItem(draftKey()); } catch (e) { }
      state = null;
      location.reload();
    });
    panelEl = p;
  }
  var panelEl = null;
  /** Texte modifié directement sur la page : le champ du panneau suit */
  function syncField(id, el) {
    if (!panelEl) return;
    var f = panelEl.querySelector('[data-t="' + id + '"]');
    if (f && document.activeElement !== f) f.value = plainOf(el);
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
  var isUrl = function (v) { return /^https?:\/\//i.test(String(v || "").trim()); };
  /** Lien d'itinéraire : le lien Google Maps collé s'il y en a un, sinon une recherche sur l'adresse */
  function mapsHref(link, query) {
    link = String(link || "").trim();
    if (isUrl(link)) return link;
    var q = String(query || link || "").trim();
    return q ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q) : "";
  }
  function mapsUrl() {
    var s = (state && state.settings) || {};
    return mapsHref(s.mapsLink, s.maps);
  }
  /** Lien Google Maps collé pour un lieu précis (setupStatic, option places) */
  function placeLink(key) {
    var l = (((state && state.settings) || {}).links || {})[key];
    return isUrl(l) ? String(l).trim() : "";
  }
  function applyMaps() {
    var url = mapsUrl();
    if (!url) return;
    var s = (state && state.settings) || {};
    Array.prototype.forEach.call(document.querySelectorAll('a[href*="google.com/maps"],a[href*="maps.app.goo.gl"],a[href*="goo.gl/maps"],a[data-maps]'), function (a) {
      a.setAttribute("href", url);
      a.setAttribute("data-maps", "1");
    });
    // Waze suit la même destination (adresse, ou le lien Google Maps collé)
    Array.prototype.forEach.call(document.querySelectorAll('a[href*="waze.com"],a[data-waze]'), function (a) {
      a.setAttribute("href", isUrl(s.mapsLink) || !s.maps ? url : "https://waze.com/ul?q=" + encodeURIComponent(String(s.maps).trim()) + "&navigate=yes");
      a.setAttribute("data-waze", "1");
    });
  }
  var MAPS_HELP = "Dans Google Maps : ouvrez le lieu, touchez « Partager », puis « Copier le lien » et collez-le ici. Vos invités arrivent pile au bon endroit.";
  /** Champ « Lien Google Maps » prêt à l'emploi pour les éditeurs des modèles */
  function mapsLinkField(get, set, label, extra) {
    var f = { type: "url", label: label || "Lien Google Maps (recommandé)", placeholder: "https://maps.app.goo.gl/…", help: MAPS_HELP, get: get, set: set };
    Object.keys(extra || {}).forEach(function (k) { f[k] = extra[k]; });
    return f;
  }
  /**
   * Rubrique « Itinéraires » : un lien Google Maps par cérémonie présente dans l'invitation
   * (Henné, mariage religieux, église, réception…), chacun nommé d'après sa cérémonie.
   * items() → éléments actuels ; nameOf(it) → nom de la cérémonie ; key → propriété du lien dans l'élément.
   */
  function mapsCard(items, nameOf, key, placeOf) {
    return {
      title: "Itinéraires (Google Maps)",
      lead: "Un lien par cérémonie : chaque bouton « Itinéraire » de l'invitation mène au bon lieu.",
      fields: function () {
        // Éléments sans lieu (ex. simples messages d'une conversation) : pas de lien à proposer
        var list = (items() || []).filter(function (it) { return !placeOf || placeOf(it) || nameOf(it); });
        return list.map(function (it, i) {
          var place = placeOf ? placeOf(it) : "";
          return mapsLinkField(function () { return it[key] || ""; }, function (v) { it[key] = v; },
            (nameOf(it) || "Lieu " + (i + 1)) + (place ? " · " + place : ""), { help: i === list.length - 1 ? MAPS_HELP : "" });
        });
      },
    };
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
          location: (opts.location ? opts.location(st) : "") || (st.settings && st.settings.maps) || "",
        };
      },
    });
    // Listes répétées (programme…) : lues dans la page puis pilotées par l'état
    var lists = (opts.lists || []).map(function (L) { var d = domList(L); return d ? { cfg: L, dom: d } : null; }).filter(Boolean);
    // Listes dessinées par le script du modèle (programme, souvenirs, lieux…) : valeurs d'origine dans opts.dataLists,
    // le modèle les lit avec EVS.items(nom) et se redessine avec EVS.onChange
    var dataLists = opts.dataLists || [];
    state.lists = state.lists || {};
    dataLists.forEach(function (L) { if (!Array.isArray(state.lists[L.name])) state.lists[L.name] = clone(L.items || []); });
    // Noms (ex. les parents) : repérés dans la page d'origine, partout où ils apparaissent, même au milieu d'une phrase
    state.names = state.names || {};
    var nameTargets = (opts.names || []).map(function (n) {
      return { n: n, ids: Array.prototype.filter.call(document.querySelectorAll("[data-e]"), function (el) { return plainOf(el).indexOf(n.text) >= 0; }).map(function (el) { return el.getAttribute("data-e"); }) };
    }).filter(function (t) { return t.ids.length || t.n.always; });
    inline();
    // Palettes (dress code…) : après inline(), pour reprendre les noms déjà personnalisés
    var pals = (opts.palettes || []).map(function (p) { return palette(p); }).filter(Boolean);
    applyDates();
    applyMaps();
    // Carte statique (opts.noAudio) : ni lecteur ni étape « Audio »
    if (!opts.noAudio) musicPlayer(function () { return state.music; });
    if (EDIT) {
      if (opts.editCss) window.EVS.editCss(opts.editCss);
      var saveT = null;
      var redrawT = null;
      var onChange = function (kind) {
        if (kind === "settings") settingsChanged();
        if (kind === "list" || kind === "structure") { lists.forEach(function (l) { l.dom.draw(); }); pals.forEach(function (p) { p.draw(); }); }
        clearTimeout(redrawT);
        redrawT = setTimeout(function () { changeListeners.forEach(function (fn) { try { fn(kind); } catch (e) { } }); }, 120);
        clearTimeout(saveT); saveT = setTimeout(persist, 200);
      };
      // Champ lié à un ou plusieurs textes de la page (ex. les noms des parents, présents à plusieurs endroits)
      var textField = function (ids, label, area) {
        ids = [].concat(ids);
        var first = document.querySelector('[data-e="' + ids[0] + '"]');
        var txt = first ? plainOf(first) : "";
        return {
          type: area || txt.length > 60 || txt.indexOf("\n") >= 0 ? "area" : "text", label: label,
          get: function () { var el = document.querySelector('[data-e="' + ids[0] + '"]'); return el ? plainOf(el) : ""; },
          set: function (v) { ids.forEach(function (id) { var el = document.querySelector('[data-e="' + id + '"]'); if (!el) return; setPlain(el, v); state.texts[id] = sanitize(el.innerHTML); }); },
        };
      };
      // L'essentiel : les noms (tous les endroits où ils apparaissent) et le titre principal
      var used = {};
      var essentials = [];
      nameTargets.forEach(function (t) {
        var key = t.n.label;
        t.ids.forEach(function (id) { var el = document.querySelector('[data-e="' + id + '"]'); if (el && plainOf(el) === (state.names[key] || t.n.text)) used[id] = 1; });
        essentials.push({
          type: "text", label: t.n.label,
          get: function () { return state.names[key] || t.n.text; },
          set: function (v) {
            var old = state.names[key] || t.n.text;
            if (!v.trim()) return;
            t.ids.forEach(function (id) {
              var el = document.querySelector('[data-e="' + id + '"]');
              if (!el) return;
              setPlain(el, swapName(plainOf(el), old, v));
              state.texts[id] = sanitize(el.innerHTML);
            });
            // …et dans les listes dessinées par le modèle (ex. « Gabriel reçoit le sacrement… »)
            dataLists.forEach(function (L) {
              (state.lists[L.name] || []).forEach(function (it) {
                Object.keys(it).forEach(function (k) { if (typeof it[k] === "string") it[k] = swapName(it[k], old, v); });
              });
            });
            state.names[key] = v;
          },
        });
      });
      // Textes faits uniquement de prénoms déjà dans « L'essentiel » (ex. « Carine & Paul », « Paul & Marie Sarr ») :
      // ils suivent les prénoms saisis, on ne les propose pas une seconde fois dans « Textes »
      var nameVals = nameTargets.map(function (t) { return String(state.names[t.n.label] || t.n.text); }).filter(Boolean)
        .sort(function (a, b) { return b.length - a.length; });
      if (nameVals.length) nameTargets.forEach(function (t) {
        t.ids.forEach(function (id) {
          var el = document.querySelector('[data-e="' + id + '"]');
          if (!el || used[id]) return;
          var rest = plainOf(el);
          nameVals.forEach(function (v) { rest = rest.split(v).join(" "); });
          if (!rest.replace(/[\s&,.·’'\-–—+]|\bet\b/gi, "")) used[id] = 1;
        });
      });
      Array.prototype.forEach.call(document.querySelectorAll("h1[data-e]"), function (el) { var id = el.getAttribute("data-e"); if (used[id]) return; used[id] = 1; essentials.push(textField(id, "Titre principal")); });
      // Textes : une carte repliable par rubrique de la page
      var textGroups = autoGroups().filter(function (g) { return g.fields.some(function (x) { return x.el; }); }).map(function (g, gi) {
        return { title: g.title, fold: true, fields: g.fields.filter(function (x) { return x.el && !used[x.el]; }).map(function (x) { return textField(x.el, x.label, x.area); }) };
      }).filter(function (g) { return g.fields.length; });
      var mediaFields = Array.prototype.map.call(document.querySelectorAll("[data-e-src]"), function (m, i) {
        var id = m.getAttribute("data-e-src"), vid = m.tagName === "VIDEO" || m.tagName === "SOURCE";
        var v = m.tagName === "SOURCE" ? m.closest("video") : m;
        return { type: "media", kind: vid ? "video" : "image", label: m.getAttribute("data-label") || (vid ? "Vidéo de l'invitation" : "Photo " + (i + 1)),
          poster: function () { return state.media[id] ? "" : v && v.getAttribute("poster"); },
          get: function () { return state.media[id] || m.getAttribute("src") || m.getAttribute("data-src") || ""; },
          set: function (url) { if (!url) return; state.media[id] = url; setMedia(m, url); } };
      });
      // Listes dessinées par le modèle, rangées dans l'étape demandée (programme par défaut)
      var dataGroups = function (step) {
        return dataLists.filter(function (L) { return (L.step || "programme") === step; }).map(function (L) {
          return { title: L.title || "", fold: !!L.fold, fields: [{ type: "list", label: L.label || "", itemLabel: L.itemLabel || "élément", addLabel: L.addLabel || "un élément", min: L.min, max: L.max,
            get: function () { return state.lists[L.name]; }, set: function (arr) { state.lists[L.name] = arr; },
            summary: function (it, i) { return L.summary ? L.summary(it, i) : ""; },
            newItem: function () { return L.newItem ? L.newItem() : {}; },
            fields: L.fields }] };
        });
      };
      var placeFields = [
        { type: "date", label: "Date", half: true, get: function () { return state.settings.date; }, set: function (v) { state.settings.date = v; }, kind: "settings" },
        { type: "time", label: "Heure", half: true, get: function () { return state.settings.time; }, set: function (v) { state.settings.time = v; }, kind: "settings" },
      ];
      if (opts.mapsField !== false) {
        placeFields.push({ type: "text", label: "Adresse du lieu", placeholder: "Ex. Cité Keur Gorgui, Dakar", get: function () { return state.settings.maps; }, set: function (v) { state.settings.maps = v; }, kind: "settings" });
        placeFields.push(mapsLinkField(function () { return state.settings.mapsLink; }, function (v) { state.settings.mapsLink = v; }, null, { kind: "settings" }));
      }
      // Plusieurs lieux (cérémonie, réception…) : un lien Google Maps par lieu
      var placeLinks = (opts.places || []).map(function (p) {
        return mapsLinkField(function () { return (state.settings.links || {})[p.key] || ""; },
          function (v) { state.settings.links = state.settings.links || {}; state.settings.links[p.key] = v; },
          "Lien Google Maps · " + p.label, { kind: "settings", help: "" });
      });
      if (placeLinks.length) placeLinks[placeLinks.length - 1].help = MAPS_HELP;
      // Lieux tenus dans une liste du modèle (ex. étapes du programme) : un lien par lieu, nommé, dans « L'essentiel »
      var mc = opts.mapsCard;
      var mapsCardGroup = mc ? [mapsCard(function () { return state.lists[mc.list]; }, function (it) { return it[mc.name]; }, mc.key || "maps", function (it) { return mc.place ? it[mc.place] : ""; })] : [];
      editor([
        { title: "L'essentiel", lead: "Les informations principales de votre invitation.", groups: (opts.noDate ? [] : [
          { title: opts.mapsField === false ? "Date et heure" : "Date et lieu", fields: placeFields },
        ]).concat(placeLinks.length ? [{ title: "Itinéraires (Google Maps)", fields: placeLinks }] : []).concat([
          { title: "Noms et titre", fields: essentials.concat(opts.essentials || []) },
        ]).concat(dataGroups("essentiel")).concat(mapsCardGroup) },
        { title: "Textes", lead: "Touchez une rubrique pour modifier ses textes.", groups: pals.map(function (p) { return p.group(); }).concat(textGroups).concat(dataGroups("textes")) },
        { title: "Programme", lead: "Ajoutez, retirez ou réordonnez les moments de la journée.", scroll: opts.programmeScroll || (lists[0] && lists[0].cfg.container), groups: dataGroups("programme").concat(lists.map(function (l) {
          var L = l.cfg;
          return { title: "", fields: [{ type: "list", label: "", itemLabel: L.itemLabel || "moment", addLabel: L.addLabel || "un moment",
            get: function () { return state.lists[L.name]; }, set: function (arr) { state.lists[L.name] = arr; },
            summary: function (it) { return [it.time, it.title].filter(Boolean).join(" · "); },
            newItem: function () { var o = {}; L.fields.forEach(function (x) { o[x.key] = x.type === "time" ? "12:00" : ""; }); o.title = "Nouveau moment"; if (L.flag) o[L.flag.key] = false; return o; },
            fields: L.fields.map(function (x) { return { key: x.key, type: x.type === "time" ? "time" : x.area ? "area" : "text", label: x.label, half: x.type === "time" }; })
              .concat(L.flag ? [{ key: L.flag.key, type: "toggle", label: L.flag.label }] : []) }] };
        })) },
        { title: "Photos & vidéos", lead: "Remplacez les photos et la vidéo par les vôtres.", groups: [{ title: "", fields: mediaFields }].concat(dataGroups("photos")) },
        { title: "Audio", lead: "Choisissez un audio et la partie jouée en boucle.", groups: opts.noAudio ? [] : [{ title: "", fields: [{ type: "music", get: function () { return state.music; }, set: function (m) { state.music = m; } }] }] },
      ], { onChange: onChange });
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
  /** Remplace un nom en mot entier seulement (pendant la frappe, « M » ne doit pas toucher « Marie ») */
  function swapName(text, old, v) {
    var e = String(old).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // « de Mamadou » → « d’Aïcha », « d’Aïcha » → « de Mamadou » (idem que / qu’)
    var voy = /^[aeiouyàâäéèêëîïôöùûüœæ]/i.test(String(v).trim());
    var art = function (a) {
      if (!a) return "";
      var up = a.charAt(0) === a.charAt(0).toUpperCase();
      var q = /^qu/i.test(a), apo = /[’']$/.test(a) ? a.slice(-1) : "’";
      var r = voy ? (q ? "qu" + apo : "d" + apo) : (q ? "que " : "de ");
      return up ? r.charAt(0).toUpperCase() + r.slice(1) : r;
    };
    try {
      return String(text).replace(new RegExp("(^|[^\\p{L}\\p{N}])((?:de |qu?e |d[’']|qu[’'])?)" + e + "(?![\\p{L}\\p{N}])", "giu"), function (a, pre, a2) {
        // Le prénom lui-même doit correspondre à la casse près
        if (a.slice(pre.length + a2.length) !== String(old)) return a;
        return pre + art(a2) + v;
      });
    }
    catch (x) { return String(text).split(old).join(v); }
  }
  var changeListeners = [];
  /** Nom saisi dans « L'essentiel » (setupStatic, option names) */
  function nameOf(label, fallback) { return (state && state.names && state.names[label]) || fallback; }

  /* ---------- audio : banque Evenium ou son importé, partie de l'audio choisie ---------- */
  var fmtT = function (sec) { sec = Math.max(0, Math.round(Number(sec) || 0)); return Math.floor(sec / 60) + ":" + pad(sec % 60); };
  function cleanAudioUrl(u) { return String(u || "").replace(/#t=[^#]*$/i, ""); }
  function mediaFragUrl(u, st, en) {
    var base = cleanAudioUrl(u);
    if (!base) return "";
    st = Math.max(0, Number(st) || 0);
    en = Number(en) || 0;
    if (st <= 0 && !(en > 0)) return base;
    return base + "#t=" + (Math.round(st * 10) / 10) + (en > st ? "," + (Math.round(en * 10) / 10) : "");
  }
  /** Lit seulement l'extrait [start, end] (en secondes, end 0 = jusqu'à la fin), en boucle, sans jamais démarrer à 0:00 */
  function segment(audio, get) {
    audio.loop = true;
    var segMuted = false;
    var range = function () {
      var m = get() || {};
      var st = Math.max(0, Number(m.start) || 0);
      var en = Number(m.end) || 0;
      if (isFinite(audio.duration) && audio.duration > 1 && st >= audio.duration) {
        st = Math.max(0, audio.duration - 1);
      }
      return { st: st, en: en > st ? en : 0 };
    };
    var outside = function () {
      var r = range();
      return (r.st > 0.25 && audio.currentTime < r.st - 0.3) || (r.en > r.st && audio.currentTime >= r.en);
    };
    var unmuteIfReady = function () {
      if (!segMuted) return;
      var r = range();
      if (r.st <= 0.25 || audio.currentTime >= r.st - 0.5) {
        segMuted = false;
        audio.muted = false;
      }
    };
    var seekToStart = function () {
      var r = range();
      if (r.st <= 0 && !r.en) {
        unmuteIfReady();
        return;
      }
      // Évite toute fuite sonore à 0:00 le temps que Safari/Chrome se positionne sur r.st
      if (r.st > 0.25 && audio.currentTime < r.st - 0.3 && !audio.muted) {
        segMuted = true;
        audio.muted = true;
      }
      try {
        if (audio.readyState >= 1) {
          var target = r.st;
          if (isFinite(audio.duration) && audio.duration > 0.5) {
            target = Math.min(target, Math.max(0, audio.duration - 0.5));
          }
          audio.currentTime = target;
        }
      } catch (e) { }
      unmuteIfReady();
    };
    var enforce = function () {
      if (outside()) seekToStart();
      else unmuteIfReady();
    };
    audio.__evSyncSegment = function () {
      seekToStart();
    };
    ["loadedmetadata", "durationchange", "loadeddata", "canplay", "canplaythrough", "progress", "play", "playing", "seeked"].forEach(function (t) {
      audio.addEventListener(t, enforce);
    });
    audio.addEventListener("timeupdate", function () {
      if (!audio.paused) enforce();
    });
    if (audio.readyState >= 1) enforce();
  }
  var library = null;
  function loadLibrary() {
    if (library) return Promise.resolve(library);
    return fetch("/api/music-library").then(function (r) { return r.json(); }).then(function (j) { library = j.tracks || []; return library; }).catch(function () { library = []; return library; });
  }
  var MUSIC_CSS =
    ".evs-music{display:grid;gap:12px;min-width:0;max-width:100%}" +
    ".evs-music>*{min-width:0;max-width:100%}" +
    ".evs-music .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}" +
    ".evs-music .eb2{border:1px solid #DCCFC3;background:#fff;border-radius:999px;min-height:38px;padding:0 14px;font-weight:600;font-size:13.5px;line-height:1;color:#33261F;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;white-space:nowrap}" +
    ".evs-music .eb2.primary{background:#7d5f27;color:#fff;border-color:#7d5f27}.evs-music .eb2.danger{color:#9a2b2b;border-color:#ead0d0}" +
    ".evs-music .hint{font-size:12.5px;color:#6B5A50;margin:0;line-height:1.45}" +
    /* Lecteur audio ajustable façon onde sonore */
    ".evs-player{background:linear-gradient(160deg,#24170e 0%,#140d07 100%);color:#fbf3e4;border-radius:16px;padding:14px;display:grid;gap:12px;border:1px solid rgba(212,175,55,.35);box-shadow:0 12px 28px -14px rgba(0,0,0,.6);min-width:0;max-width:100%}" +
    ".evs-phead{display:flex;align-items:center;gap:10px;min-width:0}" +
    ".evs-pplay{width:42px;height:42px;border-radius:50%;border:0;flex:none;display:inline-flex;align-items:center;justify-content:center;font-size:16px;cursor:pointer;color:#170f09;background:linear-gradient(135deg,#f3dfaa,#c9a04e);box-shadow:0 6px 16px -6px rgba(212,175,55,.6)}" +
    ".evs-pmeta{flex:1;min-width:0;display:grid;gap:2px}" +
    ".evs-ptitle{font-weight:700;font-size:14px;color:#fbf3e4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".evs-pbadge{font-size:12px;color:#e7c97f;font-variant-numeric:tabular-nums}" +
    ".evs-wave{position:relative;height:68px;border-radius:12px;background:rgba(255,248,235,.06);border:1px solid rgba(255,248,235,.1);overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:none}" +
    ".evs-bars{position:absolute;inset:10px 8px;display:flex;align-items:center;justify-content:space-between;gap:2px;pointer-events:none}" +
    ".evs-bars i{display:block;flex:1;border-radius:999px;background:rgba(255,248,235,.22);transition:background .12s}" +
    ".evs-bars i.in{background:linear-gradient(180deg,#f5dfaa,#c9a04e)}" +
    ".evs-sel{position:absolute;top:0;bottom:0;background:rgba(212,175,55,.16);border-top:2px solid #e7c97f;border-bottom:2px solid #e7c97f;cursor:grab;touch-action:none}" +
    ".evs-sel:active{cursor:grabbing}" +
    ".evs-h{position:absolute;top:0;bottom:0;width:28px;display:flex;align-items:center;justify-content:center;cursor:ew-resize;touch-action:none;z-index:3}" +
    ".evs-h.l{left:-14px}.evs-h.r{right:-14px}" +
    ".evs-h span{width:12px;height:38px;border-radius:6px;background:linear-gradient(180deg,#fff6dc,#d4af57);box-shadow:0 2px 8px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center}" +
    ".evs-h span::after{content:'';width:2px;height:14px;border-radius:2px;background:#3a2614}" +
    ".evs-head{position:absolute;top:4px;bottom:4px;width:2px;background:#ffffff;box-shadow:0 0 8px rgba(255,255,255,.9);border-radius:2px;pointer-events:none;z-index:2;display:none}" +
    ".evs-head.on{display:block}" +
    ".evs-ptimes{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;color:rgba(251,243,228,.7);font-variant-numeric:tabular-nums}" +
    ".evs-ptimes strong{color:#f5dfaa;font-weight:700}" +
    ".evs-pctrl{display:grid;grid-template-columns:1fr 1fr;gap:8px}" +
    ".evs-pbox{display:flex;align-items:center;justify-content:space-between;gap:4px;background:rgba(255,248,235,.07);border:1px solid rgba(255,248,235,.14);border-radius:10px;padding:6px 8px;font-size:12px}" +
    ".evs-pbox>span{color:rgba(251,243,228,.72);font-weight:600}" +
    ".evs-pbox .nudge{display:inline-flex;align-items:center;gap:4px}" +
    ".evs-pbox button{width:26px;height:26px;border-radius:7px;border:1px solid rgba(255,248,235,.22);background:rgba(255,248,235,.1);color:#fbf3e4;font-weight:700;font-size:14px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}" +
    ".evs-pbox button:active{background:#c9a04e;color:#170f09}" +
    ".evs-pbox strong{min-width:36px;text-align:center;color:#f5dfaa;font-variant-numeric:tabular-nums;font-size:12.5px}" +
    /* Banque de sons lisible sur tous les écrans (bouton Choisir toujours visible) */
    ".evs-music .lib{display:grid;gap:6px;max-height:310px;overflow-y:auto;overflow-x:hidden;border:1px solid #E5D9CC;border-radius:14px;padding:10px;background:#fff;min-width:0;max-width:100%}" +
    ".evs-music .lib input{width:100%;min-width:0;border:1px solid #DCCFC3;border-radius:10px;padding:9px 12px;font-size:15px}" +
    ".evs-music .tr{display:flex;align-items:center;gap:8px;padding:7px 6px;border-radius:12px;min-width:0;max-width:100%;border:1px solid transparent}.evs-music .tr:hover{background:#FAF7F3}" +
    ".evs-music .tr.active{background:#FAF4EA;border-color:#DEC594}" +
    ".evs-music .tr .tplay{width:34px;height:34px;min-height:34px;padding:0;border-radius:50%;flex:none;font-size:13px}" +
    ".evs-music .tr .tname{flex:1 1 0;min-width:0;font-size:13.5px;font-weight:500;color:#221812;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}" +
    ".evs-music .tr .tpick{flex:none;min-height:34px;padding:0 12px;font-size:12.5px;border-radius:999px}" +
    ".evs-mbtn{position:fixed;z-index:2147482900;left:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px));width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.5);background:rgba(34,24,18,.72);color:#fff;display:none;align-items:center;justify-content:center;font-size:18px;cursor:pointer;backdrop-filter:blur(6px)}" +
    ".evs-mbtn.show{display:flex}.evs-mbtn.off{opacity:.55}";
  function musicCss() {
    if (document.getElementById("evs-music-css")) return;
    var st = document.createElement("style"); st.id = "evs-music-css"; st.textContent = MUSIC_CSS;
    (document.head || document.documentElement).appendChild(st);
  }
  /** Profil d'onde sonore harmonieux (40 barres) généré depuis le nom du morceau */
  var WAVE_COUNT = 40;
  function waveHeights(seedStr) {
    var seed = 17;
    for (var i = 0; i < seedStr.length; i++) seed = (seed * 31 + seedStr.charCodeAt(i)) % 9973;
    var out = [];
    for (var j = 0; j < WAVE_COUNT; j++) {
      seed = (seed * 16807) % 2147483647;
      var env = 0.45 + 0.55 * Math.sin(((j + 1) / (WAVE_COUNT + 1)) * Math.PI);
      var h = Math.round((24 + ((seed % 64) * env)));
      out.push(Math.max(18, Math.min(96, h)));
    }
    return out;
  }
  /**
   * Bloc « Audio » monté dans container :
   * Banque de sons + import direct + lecteur d'onde sonore ajustable (poignées Début/Fin, boutons -1s/+1s, glissement).
   */
  function musicEditor(container, get, set) {
    musicCss();
    var preview = new Audio();
    preview.preload = "auto";
    var previewRange = null;
    segment(preview, function () { return previewRange || get() || {}; });
    var duration = 0, showLib = false, query = "", previewing = null, dragging = null, rafHead = null;
    var cur = function () { return get() || {}; };
    function totalSec() {
      var m = cur();
      return Math.max(duration || 0, Number(m.end) || 0, (Number(m.start) || 0) + 5, 30);
    }
    function updateHead() {
      var head = container.querySelector(".evs-head");
      if (!head) return;
      if (preview.paused || previewing) {
        head.classList.remove("on");
        return;
      }
      var tot = totalSec();
      var pct = Math.max(0, Math.min(100, (preview.currentTime / tot) * 100));
      head.style.left = pct.toFixed(2) + "%";
      head.classList.add("on");
      rafHead = requestAnimationFrame(updateHead);
    }
    function syncDurationDisplay() {
      if (!isFinite(preview.duration) || preview.duration <= 0) return;
      duration = preview.duration;
      if (dragging) return;
      var m = cur();
      if (!m.url) return;
      var tot = totalSec();
      var st = Math.max(0, Number(m.start) || 0);
      var en = Number(m.end) || 0;
      paintWave(st, en, tot);
      var totEl = container.querySelector(".evs-tot");
      if (totEl) totEl.textContent = fmtT(duration);
    }
    preview.addEventListener("loadedmetadata", syncDurationDisplay);
    preview.addEventListener("durationchange", syncDurationDisplay);
    preview.addEventListener("play", function () {
      if (rafHead) cancelAnimationFrame(rafHead);
      rafHead = requestAnimationFrame(updateHead);
      if (!previewing) updatePlayBtn();
    });
    preview.addEventListener("pause", function () {
      if (rafHead) { cancelAnimationFrame(rafHead); rafHead = null; }
      updateHead();
      if (previewing) render(); else updatePlayBtn();
    });
    function updatePlayBtn() {
      var pb = container.querySelector(".evs-pplay");
      if (pb) pb.textContent = !preview.paused && !previewing ? "❚❚" : "▶";
    }
    function setSrc() {
      var m = cur();
      var clean = cleanAudioUrl(m.url);
      if (clean && cleanAudioUrl(preview.getAttribute("src")) !== clean) {
        duration = 0;
        preview.src = mediaFragUrl(clean, m.start, m.end);
        preview.load();
      }
      if (!clean) {
        preview.pause();
        preview.removeAttribute("src");
      }
    }
    function paintWave(st, en, tot) {
      var effEnd = en > st ? Math.min(en, tot) : tot;
      var p1 = Math.max(0, Math.min(100, (st / tot) * 100));
      var p2 = Math.max(p1 + 2, Math.min(100, (effEnd / tot) * 100));
      var sel = container.querySelector(".evs-sel");
      if (sel) {
        sel.style.left = p1.toFixed(2) + "%";
        sel.style.width = (p2 - p1).toFixed(2) + "%";
      }
      var bars = container.querySelectorAll(".evs-bars i");
      for (var i = 0; i < bars.length; i++) {
        var bp = ((i + 0.5) / bars.length) * 100;
        bars[i].classList.toggle("in", bp >= p1 && bp <= p2);
      }
      var badge = container.querySelector(".evs-pbadge");
      if (badge) {
        var spanSec = Math.max(1, Math.round(effEnd - st));
        badge.textContent = fmtT(st) + " – " + (en ? fmtT(effEnd) : "fin") + " · " + spanSec + " s";
      }
      var stVal = container.querySelector(".evs-stval");
      if (stVal) stVal.textContent = fmtT(st);
      var enVal = container.querySelector(".evs-enval");
      if (enVal) enVal.textContent = en ? fmtT(effEnd) : "fin";
    }
    function commitRange(st, en) {
      var m = cur();
      if (!m.url) return;
      var tot = totalSec();
      var minSpan = Math.min(5, Math.max(2, Math.round(tot * 0.05)));
      st = Math.max(0, Math.min(Math.round(st), Math.max(0, Math.round(tot - minSpan))));
      if (en > 0) {
        en = Math.max(st + minSpan, Math.min(Math.round(tot), Math.round(en)));
        if (duration && en >= duration - 1) en = 0;
      } else {
        en = 0;
      }
      set({ url: cleanAudioUrl(m.url), name: m.name, start: st, end: en });
      paintWave(st, en, tot);
      if (preview.__evSyncSegment && !previewing) preview.__evSyncSegment();
    }
    function render() {
      var m = cur(), h = '<div class="evs-music">';
      if (m.url) {
        var tot = totalSec();
        var st = Math.max(0, Number(m.start) || 0);
        var en = Number(m.end) || 0;
        var effEnd = en > st ? Math.min(en, tot) : tot;
        var p1 = Math.max(0, Math.min(100, (st / tot) * 100));
        var p2 = Math.max(p1 + 2, Math.min(100, (effEnd / tot) * 100));
        var spanSec = Math.max(1, Math.round(effEnd - st));
        var hs = waveHeights(m.name || m.url);
        var barsHtml = hs.map(function (bh, idx) {
          var bp = ((idx + 0.5) / hs.length) * 100;
          return '<i class="' + (bp >= p1 && bp <= p2 ? "in" : "") + '" style="height:' + bh + '%"></i>';
        }).join("");

        h += '<div class="evs-player">' +
          '<div class="evs-phead">' +
            '<button type="button" class="evs-pplay" data-a="play" aria-label="Lire ou mettre en pause">' + (!preview.paused && !previewing ? "❚❚" : "▶") + '</button>' +
            '<div class="evs-pmeta">' +
              '<span class="evs-ptitle">♪ ' + esc(m.name || "Mon audio") + '</span>' +
              '<span class="evs-pbadge">' + fmtT(st) + ' – ' + (en ? fmtT(effEnd) : "fin") + ' · ' + spanSec + ' s</span>' +
            '</div>' +
          '</div>' +
          '<div class="evs-wave" data-wave="1">' +
            '<div class="evs-bars">' + barsHtml + '</div>' +
            '<div class="evs-head' + (!preview.paused && !previewing ? " on" : "") + '"></div>' +
            '<div class="evs-sel" data-drag="move" style="left:' + p1.toFixed(2) + '%;width:' + (p2 - p1).toFixed(2) + '%">' +
              '<div class="evs-h l" data-drag="start" title="Ajuster le début"><span></span></div>' +
              '<div class="evs-h r" data-drag="end" title="Ajuster la fin"><span></span></div>' +
            '</div>' +
          '</div>' +
          '<div class="evs-ptimes">' +
            '<span>0:00</span>' +
            '<span class="evs-tot">' + (duration ? fmtT(duration) : fmtT(tot)) + '</span>' +
          '</div>' +
          '<div class="evs-pctrl">' +
            '<div class="evs-pbox"><span>Début</span><div class="nudge">' +
              '<button type="button" data-a="st-" aria-label="Reculer le début">−</button>' +
              '<strong class="evs-stval">' + fmtT(st) + '</strong>' +
              '<button type="button" data-a="st+" aria-label="Avancer le début">+</button>' +
            '</div></div>' +
            '<div class="evs-pbox"><span>Fin</span><div class="nudge">' +
              '<button type="button" data-a="en-" aria-label="Reculer la fin">−</button>' +
              '<strong class="evs-enval">' + (en ? fmtT(effEnd) : "fin") + '</strong>' +
              '<button type="button" data-a="en+" aria-label="Avancer la fin">+</button>' +
            '</div></div>' +
          '</div>' +
        '</div>' +
        '<p class="hint">Glissez les poignées dorées ou utilisez − / + pour choisir exactement la seconde de départ de votre audio.</p>' +
        '<div class="row">' +
          '<button type="button" class="eb2 primary" data-a="lib">' + (showLib ? "Fermer la banque" : "Changer d'audio") + '</button>' +
          '<button type="button" class="eb2" data-a="up">Importer un audio</button>' +
          (st > 0 || en > 0 ? '<button type="button" class="eb2" data-a="whole">Tout l\'audio</button>' : '') +
          '<button type="button" class="eb2 danger" data-a="del">Retirer</button>' +
        '</div>';
      } else {
        h += '<p class="hint">Ajoutez un audio : choisissez un son dans la banque ou importez le vôtre, puis découpez l\'extrait voulu.</p><div class="row">' +
          '<button type="button" class="eb2 primary" data-a="lib">Banque de sons Evenium</button>' +
          '<button type="button" class="eb2" data-a="up">Importer un audio</button></div>';
      }
      if (showLib) {
        h += '<div class="lib"><input type="search" placeholder="Rechercher un audio…" data-q value="' + esc(query) + '">';
        if (!library) h += '<p class="hint">Chargement…</p>';
        else {
          var q = query.trim().toLowerCase();
          var list = library.filter(function (t) { return !q || t.title.toLowerCase().indexOf(q) >= 0; });
          if (!list.length) h += '<p class="hint">Aucun audio trouvé.</p>';
          list.slice(0, 60).forEach(function (t) {
            var isCur = m.url && cleanAudioUrl(m.url) === cleanAudioUrl(t.url);
            h += '<div class="tr' + (isCur ? " active" : "") + '">' +
              '<button type="button" class="eb2 tplay" data-t="' + esc(t.id) + '" data-a="try" aria-label="Écouter">' + (previewing === t.id ? "■" : "▶") + '</button>' +
              '<span class="tname" data-t="' + esc(t.id) + '" data-a="pick" title="' + esc(t.title) + '">' + esc(t.title) + '</span>' +
              '<button type="button" class="eb2 primary tpick" data-t="' + esc(t.id) + '" data-a="pick">' + (isCur ? "Actif" : "Choisir") + '</button>' +
            '</div>';
          });
        }
        h += "</div>";
      }
      h += "</div>";
      container.innerHTML = h;
    }
    var trackOf = function (id) { return (library || []).filter(function (t) { return t.id === id; })[0]; };

    // Glisser les poignées Début / Fin ou déplacer toute la fenêtre sur la forme d'onde (écouté sur window pour ne jamais rater le relâchement)
    function onWinMove(e) {
      if (!dragging) return;
      e.preventDefault();
      var d = dragging;
      var ratio = Math.max(0, Math.min(1, (e.clientX - d.rect.left) / d.rect.width));
      var secAt = Math.round(ratio * d.tot);
      var minSpan = Math.min(5, Math.max(2, Math.round(d.tot * 0.05)));
      var st = d.st0, en = d.en0;
      if (d.mode === "start") {
        st = Math.max(0, Math.min(secAt, en - minSpan));
      } else if (d.mode === "end") {
        en = Math.max(st + minSpan, Math.min(d.tot, secAt));
      } else {
        var deltaSec = Math.round(((e.clientX - d.startX) / d.rect.width) * d.tot);
        var span = d.en0 - d.st0;
        st = Math.max(0, Math.min(d.tot - span, d.st0 + deltaSec));
        en = st + span;
      }
      d.st = st;
      d.en = duration && en >= duration - 1 ? 0 : en;
      paintWave(d.st, d.en, d.tot);
    }
    function endDrag() {
      if (!dragging) return;
      var d = dragging;
      dragging = null;
      window.removeEventListener("pointermove", onWinMove);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
      commitRange(d.st, d.en);
      if (!preview.paused && !previewing) {
        try { preview.currentTime = d.st; } catch (x) { }
      }
    }
    container.addEventListener("pointerdown", function (e) {
      var dragEl = e.target.closest && e.target.closest("[data-drag]");
      var wave = container.querySelector("[data-wave]");
      if (!wave) return;
      // Clic direct sur la barre d'onde (hors poignées) : déplace la poignée la plus proche
      if (!dragEl) {
        if (e.target.closest && e.target.closest("[data-wave]")) {
          var r0 = wave.getBoundingClientRect();
          if (!r0.width) return;
          var m0 = cur();
          var tot0 = totalSec();
          var clickSec = Math.round(Math.max(0, Math.min(1, (e.clientX - r0.left) / r0.width)) * tot0);
          var curSt = Math.max(0, Number(m0.start) || 0);
          var curEn = Number(m0.end) > curSt ? Math.min(Number(m0.end), tot0) : tot0;
          if (Math.abs(clickSec - curSt) <= Math.abs(clickSec - curEn)) commitRange(clickSec, Number(m0.end) || 0);
          else commitRange(curSt, clickSec);
          if (!preview.paused && !previewing && preview.__evSyncSegment) preview.__evSyncSegment();
        }
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      var mode = dragEl.getAttribute("data-drag");
      var rect = wave.getBoundingClientRect();
      if (!rect.width) return;
      var m = cur();
      var tot = totalSec();
      var st0 = Math.max(0, Number(m.start) || 0);
      var en0 = Number(m.end) > st0 ? Math.min(Number(m.end), tot) : tot;
      dragging = {
        mode: mode,
        rect: rect,
        tot: tot,
        startX: e.clientX,
        st0: st0,
        en0: en0,
        st: st0,
        en: Number(m.end) || 0,
      };
      try { dragEl.setPointerCapture(e.pointerId); } catch (x) { }
      window.addEventListener("pointermove", onWinMove, { passive: false });
      window.addEventListener("pointerup", endDrag);
      window.addEventListener("pointercancel", endDrag);
    });

    container.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-a]");
      if (!b) return;
      e.preventDefault();
      var a = b.getAttribute("data-a"), m = cur();
      if (a === "st-" || a === "st+" || a === "en-" || a === "en+") {
        var tot = totalSec();
        var st = Math.max(0, Number(m.start) || 0);
        var en = Number(m.end) > st ? Math.min(Number(m.end), tot) : tot;
        if (a === "st-") commitRange(st - 1, Number(m.end) || 0);
        else if (a === "st+") commitRange(st + 1, Number(m.end) || 0);
        else if (a === "en-") commitRange(st, en - 1);
        else if (a === "en+") commitRange(st, en + 1);
        if (!preview.paused && !previewing && preview.__evSyncSegment) preview.__evSyncSegment();
        return;
      }
      if (a === "whole") {
        commitRange(0, 0);
        render();
        return;
      }
      if (a === "play") {
        previewing = null;
        previewRange = null;
        setSrc();
        if (preview.paused) {
          if (preview.__evSyncSegment) preview.__evSyncSegment();
          preview.play().catch(function () { });
        } else {
          preview.pause();
        }
        setTimeout(updatePlayBtn, 50);
        return;
      }
      if (a === "del") { preview.pause(); previewRange = null; set({ url: "", name: "", start: 0, end: 0 }); setSrc(); render(); return; }
      if (a === "lib") { showLib = !showLib; render(); loadLibrary().then(render); return; }
      if (a === "up") {
        pickFile("audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac", "audio").then(function (url) {
          set({ url: cleanAudioUrl(url), name: lastUploadedName || "Mon audio", start: 0, end: 0 });
          showLib = false;
          setSrc();
          render();
          toast("Audio ajouté");
        }, function () { });
        return;
      }
      var t = trackOf(b.getAttribute("data-t"));
      if (!t) return;
      if (a === "try") {
        if (previewing === t.id) { preview.pause(); previewing = null; previewRange = null; render(); return; }
        previewing = t.id;
        previewRange = { start: t.start || 0, end: t.end || 0 };
        preview.src = mediaFragUrl(t.url, t.start, t.end);
        preview.load();
        if (preview.__evSyncSegment) preview.__evSyncSegment();
        preview.play().catch(function () { });
        render();
        return;
      }
      if (a === "pick") {
        preview.pause();
        previewing = null;
        previewRange = null;
        set({ url: cleanAudioUrl(t.url), name: t.title, start: t.start || 0, end: t.end || 0 });
        showLib = false;
        setSrc();
        render();
        toast("Audio sélectionné — ajustez l'extrait ci-dessus");
      }
    });
    container.addEventListener("input", function (e) {
      var t = e.target;
      if (t.hasAttribute("data-q")) {
        query = t.value;
        var pos = t.selectionStart;
        render();
        var q = container.querySelector("[data-q]");
        if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) { } }
      }
    });
    setSrc();
    render();
  }
  /**
   * Audio côté invité : démarre au premier geste, joue l'extrait choisi en boucle ; petit bouton pour couper.
   * audio : élément existant du modèle (sinon créé). Ne joue rien pendant l'édition.
   */
  function musicPlayer(get, audio) {
    var m = get() || {};
    if (!m.url || EDIT) return null;
    musicCss();
    audio = audio || document.body.appendChild(document.createElement("audio"));
    audio.preload = "auto";
    audio.src = mediaFragUrl(m.url, m.start, m.end);
    segment(audio, get);
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "evs-mbtn"; btn.setAttribute("aria-label", "Couper l'audio"); btn.textContent = "♪";
    document.body.appendChild(btn);
    var started = false, muted = false;
    var start = function () {
      if (started || muted) return;
      started = true;
      audio.volume = 0.8;
      if (audio.__evSyncSegment) audio.__evSyncSegment();
      audio.play().then(function () { btn.classList.add("show"); }).catch(function () { started = false; });
    };
    ["pointerdown", "touchstart", "keydown", "click"].forEach(function (t) { window.addEventListener(t, start, { passive: true }); });
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      muted = !muted;
      btn.classList.toggle("off", muted);
      if (muted) audio.pause();
      else {
        if (audio.__evSyncSegment) audio.__evSyncSegment();
        audio.play().catch(function () { });
      }
    });
    document.addEventListener("visibilitychange", function () { if (document.hidden) audio.pause(); else if (started && !muted) { if (audio.__evSyncSegment) audio.__evSyncSegment(); audio.play().catch(function () { }); } });
    return audio;
  }

  /* =====================================================================
     ÉDITEUR GUIDÉ COMMUN — même présentation pour tous les modèles,
     dans le studio des modèles (admin) comme dans le tunnel d'achat.
     Étapes : L'essentiel · Textes · Programme · Photos & vidéos · Musique · Réponses
     ===================================================================== */
  var ED_CSS =
    ".evs-ed{position:fixed;z-index:2147482980;top:0;left:0;bottom:0;width:100%;display:flex;flex-direction:column;background:#FAF7F3;color:#221812;font:15px/1.45 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;text-align:left}" +
    ".evs-ed *{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif!important;text-transform:none!important;letter-spacing:normal!important;text-shadow:none!important}" +
    ".evs-ed .st{flex:none;display:flex;gap:6px;overflow-x:auto;padding:12px 14px;border-bottom:1px solid #E8DED5;background:#fff;scrollbar-width:none}.evs-ed .st::-webkit-scrollbar{display:none}" +
    ".evs-ed .st button{flex:none;display:inline-flex;align-items:center;gap:7px;border:1px solid #E3D7CC;background:#FDFBF9;border-radius:999px;padding:7px 12px 7px 7px;font-size:13.5px;font-weight:600;color:#5A4A40;cursor:pointer}" +
    ".evs-ed .st button i{font-style:normal;width:22px;height:22px;border-radius:50%;background:#EFE6DC;color:#7d5f27;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700}" +
    ".evs-ed .st button.on{background:#221812;border-color:#221812;color:#fff}.evs-ed .st button.on i{background:#c9a560;color:#221812}" +
    ".evs-ed .bd{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:18px 16px 24px}" +
    ".evs-ed h3{margin:0 0 4px;font-size:20px;font-weight:700;color:#221812}.evs-ed .lead{margin:0 0 16px;font-size:13.5px;color:#6B5A50}" +
    ".evs-ed .card{background:#fff;border:1px solid #E8DED5;border-radius:14px;padding:14px 16px 16px;margin:0 0 12px;display:grid;gap:12px;min-width:0;max-width:100%}" +
    ".evs-ed .card>*{min-width:0;max-width:100%}" +
    ".evs-ed details.card{padding:0;display:block}.evs-ed details.card>summary{list-style:none;cursor:pointer;padding:14px 16px;font-weight:700;font-size:15.5px;display:flex;justify-content:space-between;align-items:center;gap:10px}" +
    ".evs-ed details.card>summary::-webkit-details-marker{display:none}.evs-ed details.card>summary::after{content:'+';font-size:22px;font-weight:400;color:#7d5f27}.evs-ed details.card[open]>summary::after{content:'–'}" +
    ".evs-ed details.card>.in{padding:0 16px 16px;display:grid;gap:12px}" +
    ".evs-ed .ct{font-size:13px;font-weight:700;color:#7d5f27;margin:0}" +
    ".evs-ed .ef{display:grid;gap:5px;margin:0}.evs-ed .ef>span{font-size:13px;font-weight:600;color:#5A4A40}.evs-ed .ef small{font-size:12.5px;color:#6B5A50}" +
    ".evs-ed input,.evs-ed textarea,.evs-ed select{width:100%!important;font-size:16px!important;line-height:1.4!important;color:#221812!important;background:#FDFBF9!important;border:1px solid #DCCFC3!important;border-radius:10px!important;padding:10px 12px!important;min-height:44px;margin:0!important;box-shadow:none!important}" +
    ".evs-ed textarea{min-height:80px;resize:vertical;white-space:pre-wrap;overflow-wrap:anywhere}" +
    ".evs-ed textarea.grow{overflow:hidden;resize:none}.evs-ed textarea.one{min-height:46px}" +
    ".evs-ed input[type=color]{padding:3px!important;width:48px!important;height:44px}" +
    ".evs-ed .tsel{display:flex;align-items:center;gap:6px}.evs-ed .tsel select{flex:1;min-width:0!important;padding:10px 8px!important;text-align:center}.evs-ed .tsel b{font-weight:700;color:#5A4A40}" +
    ".evs-ed .cf{display:flex;align-items:center;gap:12px}.evs-ed .cbig{position:relative;flex:none;width:52px;height:52px;border-radius:50%;box-shadow:0 0 0 1px #DCCFC3,0 0 0 4px #fff,0 0 0 5px #DCCFC3;overflow:hidden;cursor:pointer}" +
    ".evs-ed .cbig .cdot{position:absolute;inset:0;border-radius:50%}.evs-ed .cbig input[type=color]{position:absolute;inset:0;width:100%!important;height:100%!important;min-height:0;opacity:0;cursor:pointer;border:0!important;padding:0!important}" +
    ".evs-ed .cinfo{display:grid;gap:2px;min-width:0}.evs-ed .cinfo b{font-size:16px;font-weight:700;color:#221812}.evs-ed .cinfo small{font-size:12px!important;color:#6B5A50;line-height:1.3}" +
    ".evs-ed .cpre{display:flex;flex-wrap:wrap;gap:8px}.evs-ed .cpre button{width:30px;height:30px;border-radius:50%;border:1px solid rgba(0,0,0,.18);padding:0;cursor:pointer}.evs-ed .cpre button.on{box-shadow:0 0 0 2px #fff,0 0 0 4px #7d5f27}" +
    ".evs-ed .it>summary .sw{width:20px;height:20px;border-radius:50%;flex:none;border:1px solid rgba(0,0,0,.18)}" +
    ".evs-ed input:focus,.evs-ed textarea:focus,.evs-ed select:focus{outline:2px solid #b8893e!important;border-color:transparent!important}" +
    ".evs-ed .row2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}" +
    ".evs-ed .row2>*,.evs-ed .ef,.evs-ed input,.evs-ed select{min-width:0!important;max-width:100%}.evs-ed input[type=datetime-local],.evs-ed input[type=date],.evs-ed input[type=time]{-webkit-appearance:none;appearance:none;font-size:15px!important}" +
    ".evs-ed .tg{display:flex;align-items:center;gap:10px;font-weight:600;cursor:pointer;margin:0}.evs-ed .tg input{width:22px!important;height:22px;min-height:0;accent-color:#7d5f27}" +
    ".evs-ed .mr{display:flex;align-items:center;gap:10px}.evs-ed .mr .th{width:64px;height:64px;border-radius:12px;background:#EFE6DC;flex:none;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:22px}" +
    ".evs-ed .mr .th img{width:100%;height:100%;object-fit:cover}.evs-ed .mr .nm{flex:1;min-width:0;font-weight:600;font-size:14px}" +
    ".evs-ed .b{border:1px solid #DCCFC3;background:#fff;border-radius:10px;min-height:40px;padding:0 12px;font-weight:600;font-size:14px;line-height:1;color:#33261F;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}" +
    ".evs-ed .b.pr{background:#7d5f27;border-color:#7d5f27;color:#fff}.evs-ed .b.dn{color:#9a2b2b}.evs-ed .b.sm{min-height:34px;padding:0 10px;font-size:13px}" +
    ".evs-ed .add{width:100%;border:1.5px dashed #CDBBA8;background:transparent;border-radius:12px;min-height:48px;font-weight:700;color:#7d5f27;cursor:pointer;font-size:14.5px}" +
    ".evs-ed .it{border:1px solid #EDE3DA;border-radius:12px;background:#FDFBF9}.evs-ed .it>summary{list-style:none;cursor:pointer;padding:11px 12px;display:flex;align-items:center;gap:10px;font-size:14px}" +
    ".evs-ed .it>summary::-webkit-details-marker{display:none}.evs-ed .it>summary .n{width:24px;height:24px;border-radius:50%;background:#221812;color:#fff;font-size:12px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex:none}" +
    ".evs-ed .it>summary .s{flex:1;min-width:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere;line-height:1.3;font-weight:600}.evs-ed .it>summary::after{content:'›';font-size:20px;color:#9b8b7d;transition:transform .2s}.evs-ed .it[open]>summary::after{transform:rotate(90deg)}" +
    ".evs-ed .it>.in{padding:2px 12px 12px;display:grid;gap:10px}.evs-ed .it .ops{display:flex;gap:6px;flex-wrap:wrap;padding-top:4px;border-top:1px dashed #E3D7CC;margin-top:2px}" +
    ".evs-ed .ft{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid #E8DED5;background:#fff}" +
    ".evs-ed .ft .b{min-height:42px;padding:0 14px;white-space:nowrap;flex:none}.evs-ed .done{font-size:12.5px;color:#2e7d32;font-weight:600;text-align:right;line-height:1.25;min-width:0}" +
    ".evs-ed .reset{background:none;border:0;color:#9a2b2b;font-weight:600;font-size:13.5px;text-decoration:underline;cursor:pointer;padding:6px 0}" +
    "@media (min-width:900px){.evs-ed{width:480px;border-right:1px solid #E6DAD0}.evs-ed .bd{padding:20px 22px 26px}}";
  var ED_PAGE_CSS = ".evs-ed-host{all:initial}" +
    "@media (min-width:900px){html.evs-has-ed body{padding-left:480px!important}}" +
    "@media (max-width:899px){html.evs-has-ed body,html.evs-has-ed-np body{overflow:hidden!important}}";

  /**
   * steps : [{ title, lead, groups: [{ title, fold, fields: [...] }] }]
   * Champ : { type: text|area|date|time|datetime|number|tel|url|select|toggle|color|media|music|list, label, help, placeholder, half,
   *           options: [[valeur, libellé]], get(), set(v) } — dans une liste, { key } remplace get/set.
   * Liste : { type: "list", label, itemLabel, get() → tableau, set(tableau), fields, newItem(), summary(item, i) }
   * opts : { onChange(kind), slug }
   */
  function editor(steps, opts) {
    opts = opts || {};
    if (!EDIT) return null;
    steps = steps.filter(function (s) { return s && s.groups && s.groups.some(function (g) { return typeof g.fields === "function" || (g.fields && g.fields.length); }); });
    injectCss();
    if (!document.getElementById("evs-ed-css")) { var c = document.createElement("style"); c.id = "evs-ed-css"; c.textContent = ED_PAGE_CSS; (document.head || document.documentElement).appendChild(c); }
    document.documentElement.classList.add(opts.noPad ? "evs-has-ed-np" : "evs-has-ed");
    // Éditeur isolé (Shadow DOM) : le style de chaque modèle ne peut pas le modifier, il est identique partout
    var host = document.createElement("aside");
    host.className = "evs-ed-host";
    host.setAttribute("aria-label", "Personnaliser l'invitation");
    document.body.appendChild(host);
    var shadow = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    var sst = document.createElement("style");
    sst.textContent = ED_CSS + MUSIC_CSS;
    shadow.appendChild(sst);
    var root = document.createElement("div");
    root.className = "evs-ed";
    shadow.appendChild(root);
    var stepKey = "evs-step-" + slug;
    var cur = 0;
    try { cur = Math.min(steps.length - 1, Math.max(0, Number(sessionStorage.getItem(stepKey)) || 0)); } catch (e) { }
    var reg = [], openItems = {}, scrollTop = 0;
    var changed = function (kind) { if (opts.onChange) opts.onChange(kind || "text"); };

    // clés avec chemin dans les listes (ex. « dress.colors »)
    function getP(o, p) { return String(p).split(".").reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
    function setP(o, p, v) { var ks = String(p).split("."), last = ks.pop(); var t = ks.reduce(function (a, k) { if (a[k] == null) a[k] = {}; return a[k]; }, o); t[last] = v; }
    function val(f, item) { return item ? getP(item, f.key) : f.get ? f.get() : ""; }
    function put(f, item, v) { if (item) setP(item, f.key, v); else if (f.set) f.set(v); }
    function input(f, item, sumFn) {
      var id = reg.length;
      reg.push({ f: f, item: item, sum: sumFn });
      var v = val(f, item), t = f.type || "text";
      var html;
      if (t === "area") html = '<textarea class="grow" data-f="' + id + '" placeholder="' + esc(f.placeholder || "") + '">' + esc(v) + "</textarea>";
      // Texte sur une ligne : zone qui s'agrandit et passe à la ligne, pour lire tout le texte pendant qu'on le modifie
      else if (t === "text" || t === "url") html = '<textarea class="grow one" rows="1" data-f="' + id + '"' + (t === "url" ? ' inputmode="url" autocapitalize="off" spellcheck="false"' : "") + ' placeholder="' + esc(f.placeholder || "") + '">' + esc(v == null ? "" : v) + "</textarea>";
      else if (t === "select") html = '<select data-f="' + id + '">' + ((typeof f.options === "function" ? f.options() : f.options) || []).map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>";
      else if (t === "toggle") return '<label class="tg"><input type="checkbox" data-f="' + id + '"' + (v ? " checked" : "") + ">" + esc(f.label) + "</label>";
      // Heure : deux listes (heures, minutes) plutôt qu'une saisie à la main
      else if (t === "time") html = timeSelects(id, v);
      // Couleur : pastille + nom en français + teintes proposées d'un toucher
      else if (t === "color") html = colorField(id, v, itemColorLabel(item, f.key));
      else html ='<input data-f="' + id + '" type="' + ({ datetime: "datetime-local" }[t] || t) + '" value="' + esc(v == null ? "" : v) + '" placeholder="' + esc(f.placeholder || "") + '"' + (t === "tel" ? ' inputmode="tel"' : "") + (f.min != null ? ' min="' + f.min + '"' : "") + (f.max != null ? ' max="' + f.max + '"' : "") + ">";
      // Libellé calculé selon l'élément (ex. « Lien Google Maps · Henné Time »)
      var lab = typeof f.label === "function" ? f.label(item) : f.label;
      return '<label class="ef"><span>' + esc(lab) + "</span>" + html + (f.help ? "<small>" + esc(f.help) + "</small>" : "") + "</label>";
    }
    function media(f, item) {
      var id = reg.length;
      reg.push({ f: f, item: item, media: true });
      var url = val(f, item) || "", vid = f.kind === "video";
      var th = !url ? (vid ? "🎬" : "🖼") : vid ? (f.poster ? '<img alt="" src="' + esc(f.poster(item)) + '">' : "🎬") : '<img alt="" src="' + esc(url) + '">';
      if (vid && url && !(f.poster && f.poster(item))) th = "🎬";
      return '<div class="mr"><span class="th">' + th + '</span><span class="nm">' + esc(f.label) + (url ? "" : '<br><small style="font-weight:400;color:#6B5A50">Aucune</small>') + "</span>" +
        '<button type="button" class="b pr sm" data-pick="' + id + '">' + (url ? "Remplacer" : "Ajouter") + "</button>" +
        (url && f.removable ? '<button type="button" class="b dn sm" data-unpick="' + id + '">Retirer</button>' : "") + "</div>";
    }
    function timeSelects(id, v) {
      var m = String(v || "").match(/^(\d{1,2})\s*[:hH.]\s*(\d{1,2})?/);
      var hh = m ? pad(Math.min(23, Number(m[1]))) : "", mm = m ? pad(Math.min(59, Number(m[2] || 0))) : "";
      var hs = hh ? "" : '<option value="" selected>--</option>';
      for (var i = 0; i < 24; i++) hs += '<option value="' + pad(i) + '"' + (pad(i) === hh ? " selected" : "") + ">" + pad(i) + "</option>";
      var mins = [];
      for (var j = 0; j < 60; j += 5) mins.push(pad(j));
      if (mm && mins.indexOf(mm) < 0) { mins.push(mm); mins.sort(); }
      var ms = mins.map(function (x) { return '<option value="' + x + '"' + (x === (mm || "00") ? " selected" : "") + ">" + x + "</option>"; }).join("");
      return '<div class="tsel"><select data-f="' + id + '" data-tp="h" aria-label="Heure">' + hs + '</select><b>h</b><select data-f="' + id + '" data-tp="m" aria-label="Minutes">' + ms + "</select></div>";
    }
    /** Nom donné à la couleur dans l'élément (ex. « Ivoire »), s'il y en a un */
    function itemColorLabel(item, own) {
      if (!item) return "";
      for (var i = 0; i < COLOR_LABEL_KEYS.length; i++) {
        var k = COLOR_LABEL_KEYS[i];
        if (k !== own && typeof item[k] === "string" && item[k].trim() && !/^nouvelle couleur$/i.test(item[k].trim())) return item[k].trim();
      }
      return "";
    }
    function colorField(id, v, label) {
      var hex = hexOf(v) || "#FFFFFF", name = label || colorName(hex);
      return '<div class="cf"><span class="cbig" title="Choisir une autre teinte"><span class="cdot" style="background:' + hex + '"></span><input type="color" data-f="' + id + '" value="' + esc(hex.toLowerCase()) + '" aria-label="Teinte sur mesure"></span>' +
        '<span class="cinfo"><b class="cname">' + esc(name) + '</b><small>Touchez une teinte ci-dessous, ou le rond pour une teinte sur mesure</small></span></div>' +
        '<div class="cpre">' + COLOR_PRESETS.map(function (n) { var hx = presetHex(n); return '<button type="button" data-cp="' + id + '" data-v="' + hx + '" title="' + esc(n) + '" aria-label="' + esc(n) + '" style="background:' + hx + '"' + (hx === hex ? ' class="on"' : "") + "></button>"; }).join("") + "</div>";
    }
    /** Met à jour l'affichage d'un champ couleur (nom, pastille, teinte proposée choisie) */
    function paintColor(inputEl, v, label) {
      var box = inputEl.closest && inputEl.closest(".ef");
      if (!box) return;
      var hex = hexOf(v);
      var dot = box.querySelector(".cdot"), nm = box.querySelector(".cname");
      if (dot) dot.style.background = hex;
      if (nm) nm.textContent = label || colorName(hex);
      Array.prototype.forEach.call(box.querySelectorAll("[data-cp]"), function (b) { b.classList.toggle("on", b.getAttribute("data-v") === hex); });
    }
    var COLOR_LABEL_KEYS = ["n", "name", "nom", "label"];
    var SHORT = { date: 1, time: 1, datetime: 1, number: 1, select: 1, tel: 1 };
    // Hauteur des zones de texte ajustée à leur contenu
    function grow(el) { el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; }
    function growAll() { Array.prototype.forEach.call(root.querySelectorAll("textarea.grow"), function (el) { if (el.offsetParent !== null) grow(el); }); }
    function fields(list, item, path, sumFn) {
      var h = "", row = [];
      list.forEach(function (f, fi) {
        var out;
        // Champ utile seulement pour certains éléments (ex. un lieu n'a pas de photo) : show(item) décide
        if (f.show && !f.show(item || {})) return;
        if (f.type === "list") out = listHtml(f, item, path + "." + fi);
        else if (f.type === "media") out = media(f, item);
        else if (f.type === "music") out = '<div class="evs-mus" data-mus="' + (reg.push({ f: f }) - 1) + '"></div>';
        else out = input(f, item, sumFn);
        // Demi-largeur seulement pour les champs courts (heure, date, couleur…) : les textes gardent toute la largeur
        if (f.half && SHORT[f.type || "text"]) { row.push(out); if (row.length === 2) { h += '<div class="row2">' + row.join("") + "</div>"; row = []; } }
        else { if (row.length) { h += row.join(""); row = []; } h += out; }
      });
      if (row.length) h += row.join("");
      return h;
    }
    function listHtml(f, parent, path) {
      var arr = (parent ? getP(parent, f.key) : f.get()) || [];
      var lid = reg.length;
      reg.push({ f: f, parent: parent, list: true });
      var entryObj = reg[lid];
      var h = f.label ? '<p class="ct">' + esc(f.label) + "</p>" : "";
      arr.forEach(function (it, i) {
        var k = path + ":" + i;
        // Résumé lisible : les codes « #… » deviennent des noms de couleur, avec la pastille de la teinte
        var colorKey = (f.fields || []).filter(function (x) { return x.type === "color"; }).map(function (x) { return x.key; })[0];
        var sum = function () { var s = f.summary ? f.summary(it, i) : ""; return humanizeColors(s) || (f.itemLabel || "Élément") + " " + (i + 1); };
        var swatch = function () { return colorKey ? hexOf(getP(it, colorKey)) : ""; };
        var sid = "s" + lid + "-" + i;
        h += '<details class="it"' + (openItems[k] ? " open" : "") + ' data-k="' + esc(k) + '"><summary><span class="n">' + (i + 1) + "</span>" +
          (colorKey ? '<span class="sw" id="' + sid + 'c" style="background:' + swatch() + '"></span>' : "") + '<span class="s" id="' + sid + '">' + esc(sum()) + "</span></summary><div class=\"in\">" +
          fields(f.fields, it, k, function () { var e = root.querySelector("#" + sid); if (e) e.textContent = sum(); var c = root.querySelector("#" + sid + "c"); if (c) c.style.background = swatch(); commitList(entryObj, arr); }) +
          '<div class="ops">' + (i > 0 ? '<button type="button" class="b sm" data-mv="' + lid + ":" + i + ':-1">↑ Monter</button>' : "") +
          (i < arr.length - 1 ? '<button type="button" class="b sm" data-mv="' + lid + ":" + i + ':1">↓ Descendre</button>' : "") +
          (arr.length > (f.min || 0) ? '<button type="button" class="b dn sm" data-rm="' + lid + ":" + i + '">Supprimer</button>' : "") + "</div></div></details>";
      });
      if (!f.max || arr.length < f.max) h += '<button type="button" class="add" data-ad="' + lid + '">+ Ajouter ' + esc((f.addLabel || ("un " + (f.itemLabel || "élément")).toLowerCase())) + "</button>";
      return h;
    }
    function arrOf(entry) { if (entry.parent) { var a = getP(entry.parent, entry.f.key); if (!a) { a = []; setP(entry.parent, entry.f.key, a); } return a; } return entry.f.get() || []; }
    function commitList(entry, arr) { if (entry.parent) setP(entry.parent, entry.f.key, arr); else entry.f.set(arr); }

    function render() {
      var bd = root.querySelector(".bd");
      if (bd) scrollTop = bd.scrollTop;
      reg = [];
      var s = steps[cur];
      var h = '<nav class="st">' + steps.map(function (x, i) { return '<button type="button" data-step="' + i + '"' + (i === cur ? ' class="on"' : "") + "><i>" + (i + 1) + "</i>" + esc(x.title) + "</button>"; }).join("") + "</nav>";
      h += '<div class="bd"><h3>' + esc(s.title) + "</h3>" + (s.lead ? '<p class="lead">' + esc(s.lead) + "</p>" : "");
      s.groups.forEach(function (g, gi) {
        // Rubrique dont les champs dépendent du contenu (ex. un lien Google Maps par cérémonie présente)
        var gf = typeof g.fields === "function" ? g.fields() || [] : g.fields || [];
        if (!gf.length) return;
        var inner = fields(gf, null, cur + "." + gi);
        var lead = g.lead ? '<p class="lead" style="margin:-4px 0 0">' + esc(g.lead) + "</p>" : "";
        if (g.fold) h += '<details class="card"' + (openItems["g" + cur + "." + gi] ? " open" : "") + ' data-k="g' + cur + "." + gi + '"><summary>' + esc(g.title) + '</summary><div class="in">' + lead + inner + "</div></details>";
        else h += '<div class="card">' + (g.title ? '<p class="ct">' + esc(g.title) + "</p>" : "") + lead + inner + "</div>";
      });
      if (cur === steps.length - 1) h += '<button type="button" class="reset">Revenir au modèle d\'origine</button>';
      h += "</div>";
      h += '<div class="ft">' + (cur > 0 ? '<button type="button" class="b" data-go="-1">← Précédent</button>' : "<span></span>") +
        (cur < steps.length - 1 ? '<button type="button" class="b pr" data-go="1">' + esc(steps[cur + 1].title) + " →</button>" : '<span class="done">✓ Prêt · Aperçu puis Sauvegarder</span>') + "</div>";
      root.innerHTML = h;
      growAll();
      Array.prototype.forEach.call(root.querySelectorAll("[data-mus]"), function (box) {
        var e = reg[Number(box.getAttribute("data-mus"))];
        musicEditor(box, e.f.get, function (m) { e.f.set(m); changed("music"); });
      });
      var nb = root.querySelector(".bd");
      if (nb) nb.scrollTop = scrollTop;
      var on = root.querySelector(".st .on");
      if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest", inline: "center" });
    }
    function go(i) {
      cur = Math.max(0, Math.min(steps.length - 1, i));
      // L'invitation défile jusqu'à la partie concernée (ordinateur)
      var sc = steps[cur].scroll;
      if (sc && window.innerWidth >= 900) { var el = typeof sc === "string" ? document.querySelector(sc) : sc; if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "start" }); }
      try { sessionStorage.setItem(stepKey, String(cur)); } catch (e) { }
      scrollTop = 0;
      render();
      var bd = root.querySelector(".bd"); if (bd) bd.scrollTop = 0;
    }

    root.addEventListener("toggle", function (e) { var k = e.target.getAttribute && e.target.getAttribute("data-k"); if (k) openItems[k] = e.target.open; }, true);
    function onField(e) {
      var t = e.target, id = t.getAttribute && t.getAttribute("data-f");
      if (id == null) return;
      var r = reg[Number(id)];
      if (!r) return;
      if (t.classList && t.classList.contains("one") && /\n/.test(t.value)) t.value = t.value.replace(/\s*\n\s*/g, " ");
      if (t.classList && t.classList.contains("grow")) grow(t);
      var v = t.type === "checkbox" ? t.checked : t.type === "number" ? (t.value === "" ? "" : Number(t.value)) : t.value;
      var tp = t.getAttribute("data-tp");
      if (tp) {
        // Heure : les deux listes forment « HH:MM »
        var wrap = t.parentNode, hs = wrap.querySelector('[data-tp="h"]'), ms = wrap.querySelector('[data-tp="m"]');
        if (tp === "m" && !hs.value) hs.value = "12";
        v = hs.value ? hs.value + ":" + (ms.value || "00") : "";
        var blank = hs.querySelector('option[value=""]');
        if (blank && hs.value) blank.remove();
      }
      var oldV = val(r.f, r.item);
      if (r.f.type === "color") {
        v = hexOf(v) ? hexOf(v).toLowerCase() : v;
        // Nom de la couleur à côté (ex. code vestimentaire) : rempli automatiquement tant qu'il n'a pas été personnalisé
        if (r.item) COLOR_LABEL_KEYS.forEach(function (k) {
          if (k === r.f.key || !(k in r.item) || typeof r.item[k] !== "string") return;
          // Palette : le nom suit toujours la teinte, sauf s'il a été écrit à la main ; ailleurs, seulement un nom « automatique »
          if (!(r.f.autoName && !r.item.nm) && !isAutoColorLabel(r.item[k], oldV)) return;
          r.item[k] = colorName(v);
          reg.forEach(function (o, oi) {
            if (o.item !== r.item || !o.f || o.f.key !== k) return;
            var tf = root.querySelector('[data-f="' + oi + '"]');
            if (tf && tf !== t) { tf.value = r.item[k]; if (tf.classList.contains("grow")) grow(tf); }
          });
        });
        paintColor(t, v, itemColorLabel(r.item, r.f.key));
      }
      put(r.f, r.item, v);
      // Nom de la couleur modifié à la main : le libellé de la pastille suit
      if (r.item && COLOR_LABEL_KEYS.indexOf(r.f.key) >= 0) {
        reg.forEach(function (o, oi) {
          if (o.item !== r.item || !o.f || o.f.type !== "color") return;
          var ci = root.querySelector('input[type=color][data-f="' + oi + '"]');
          if (ci) paintColor(ci, getP(r.item, o.f.key), itemColorLabel(r.item, o.f.key));
        });
      }
      if (r.f.onSet) r.f.onSet(r.item, v);
      if (r.sum) r.sum();
      changed(r.f.kind || (r.item ? "list" : "text"));
      if (r.f.rerender) render();
    }
    root.addEventListener("input", function (e) { if (e.target.type !== "checkbox" && e.target.tagName !== "SELECT") onField(e); });
    // Une ligne : Entrée ne crée pas de retour à la ligne
    root.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.classList && e.target.classList.contains("one")) e.preventDefault(); });
    // Rubriques repliables : les zones deviennent visibles à l'ouverture, on ajuste alors leur hauteur
    root.addEventListener("toggle", function () { growAll(); }, true);
    root.addEventListener("change", function (e) { if (e.target.type === "checkbox" || e.target.tagName === "SELECT") onField(e); });
    root.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button");
      if (!b || !root.contains(b)) return;
      var a;
      if ((a = b.getAttribute("data-cp")) != null) {
        // Teinte proposée : appliquée comme si elle avait été choisie dans le nuancier
        var ci = root.querySelector('input[type=color][data-f="' + a + '"]');
        if (ci) { ci.value = String(b.getAttribute("data-v")).toLowerCase(); onField({ target: ci }); }
        return;
      }
      if ((a = b.getAttribute("data-step")) != null) return go(Number(a));
      if ((a = b.getAttribute("data-go")) != null) return go(cur + Number(a));
      if (b.classList.contains("reset")) {
        if (!confirm("Effacer toutes vos modifications et revenir au modèle d'origine ?")) return;
        try { localStorage.removeItem(draftKey()); sessionStorage.removeItem(stepKey); } catch (x) { }
        state = null; location.reload(); return;
      }
      if ((a = b.getAttribute("data-ad")) != null) {
        var en = reg[Number(a)], arr = arrOf(en).slice();
        var item = en.f.newItem ? en.f.newItem(arr) : {};
        arr.push(item); commitList(en, arr);
        var host = b.parentNode, d = host && host.closest && host.closest("[data-k]");
        var base = d ? d.getAttribute("data-k") : null;
        // le nouvel élément s'ouvre directement
        var path = null;
        Array.prototype.forEach.call(root.querySelectorAll("[data-ad='" + a + "']"), function () { });
        openItems["__new"] = true;
        changed("structure"); render();
        var its = b.ownerDocument && root.querySelectorAll("[data-ad='" + a + "']");
        var addBtn = its && its[0];
        if (addBtn) { var prev = addBtn.previousElementSibling; if (prev && prev.tagName === "DETAILS") { prev.open = true; openItems[prev.getAttribute("data-k")] = true; prev.scrollIntoView({ block: "center", behavior: "smooth" }); } }
        return;
      }
      if ((a = b.getAttribute("data-rm")) != null) {
        var p = a.split(":"), e2 = reg[Number(p[0])], arr2 = arrOf(e2).slice();
        if (!confirm("Supprimer cet élément ?")) return;
        arr2.splice(Number(p[1]), 1); commitList(e2, arr2); openItems = {}; changed("structure"); render(); return;
      }
      if ((a = b.getAttribute("data-mv")) != null) {
        var q = a.split(":"), e3 = reg[Number(q[0])], arr3 = arrOf(e3).slice(), i3 = Number(q[1]), j3 = i3 + Number(q[2]);
        var tmp = arr3[i3]; arr3[i3] = arr3[j3]; arr3[j3] = tmp; commitList(e3, arr3); changed("structure"); render(); return;
      }
      if ((a = b.getAttribute("data-pick")) != null) {
        var m = reg[Number(a)], vid = m.f.kind === "video";
        pickFile(vid ? "video/*" : "image/*", vid ? "video" : "image").then(function (url) {
          put(m.f, m.item, url); if (m.f.onSet) m.f.onSet(m.item, url);
          changed("media"); render(); toast(vid ? "Vidéo remplacée" : "Photo remplacée");
        }, function () { });
        return;
      }
      if ((a = b.getAttribute("data-unpick")) != null) {
        var u = reg[Number(a)]; put(u.f, u.item, ""); if (u.f.onSet) u.f.onSet(u.item, ""); changed("media"); render();
      }
    });
    render();
    return { render: render, go: go };
  }

  /**
   * Liste répétée d'un modèle fixe (ex. programme) : lue dans la page, puis reconstruite depuis l'état.
   * cfg : { name, container, fields: [{ key, sel, label, type, render(v) → html }], flag: { key, cls, label } }
   */
  function domList(cfg) {
    var box = document.querySelector(cfg.container);
    if (!box) return null;
    var tpls = Array.prototype.slice.call(box.children).map(function (li) { var c = li.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll("[data-e]"), function (x) { x.removeAttribute("data-e"); }); return c; });
    Array.prototype.forEach.call(box.querySelectorAll("[data-e]"), function (x) { x.removeAttribute("data-e"); });
    var read = function (li) {
      var it = {};
      cfg.fields.forEach(function (f) { var el = li.querySelector(f.sel); var t = el ? plainOf(el) : ""; it[f.key] = f.type === "time" ? normTime(t) : t; });
      if (cfg.flag) it[cfg.flag.key] = li.classList.contains(cfg.flag.cls);
      return it;
    };
    state.lists = state.lists || {};
    if (!Array.isArray(state.lists[cfg.name])) state.lists[cfg.name] = tpls.map(read);
    function draw() {
      var items = state.lists[cfg.name] || [];
      box.innerHTML = "";
      items.forEach(function (it, i) {
        var base = tpls[Math.min(i, tpls.length - 1)] || tpls[0];
        if (cfg.flag && !it[cfg.flag.key]) { var plain = tpls.filter(function (t) { return !t.classList.contains(cfg.flag.cls); })[0]; if (plain) base = plain; }
        if (cfg.flag && it[cfg.flag.key]) { var key = tpls.filter(function (t) { return t.classList.contains(cfg.flag.cls); })[0]; if (key) base = key; }
        var li = base.cloneNode(true);
        cfg.fields.forEach(function (f) {
          var el = li.querySelector(f.sel);
          if (!el) return;
          var v = it[f.key] || "";
          if (f.render) el.innerHTML = f.render(v); else setPlain(el, v);
          if (f.optional) el.style.display = v ? "" : "none";
        });
        if (cfg.flag) li.classList.toggle(cfg.flag.cls, !!it[cfg.flag.key]);
        li.classList.add("in");
        box.appendChild(li);
      });
      if (cfg.after) cfg.after(box);
    }
    draw();
    return { draw: draw };
  }
  /**
   * Palette de couleurs d'un modèle (dress code, code couleur…) : les pastilles dessinées dans la page
   * deviennent une liste de couleurs à choisir, ajouter, retirer, réordonner. Le nom suit la teinte
   * automatiquement (« Rose poudré »), sauf si le client l'a écrit lui-même.
   * cfg : { key, container, item (sélecteur des éléments), swatch (pastille dans l'élément, sinon l'élément),
   *         nameSel (nom dans l'élément ; sinon son texte), noName, title, max, get(), set(arr) }
   */
  function palette(cfg) {
    var box = document.querySelector(cfg.container);
    if (!box) return null;
    var isItem = function (el) { return el.nodeType === 1 && (!cfg.item || el.matches(cfg.item)); };
    var kids = Array.prototype.filter.call(box.children, isItem);
    if (!kids.length) return null;
    var swOf = function (el) { return cfg.swatch ? (el.matches(cfg.swatch) ? el : el.querySelector(cfg.swatch)) : el; };
    var nameEl = function (el) { return cfg.noName ? null : cfg.nameSel ? el.querySelector(cfg.nameSel) : el; };
    // Couleur affichée par une pastille : style posé (--c, background), sinon le style calculé (dégradé doré…)
    var colorOf = function (sw) {
      // Pastille en photo (tissu, satin…) : teinte indiquée par data-c, aspect d'origine gardé tant qu'on ne la change pas
      var dc = hexOf(sw.getAttribute("data-c") || "");
      if (dc) return { c: dc.toLowerCase(), g: 1 };
      var st = sw.getAttribute("style") || "";
      var m = st.match(/--c\s*:\s*([^;]+)/i) || st.match(/background(?:-color|-image)?\s*:\s*([^;]+)/i);
      var own = m ? m[1].trim() : "";
      var hex = hexOf(own);
      var keep = !hex || /gradient/i.test(own);
      if (!hex) { var cs = getComputedStyle(sw); hex = hexOf(cs.backgroundImage !== "none" ? cs.backgroundImage : cs.backgroundColor); }
      return { c: (hex || "#C9A15A").toLowerCase(), g: keep ? 1 : 0 };
    };
    var textOfName = function (el) {
      var n = nameEl(el);
      if (!n) return "";
      var c = n.cloneNode(true);
      if (cfg.swatch && !el.matches(cfg.swatch)) { var inner = c.querySelector(cfg.swatch); if (inner) inner.remove(); }
      return plainOf(c).replace(/\s+/g, " ").trim();
    };
    var names = kids.map(textOfName);
    // Noms écrits en capitales dans le modèle (« IVOIRE ») : gardés en capitales à l'affichage
    var upper = names.length && names.every(function (n) { return !n || n === n.toUpperCase(); }) && names.some(function (n) { return /\p{L}/u.test(n); });
    var nice = function (n) { return upper && n ? n.charAt(0) + n.slice(1).toLowerCase() : n; };
    var tpls = kids.map(function (el) { var c = el.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll("[data-e]"), function (x) { x.removeAttribute("data-e"); }); c.removeAttribute("data-e"); return c; });
    kids.forEach(function (el) { el.removeAttribute("data-e"); Array.prototype.forEach.call(el.querySelectorAll("[data-e]"), function (x) { x.removeAttribute("data-e"); }); });
    var last = kids[kids.length - 1];
    var anchor = document.createComment("evs-palette");
    box.insertBefore(anchor, last.nextSibling);
    var get = cfg.get || function () { state.lists = state.lists || {}; return state.lists[cfg.key]; };
    var set = cfg.set || function (a) { state.lists = state.lists || {}; state.lists[cfg.key] = a; };
    if (!Array.isArray(get())) set(kids.map(function (el, i) { var o = colorOf(swOf(el) || el); o.n = nice(names[i]); return o; }));
    function draw() {
      var items = get() || [];
      Array.prototype.filter.call(box.children, isItem).forEach(function (el) { el.remove(); });
      items.forEach(function (it, i) {
        var base = tpls[Math.min(i, tpls.length - 1)];
        // Teinte d'origine particulière (dorure, dégradé) gardée tant que la couleur n'a pas été changée
        if (it.g && tpls[i]) base = tpls[i];
        var el = base.cloneNode(true), sw = swOf(el) || el;
        if (!it.g || !tpls[i]) {
          sw.style.setProperty("--c", it.c);
          sw.style.background = it.c;
          sw.style.backgroundImage = "none";
        }
        var n = nameEl(el);
        if (n) {
          var label = it.n || colorName(it.c);
          label = upper ? label.toUpperCase() : label;
          if (cfg.nameSel) n.textContent = label;
          else {
            Array.prototype.slice.call(n.childNodes).forEach(function (x) { if (x.nodeType === 3) x.remove(); });
            n.appendChild(document.createTextNode(label));
          }
        }
        el.setAttribute("title", it.n || colorName(it.c));
        box.insertBefore(el, anchor);
      });
      if (cfg.after) cfg.after(box);
    }
    draw();
    return {
      draw: draw,
      group: function () {
        return { title: cfg.title || "Couleurs du dress code", lead: "Touchez une couleur pour la changer : son nom s'écrit tout seul.", fields: [{
          type: "list", label: "", itemLabel: "couleur", addLabel: "une couleur", min: 1, max: cfg.max || 8,
          get: get, set: set,
          summary: function (it) { return it.n || colorName(it.c); },
          // Nouvelle couleur : la première teinte proposée qui n'est pas déjà dans la palette (ni par sa teinte, ni par son nom)
          newItem: function (arr) { var used = (arr || []).map(function (x) { return colorName(x.c); }).concat((arr || []).map(function (x) { return x.n; })); var hex = "#E8D5B0"; for (var i = 0; i < COLOR_PRESETS.length; i++) { if (used.indexOf(COLOR_PRESETS[i]) < 0) { hex = presetHex(COLOR_PRESETS[i]); break; } } return { c: hex.toLowerCase(), n: colorName(hex) }; },
          fields: [{ key: "c", type: "color", label: "Couleur", autoName: true, onSet: function (it) { it.g = 0; } }]
            .concat(cfg.noName ? [] : [{ key: "n", label: "Nom affiché (s'écrit tout seul, modifiable)", onSet: function (it) { it.nm = 1; } }]),
        }] };
      },
    };
  }
  function normTime(t) {
    var m = String(t || "").replace(/\s/g, "").match(/^(\d{1,2})\s*[h:H.]?\s*(\d{2})?/);
    return m ? pad(Number(m[1])) + ":" + (m[2] || "00") : "";
  }
  /** Rendus d'heure des modèles : « 09h00 », « 9h00 », « 09:00 »… */
  var TIME_FMT = {
    "h-small": function (v) { var p = normTime(v).split(":"); return p[0] ? esc(p[0]) + "<small>h</small>" + esc(p[1]) : ""; },
    "h-smallmin": function (v) { var p = normTime(v).split(":"); return p[0] ? esc(String(Number(p[0]))) + "<small>h" + esc(p[1]) + "</small>" : ""; },
    "colon": function (v) { return esc(normTime(v)); },
  };

  /**
   * Photos et vidéos d'un modèle piloté par sa propre configuration :
   * defs : [{ key, sel, label, kind }] ; get() → objet { clé: adresse } rangé dans la configuration du modèle.
   * Renvoie { apply(), fields() } : fields() alimente l'étape « Photos & vidéos » de l'éditeur.
   */
  function bindMedia(defs, get) {
    defs.forEach(function (d) {
      Array.prototype.forEach.call(document.querySelectorAll(d.sel), function (el) { el.setAttribute("data-mk", d.key); if (!el.hasAttribute("data-mk-src")) el.setAttribute("data-mk-src", el.getAttribute("src") || ""); });
    });
    function apply() {
      var m = get() || {};
      defs.forEach(function (d) {
        var u = m[d.key];
        if (!u) return;
        Array.prototype.forEach.call(document.querySelectorAll('[data-mk="' + d.key + '"]'), function (el) { setMedia(el, u); });
      });
    }
    apply();
    return {
      apply: apply,
      fields: function () {
        return defs.map(function (d) {
          var first = function () { return document.querySelector('[data-mk="' + d.key + '"]'); };
          return {
            type: "media", kind: d.kind || "image", label: d.label,
            poster: function () { var el = first(); return (get() || {})[d.key] ? "" : el && el.getAttribute("poster"); },
            get: function () { var el = first(); return (get() || {})[d.key] || (el && el.getAttribute("data-mk-src")) || ""; },
            set: function (url) { var m = get(); if (!m || !url) return; m[d.key] = url; apply(); },
          };
        });
      },
    };
  }

  window.EVS = {
    STUDIO: STUDIO,
    ADMIN: ADMIN,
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
      if (opts.ownTabs) ownTabs = true;
      // Invité : contenu de l'événement. Studio : brouillon en cours, sinon la version publiée du modèle (#inv-data).
      var ev = readEventConfig();
      var draft = STUDIO ? readDraft() : null;
      var s = draft && validate(draft) ? draft : ev && validate(ev) ? ev : null;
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
    /** Partie de la page redessinée par le modèle : textes et médias enregistrés réappliqués, textes de nouveau modifiables */
    refresh: function (root) { if (state) { state.texts = state.texts || {}; state.media = state.media || {}; applyInline(root || document); } },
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
    films: films,
    toast: toast,
    inline: inline,
    panel: panel,
    sanitize: sanitize,
    toParent: toParent,
    setupStatic: setupStatic,
    editor: editor,
    bindMedia: bindMedia,
    domList: domList,
    TIME_FMT: TIME_FMT,
    /** Nom français d'une couleur (« #F3CFD6 » → « Rose poudré ») */
    colorName: colorName,
    /** Palette de couleurs (dress code) lue dans la page : { draw(), group() } pour l'éditeur */
    palette: palette,
    segment: segment,
    musicEditor: musicEditor,
    musicPlayer: musicPlayer,
    date: eventDate,
    /** Horodatage de l'événement pour les comptes à rebours */
    target: function (fallback) { var d = eventDate(); return d ? d.getTime() : new Date(fallback).getTime(); },
    fmt: fmt,
    mapsUrl: mapsUrl,
    mapsHref: mapsHref,
    placeLink: placeLink,
    mapsLinkField: mapsLinkField,
    mapsCard: mapsCard,
    onSettings: function (fn) { settingsListeners.push(fn); },
    /** Toute modification faite dans l'éditeur (le modèle redessine ses parties calculées) */
    onChange: function (fn) { changeListeners.push(fn); },
    /** Liste dessinée par le modèle (setupStatic, option dataLists) */
    items: function (name) { return (state && state.lists && state.lists[name]) || []; },
    name: nameOf,
    /** Photo ou vidéo choisie pour une clé (sinon l'adresse d'origine) */
    media: function (key, fallback) { return (state && state.media && state.media[key]) || fallback; },
    /** Feuille de style appliquée seulement en mode édition */
    editCss: function (css) {
      if (!EDIT) return;
      var st = document.createElement("style");
      st.textContent = css;
      (document.head || document.documentElement).appendChild(st);
    },
  };
})();
