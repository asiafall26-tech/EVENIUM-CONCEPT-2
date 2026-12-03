"use client";

import { useEffect, useRef, useState } from "react";
import { X, Layers, Eye, Save, Send, Loader2, Check } from "lucide-react";
import type { CustomModelRow } from "@/lib/customModels";

interface Props {
  model: CustomModelRow;
  onClose: () => void;
  /** Brouillon (non visible sur le site) */
  onSave: (patch: Partial<CustomModelRow>) => Promise<void>;
  /** Mise en ligne : devient le contenu de départ du modèle partout sur le site */
  onPublish: (patch: Partial<CustomModelRow>) => Promise<void>;
}

const adminDraftKey = (slug: string) => `evenium-admin-${slug}-draft-v1`;

/**
 * Studio des modèles : le même éditeur que les clients (mode ?studio=1&admin=1 du modèle).
 * Ce qui est publié ici sert de base à la démo, à la galerie et au tunnel d'achat.
 */
export default function AdminModelStudio({ model, onClose, onSave, onPublish }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const configRef = useRef<unknown>(null);
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [working, setWorking] = useState<"save" | "publish" | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  // Le studio repart toujours de ce qui est enregistré en base (brouillon admin, sinon version publiée)
  const [src] = useState(() => {
    try { localStorage.removeItem(adminDraftKey(model.slug)); } catch { }
    return `/m/${model.slug}/${model.entry || "index.html"}?studio=1&admin=1&t=${Date.now()}`;
  });

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== iframeRef.current?.contentWindow || !e.data) return;
      const m = e.data;
      if (m.type === "loy:ready") setReady(true);
      else if (m.type === "loy:busy") setBusy(Math.max(0, Number(m.busy) || 0));
      else if (m.type === "evenium:content-change" && m.content?.config) {
        if (configRef.current && JSON.stringify(configRef.current) !== JSON.stringify(m.content.config)) setDirty(true);
        configRef.current = m.content.config;
        setReady(true);
      }
    };
    window.addEventListener("message", onMessage);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("message", onMessage);
      document.body.style.overflow = prev;
    };
  }, []);

  const switchTab = (t: "edit" | "preview") => {
    setTab(t);
    iframeRef.current?.contentWindow?.postMessage({ type: "loy:tab", tab: t }, window.location.origin);
  };

  const run = async (kind: "save" | "publish") => {
    if (!configRef.current || busy > 0) return;
    setWorking(kind);
    setNotice(null);
    try {
      const content = { config: configRef.current } as CustomModelRow["content"];
      if (kind === "save") await onSave({ draft_content: content });
      else {
        await onPublish({ content, draft_content: null });
        try { localStorage.removeItem(adminDraftKey(model.slug)); } catch { }
      }
      setDirty(false);
      setNotice({ ok: true, text: kind === "save" ? "Brouillon enregistré." : "Publié : le site et le tunnel d'achat utilisent cette version." });
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : "Enregistrement impossible." });
    } finally {
      setWorking(null);
    }
  };

  const close = () => {
    if (dirty && !confirm("Des modifications ne sont pas enregistrées. Fermer quand même ?")) return;
    try { localStorage.removeItem(adminDraftKey(model.slug)); } catch { }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[120] bg-[#0e0a08] flex flex-col">
      <header
        className="shrink-0 bg-[#13090C] border-b border-black/50 px-2.5 sm:px-5 flex items-center gap-2 sm:gap-3"
        style={{
          paddingTop: "max(env(safe-area-inset-top, 0px), 10px)",
          paddingBottom: "10px",
          minHeight: "calc(3.5rem + env(safe-area-inset-top, 0px))",
        }}
      >
        <button
          type="button"
          onClick={close}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/20 shrink-0"
        >
          <X size={14} /> <span className="hidden sm:inline">Fermer</span>
        </button>
        <p className="hidden lg:block font-serif text-white text-sm truncate max-w-[220px]">{model.name}</p>

        <div className="flex-1 flex justify-center min-w-0">
          <div className="inline-flex items-center p-1 rounded-full bg-white/10 border border-white/15">
            {([
              { id: "edit", label: "Modifier en ligne", short: "Modifier", Icon: Layers },
              { id: "preview", label: "Aperçu", short: "Aperçu", Icon: Eye },
            ] as const).map(({ id, label, short, Icon }) => (
              <button
                key={id}
                type="button"
                disabled={!ready}
                onClick={() => switchTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-semibold transition-all disabled:opacity-50 ${tab === id ? "bg-white text-[#13090C] shadow" : "text-white/80 hover:text-white"}`}
              >
                <Icon size={14} />
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{short}</span>
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => run("save")}
          disabled={!ready || busy > 0 || working !== null}
          className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold border border-white/20 disabled:opacity-50 shrink-0"
        >
          {working === "save" ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          <span className="hidden sm:inline">Enregistrer</span>
        </button>
        <button
          type="button"
          onClick={() => run("publish")}
          disabled={!ready || busy > 0 || working !== null}
          className="inline-flex items-center gap-1.5 px-3 sm:px-5 py-2 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F3E5AB] to-[#D4AF37] text-black text-xs sm:text-sm font-extrabold disabled:opacity-60 shrink-0"
        >
          {working === "publish" ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          <span>{busy > 0 ? "Envoi…" : "Publier"}</span>
        </button>
      </header>

      {notice && (
        <div className={`shrink-0 px-4 py-2 text-xs sm:text-sm font-medium flex items-center gap-2 ${notice.ok ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-800"}`}>
          {notice.ok && <Check size={15} />} {notice.text}
        </div>
      )}

      <iframe ref={iframeRef} src={src} title={model.name} className="flex-1 w-full border-0 bg-white" allow="autoplay; fullscreen" />
    </div>
  );
}
