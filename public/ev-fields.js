/*
 * Evenium — champs plus simples dans les éditeurs propres aux modèles HTML.
 * - Heure : deux listes déroulantes (heures, minutes) au lieu d'une saisie à la main.
 * - Couleur : nom de la teinte en français, et teintes proposées d'un toucher (fini les « #F3CFD6 »).
 * Le champ d'origine reste la source de vérité : il est mis à jour puis reçoit les événements
 * « input » et « change », donc le modèle enregistre exactement comme avant.
 */
(function () {
  if (window.__evFields) return;
  window.__evFields = true;

  var NAMES = [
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
    ["Vert olive", "#708238"], ["Kaki", "#8A8455"], ["Vert émeraude", "#0F7B55"], ["Vert bouteille", "#1E4D2B"], ["Vert sapin", "#2C4A3E"],
    ["Rose nude", "#E5B9B0"], ["Vert pomme", "#8DC63F"], ["Vert", "#3A8F3A"], ["Jaune pâle", "#FBF1B5"], ["Jaune", "#F5D02A"],
    ["Moutarde", "#D4A017"], ["Ocre", "#CC9933"], ["Doré", "#C9A15A"], ["Or", "#D4AF37"], ["Or champagne", "#E3C99A"],
    ["Or rose", "#E8B4A0"], ["Cuivre", "#B87333"], ["Bronze", "#8C6239"], ["Argent", "#C0C0C0"], ["Gris perle", "#DADADA"],
    ["Gris", "#8E8E8E"], ["Anthracite", "#3A3A3A"], ["Noir", "#111111"],
  ];
  var PRESETS = ["Blanc", "Ivoire", "Beige", "Champagne", "Doré", "Rose poudré", "Vieux rose", "Rouge", "Bordeaux", "Lilas",
    "Bleu ciel", "Bleu roi", "Bleu marine", "Vert sauge", "Vert émeraude", "Marron", "Gris", "Noir"];

  function hexOf(v) {
    var s = String(v || "").trim().replace(/^#/, "");
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.replace(/./g, "$&$&");
    return /^[0-9a-f]{6}/i.test(s) ? "#" + s.slice(0, 6).toUpperCase() : "";
  }
  function labOf(hex) {
    var n = parseInt(hex.slice(1), 16);
    var c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (x) { x /= 255; return x > 0.04045 ? Math.pow((x + 0.055) / 1.055, 2.4) : x / 12.92; });
    var X = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047, Y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, Z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
    var f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; };
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  }
  var LAB = null;
  function colorName(v) {
    var hex = hexOf(v);
    if (!hex) return "";
    LAB = LAB || NAMES.map(function (c) { return labOf(c[1]); });
    var l = labOf(hex), best = 0, bd = Infinity;
    LAB.forEach(function (o, i) { var d = Math.pow(l[0] - o[0], 2) + Math.pow(l[1] - o[1], 2) + Math.pow(l[2] - o[2], 2); if (d < bd) { bd = d; best = i; } });
    return NAMES[best][0];
  }
  function hexByName(n) { for (var i = 0; i < NAMES.length; i++) if (NAMES[i][0] === n) return NAMES[i][1]; return ""; }
  var pad = function (n) { return String(n).padStart(2, "0"); };
  window.EVColorName = colorName;

  var CSS =
    ".evf-t{display:inline-flex;align-items:center;gap:6px;max-width:100%}" +
    ".evf-t select{font:inherit;font-size:16px;min-height:42px;min-width:64px;padding:8px 6px;border:1px solid #d8ccc0;border-radius:10px;background:#fff;color:#221812;text-align:center;cursor:pointer}" +
    ".evf-t b{font-weight:700;color:#5a4a40}" +
    ".evf-c{display:block;margin-top:6px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;text-align:left}" +
    ".evf-c .evf-n{display:block;font-size:14px;font-weight:700;color:#221812;line-height:1.2}" +
    ".evf-c .evf-h{display:block;font-size:11.5px;color:#6b5a50;margin:1px 0 6px;line-height:1.25}" +
    ".evf-c .evf-p{display:flex;flex-wrap:wrap;gap:6px}" +
    ".evf-c .evf-p button{width:24px;height:24px;border-radius:50%;border:1px solid rgba(0,0,0,.2);padding:0;margin:0;cursor:pointer;min-width:0;min-height:0}" +
    ".evf-c .evf-p button.on{box-shadow:0 0 0 2px #fff,0 0 0 4px #7d5f27}";

  var proto = window.HTMLInputElement && HTMLInputElement.prototype;
  var desc = proto && Object.getOwnPropertyDescriptor(proto, "value");
  function setNative(input, v) { if (desc && desc.set) desc.set.call(input, v); else input.value = v; }
  function getNative(input) { return desc && desc.get ? desc.get.call(input) : input.value; }
  function fire(input) {
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
  /** Le modèle peut changer la valeur du champ par script : l'affichage suit */
  function watchValue(input, onSet) {
    if (!desc || !desc.set) return;
    try {
      Object.defineProperty(input, "value", {
        configurable: true,
        get: function () { return getNative(input); },
        set: function (v) { setNative(input, v); onSet(); },
      });
    } catch (e) { }
  }

  function enhanceTime(input) {
    input.setAttribute("data-evf", "1");
    var box = document.createElement("span");
    box.className = "evf-t";
    var hs = document.createElement("select"), ms = document.createElement("select"), b = document.createElement("b");
    hs.setAttribute("aria-label", "Heure");
    ms.setAttribute("aria-label", "Minutes");
    b.textContent = "h";
    box.appendChild(hs); box.appendChild(b); box.appendChild(ms);
    function paint() {
      var m = String(getNative(input) || "").match(/^(\d{1,2}):(\d{2})/);
      var hh = m ? pad(m[1]) : "", mm = m ? pad(m[2]) : "";
      var h = hh ? "" : '<option value="" selected>--</option>';
      for (var i = 0; i < 24; i++) h += '<option value="' + pad(i) + '"' + (pad(i) === hh ? " selected" : "") + ">" + pad(i) + "</option>";
      hs.innerHTML = h;
      var mins = [];
      for (var j = 0; j < 60; j += 5) mins.push(pad(j));
      if (mm && mins.indexOf(mm) < 0) { mins.push(mm); mins.sort(); }
      ms.innerHTML = mins.map(function (x) { return '<option value="' + x + '"' + (x === (mm || "00") ? " selected" : "") + ">" + x + "</option>"; }).join("");
    }
    function commit(fromMin) {
      if (fromMin && !hs.value) hs.value = "12";
      var v = hs.value ? hs.value + ":" + (ms.value || "00") : "";
      setNative(input, v);
      var blank = hs.querySelector('option[value=""]');
      if (blank && hs.value) blank.remove();
      fire(input);
    }
    hs.addEventListener("change", function () { commit(false); });
    ms.addEventListener("change", function () { commit(true); });
    // Le focus du modèle (ex. montrer l'étape concernée) suit les listes
    hs.addEventListener("focus", function () { input.dispatchEvent(new Event("focus")); });
    paint();
    watchValue(input, paint);
    input.style.display = "none";
    input.parentNode.insertBefore(box, input.nextSibling);
  }

  function enhanceColor(input) {
    input.setAttribute("data-evf", "1");
    var box = document.createElement("span");
    box.className = "evf-c";
    var name = document.createElement("span"), hint = document.createElement("span"), pre = document.createElement("span");
    name.className = "evf-n"; hint.className = "evf-h"; pre.className = "evf-p";
    hint.textContent = "Touchez une teinte, ou la pastille pour une teinte sur mesure";
    PRESETS.forEach(function (n) {
      var bt = document.createElement("button");
      bt.type = "button";
      bt.title = n;
      bt.setAttribute("aria-label", n);
      bt.setAttribute("data-v", hexByName(n));
      bt.style.background = hexByName(n);
      bt.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        setNative(input, hexByName(n).toLowerCase());
        paint();
        fire(input);
      });
      pre.appendChild(bt);
    });
    box.appendChild(name); box.appendChild(hint); box.appendChild(pre);
    function paint() {
      var hex = hexOf(getNative(input));
      name.textContent = colorName(hex);
      Array.prototype.forEach.call(pre.children, function (bt) { bt.classList.toggle("on", bt.getAttribute("data-v") === hex); });
    }
    input.addEventListener("input", paint);
    input.addEventListener("change", paint);
    paint();
    watchValue(input, paint);
    // Pastille de couleur assez grande pour être vue et touchée
    if (input.offsetWidth && input.offsetWidth < 40) { input.style.width = "44px"; input.style.height = "44px"; }
    input.style.cursor = "pointer";
    // Rangée « pastille + nom de la couleur » : les infos passent en dessous
    var row = input.parentNode;
    var host = row && /swrow|row/.test(row.className || "") && row.parentNode ? row : input;
    host.parentNode.insertBefore(box, host.nextSibling);
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    var list = root.matches && root.matches("input") ? [root] : root.querySelectorAll('input[type="time"]:not([data-evf]),input[type="color"]:not([data-evf])');
    Array.prototype.forEach.call(list, function (input) {
      if (input.hasAttribute("data-evf") || !input.parentNode) return;
      if (input.type === "time") enhanceTime(input);
      else if (input.type === "color") enhanceColor(input);
    });
  }
  function start() {
    var st = document.createElement("style");
    st.id = "ev-fields-css";
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
    scan(document);
    // Les panneaux des modèles se redessinent souvent : les nouveaux champs sont repris aussitôt
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      (window.queueMicrotask || setTimeout)(function () { pending = false; scan(document); });
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
