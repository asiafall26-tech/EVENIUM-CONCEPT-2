"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  Trash2,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { AudioTrimmer } from "@/components/media/AudioTrimmer";
import { uploadMedia } from "@/utils/uploadMedia";
import { isVideoFile, videoToMp3 } from "@/utils/videoToMp3";
import { bindSegment, cleanRange, formatTime, syncSegment, withAudioFragment } from "@/utils/audioSegment";
import { createTrack, deleteTrack, getAllTracks, reorderTracks, updateTrack } from "@/app/actions/musicLibrary";
import { ALL_EVENTS, MUSIC_CATEGORIES, joinTrackEvents, trackEvents, type LibraryTrack } from "@/data/musicLibrary";

const inputCls =
  "w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#b8924a]/40 focus:bg-white";

interface UploadItem {
  name: string;
  status: "converting" | "uploading" | "done" | "error";
  progress?: number;
  error?: string;
}

function fileDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    a.preload = "metadata";
    a.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(a.duration) ? Math.round(a.duration * 10) / 10 : null);
    };
    a.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    a.src = url;
  });
}

const prettyTitle = (fileName: string) =>
  fileName
    .replace(/\.[^/.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\w/, (c) => c.toUpperCase());

export default function AdminSoundBankPage() {
  const [tracks, setTracks] = useState<LibraryTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("Toutes");
  const [query, setQuery] = useState("");
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [editing, setEditing] = useState<LibraryTrack | null>(null);
  const [saving, setSaving] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const unbindRef = useRef<(() => void) | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const showToast = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3500);
  };

  const load = async () => {
    const res = await getAllTracks();
    setTracks(res.data);
    setError(res.error);
    setLoading(false);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    return () => {
      audioRef.current?.pause();
      unbindRef.current?.();
    };
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tracks.filter(
      (t) =>
        (filter === "Toutes" || trackEvents(t).includes(filter)) &&
        (!q || t.title.toLowerCase().includes(q) || (t.artist ?? "").toLowerCase().includes(q)),
    );
  }, [tracks, filter, query]);

  const importFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter(
      (f) => f.type.startsWith("audio/") || /\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(f.name) || isVideoFile(f),
    );
    if (!list.length) return;
    setUploads((u) => [
      ...list.map((f) => ({
        name: f.name,
        status: (isVideoFile(f) ? "converting" : "uploading") as UploadItem["status"],
      })),
      ...u,
    ]);
    const setStatus = (name: string, patch: Partial<UploadItem>) =>
      setUploads((u) => u.map((x) => (x.name === name ? { ...x, ...patch } : x)));

    for (const source of list) {
      let file = source;
      if (isVideoFile(source)) {
        try {
          file = await videoToMp3(source, (progress) => setStatus(source.name, { progress }));
        } catch (e) {
          setStatus(source.name, { status: "error", error: e instanceof Error ? e.message : "Conversion impossible." });
          continue;
        }
        setStatus(source.name, { status: "uploading" });
      }
      const [duration, up] = await Promise.all([fileDuration(file), uploadMedia(file, "library")]);
      if (!up.success || !up.url) {
        setStatus(source.name, { status: "error", error: up.error });
        continue;
      }
      const res = await createTrack({
        title: prettyTitle(file.name),
        audio_url: up.url,
        storage_path: up.path ?? null,
        duration,
        category: "Mariage",
      });
      if (res.error || !res.data) {
        setStatus(source.name, { status: "error", error: res.error });
      } else {
        setStatus(source.name, { status: "done" });
        setTracks((t) => [...t, res.data!]);
        showToast(true, `« ${res.data.title} » ajouté.`);
      }
    }
  };

  const stopAudio = () => {
    audioRef.current?.pause();
    unbindRef.current?.();
    unbindRef.current = null;
    setPlayingId(null);
  };

  const togglePlay = (t: LibraryTrack) => {
    if (playingId === t.id) {
      stopAudio();
      return;
    }
    stopAudio();
    const range = cleanRange(t.excerpt_start, t.excerpt_end);
    const a = new Audio(withAudioFragment(t.audio_url, range.start, range.end));
    a.preload = "auto";
    unbindRef.current = bindSegment(a, () => range, {
      loop: false,
      onSegmentEnd: () => stopAudio(),
    });
    a.onended = () => stopAudio();
    audioRef.current = a;
    syncSegment(a);
    a.play()
      .then(() => {
        syncSegment(a);
        setPlayingId(t.id);
      })
      .catch(() => setPlayingId(null));
  };

  const patchTrack = async (t: LibraryTrack, patch: Partial<LibraryTrack>) => {
    setTracks((list) => list.map((x) => (x.id === t.id ? { ...x, ...patch } : x)));
    const res = await updateTrack(t.id, patch);
    if (res.error) {
      showToast(false, res.error);
      load();
    } else if (typeof patch.is_active === "boolean") {
      showToast(true, patch.is_active ? "Audio visible aux clients." : "Audio masqué.");
    }
  };

  const move = async (t: LibraryTrack, dir: -1 | 1) => {
    const i = tracks.findIndex((x) => x.id === t.id);
    const j = i + dir;
    if (j < 0 || j >= tracks.length) return;
    const next = [...tracks];
    [next[i], next[j]] = [next[j], next[i]];
    setTracks(next);
    const res = await reorderTracks(next.map((x) => x.id));
    if (res.error) showToast(false, res.error);
  };

  const remove = async (t: LibraryTrack) => {
    if (!confirm(`Supprimer « ${t.title} » définitivement ?`)) return;
    if (playingId === t.id) stopAudio();
    const res = await deleteTrack(t.id);
    if (res.error) showToast(false, res.error);
    else {
      setTracks((list) => list.filter((x) => x.id !== t.id));
      showToast(true, "Audio supprimé.");
    }
  };

  const saveEditing = async () => {
    if (!editing) return;
    setSaving(true);
    const { id, title, artist, category, excerpt_start, excerpt_end, is_active } = editing;
    const res = await updateTrack(id, { title, artist, category, excerpt_start, excerpt_end, is_active });
    setSaving(false);
    if (res.error || !res.data) return showToast(false, res.error || "Erreur d'enregistrement.");
    setTracks((list) => list.map((x) => (x.id === id ? res.data! : x)));
    setEditing(null);
    showToast(true, "Modifications enregistrées.");
  };

  const activeCount = tracks.filter((t) => t.is_active).length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-5 animate-in fade-in duration-300">
      {/* EN-TÊTE COURT */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-gray-950 flex items-center gap-2">
            <Music size={24} className="text-[#b8924a]" />
            Audio
          </h1>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#faf7f2] border border-[#eadfca] text-[#7a5e2b]">
            {activeCount}/{tracks.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
          >
            <Plus size={14} /> Ajouter
          </button>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              load();
            }}
            aria-label="Actualiser"
            className="p-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 cursor-pointer"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* TOAST */}
      {toast && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-2 ${
            toast.ok ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {toast.ok ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
          <span>{toast.text}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ZONE IMPORT COMPACTE */}
      <input
        ref={fileRef}
        type="file"
        accept="audio/*,video/*,.mp3,.m4a,.wav,.mp4,.mov,.webm"
        multiple
        className="hidden"
        onChange={(e) => e.target.files && importFiles(e.target.files).then(() => (e.target.value = ""))}
      />
      <div
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          importFiles(e.dataTransfer.files);
        }}
        className={`cursor-pointer rounded-2xl border-2 border-dashed px-4 py-3.5 sm:py-5 flex items-center justify-center gap-3 transition-colors ${
          dragOver ? "border-[#b8924a] bg-[#fbf7f0]" : "border-gray-200 bg-white hover:border-[#b8924a]/60"
        }`}
      >
        <div className="w-10 h-10 rounded-xl bg-[#efe6d6] text-[#8f6f33] flex items-center justify-center shrink-0">
          <UploadCloud size={20} />
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-bold text-gray-900">Importer un fichier audio ou vidéo</p>
          <p className="text-[11px] text-gray-500">MP3, M4A, WAV ou MP4/MOV (converti en MP3)</p>
        </div>
      </div>

      {/* PROGRESSION IMPORTS */}
      {uploads.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
          {uploads.slice(0, 6).map((u, i) => (
            <div key={`${u.name}-${i}`} className="px-3.5 py-2.5 flex items-center gap-2.5 text-xs">
              {(u.status === "uploading" || u.status === "converting") && <Loader2 size={14} className="animate-spin text-[#8f6f33] shrink-0" />}
              {u.status === "done" && <CheckCircle size={14} className="text-emerald-600 shrink-0" />}
              {u.status === "error" && <AlertCircle size={14} className="text-red-600 shrink-0" />}
              <span className="truncate flex-1 font-medium text-gray-800">{u.name}</span>
              <span className={u.status === "error" ? "text-red-600" : "text-gray-400"}>
                {u.status === "converting"
                  ? `MP3 ${u.progress ?? 0}%`
                  : u.status === "uploading"
                    ? "Envoi…"
                    : u.status === "done"
                      ? "Ajouté"
                      : u.error}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* RECHERCHE & FILTRES */}
      <div className="bg-white rounded-2xl border border-gray-200/90 p-3 space-y-2.5">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200">
          <Search size={15} className="text-gray-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un titre ou artiste..."
            className="w-full bg-transparent text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="text-gray-400 hover:text-gray-700 cursor-pointer">
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {["Toutes", ...MUSIC_CATEGORIES].map((c) => {
            const active = filter === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setFilter(c)}
                style={active ? { backgroundColor: "#1c140e", color: "#f0d999", borderColor: "#1c140e" } : undefined}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active ? "" : "bg-gray-50 border-gray-200 text-gray-700"
                }`}
              >
                {c === ALL_EVENTS ? "Tous" : c}
              </button>
            );
          })}
        </div>
      </div>

      {/* LISTE EN CARTES AÉRÉES (ERGONOMIE SMARTPHONE) */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center">
          <Loader2 className="w-6 h-6 mx-auto text-[#b8924a] animate-spin" />
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-1.5">
          <Music size={30} className="mx-auto text-gray-300" />
          <p className="text-sm font-semibold text-gray-700">Aucun audio trouvé.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((t) => {
            const index = tracks.findIndex((x) => x.id === t.id);
            const hasExcerpt = t.excerpt_start > 0 || t.excerpt_end > 0;
            const isPlaying = playingId === t.id;

            return (
              <div
                key={t.id}
                className={`bg-white rounded-2xl border border-gray-200/90 p-3.5 sm:p-4 space-y-3 transition-opacity ${
                  t.is_active ? "" : "opacity-60"
                }`}
              >
                {/* Haut : Play + Infos */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => togglePlay(t)}
                    aria-label={isPlaying ? "Arrêter" : "Écouter"}
                    style={isPlaying ? { backgroundColor: "#1c140e", color: "#f0d999" } : undefined}
                    className={`w-12 h-12 shrink-0 rounded-2xl flex items-center justify-center transition-colors cursor-pointer ${
                      isPlaying ? "" : "bg-[#efe6d6] text-[#7a5e2b] hover:bg-[#e4d8c4]"
                    }`}
                  >
                    {isPlaying ? <Pause size={18} /> : <Play size={18} className="ml-0.5" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-sm sm:text-base text-gray-950 truncate">{t.title}</p>
                    <p className="text-xs text-gray-500 truncate">{t.artist || "Sans artiste"}</p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {trackEvents(t).map((e) => (
                        <span key={e} className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#faf7f2] border border-[#eadfca] text-[#7a5e2b]">
                          {e === ALL_EVENTS ? "Tous" : e}
                        </span>
                      ))}
                      <span className="text-[11px] font-mono text-gray-400">{t.duration ? formatTime(t.duration) : "—"}</span>
                      {hasExcerpt && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                          <Scissors size={10} />
                          {formatTime(t.excerpt_start)}–{t.excerpt_end ? formatTime(t.excerpt_end) : "fin"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bas : Actions tactiles bien espacées */}
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-gray-100">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        stopAudio();
                        setEditing(t);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#faf7f2] border border-[#eadfca] hover:bg-[#f2e8d5] text-[#7a5e2b] text-xs font-bold cursor-pointer"
                    >
                      <Scissors size={13} />
                      Modifier &amp; couper
                    </button>

                    <button
                      type="button"
                      onClick={() => patchTrack(t, { is_active: !t.is_active })}
                      className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        t.is_active
                          ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                          : "bg-gray-50 border-gray-200 text-gray-500"
                      }`}
                    >
                      {t.is_active ? <Eye size={13} /> : <EyeOff size={13} />}
                      <span className="hidden sm:inline">{t.is_active ? "Visible" : "Masqué"}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => move(t, -1)}
                      disabled={index <= 0}
                      aria-label="Monter"
                      className="p-2 rounded-xl border border-gray-200 text-gray-500 hover:text-gray-900 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(t, 1)}
                      disabled={index >= tracks.length - 1}
                      aria-label="Descendre"
                      className="p-2 rounded-xl border border-gray-200 text-gray-500 hover:text-gray-900 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(t)}
                      aria-label="Supprimer"
                      className="p-2 rounded-xl border border-gray-200 text-gray-400 hover:text-red-600 hover:bg-red-50 hover:border-red-200 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODALE ÉDITION & DÉCOUPE (MOBILE-FIRST) */}
      <Modal isOpen={editing !== null} onClose={() => setEditing(null)} title="Modifier l'audio" maxWidth="2xl">
        {editing && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-bold text-gray-700 mb-1">Titre</span>
                <input className={inputCls} value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              </label>
              <label className="block">
                <span className="block text-xs font-bold text-gray-700 mb-1">Artiste</span>
                <input
                  className={inputCls}
                  value={editing.artist ?? ""}
                  onChange={(e) => setEditing({ ...editing, artist: e.target.value || null })}
                  placeholder="Facultatif"
                />
              </label>
            </div>

            <div>
              <span className="block text-xs font-bold text-gray-700 mb-1.5">Catégories</span>
              <div className="flex flex-wrap gap-1.5">
                {MUSIC_CATEGORIES.map((c) => {
                  const current = trackEvents(editing);
                  const on = current.includes(c);
                  const toggle = () => {
                    if (c === ALL_EVENTS) return setEditing({ ...editing, category: ALL_EVENTS });
                    const next = on ? current.filter((x) => x !== c) : [...current.filter((x) => x !== ALL_EVENTS), c];
                    setEditing({ ...editing, category: joinTrackEvents(next) });
                  };
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={toggle}
                      style={on ? { backgroundColor: "#1c140e", color: "#f0d999", borderColor: "#1c140e" } : undefined}
                      className={`px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer ${
                        on ? "" : "bg-gray-50 border-gray-200 text-gray-700"
                      }`}
                    >
                      {c === ALL_EVENTS ? "Tous" : c}
                    </button>
                  );
                })}
              </div>
            </div>

            <AudioTrimmer
              url={editing.audio_url}
              start={editing.excerpt_start}
              end={editing.excerpt_end}
              onChange={(excerpt_start, excerpt_end) => setEditing({ ...editing, excerpt_start, excerpt_end })}
            />

            <label className="flex items-center gap-2.5 text-sm font-medium text-gray-800 cursor-pointer">
              <input
                type="checkbox"
                className="w-4 h-4 accent-[#8f6f33]"
                checked={editing.is_active}
                onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
              />
              Visible pour les clients
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-700 text-xs sm:text-sm font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={saveEditing}
                disabled={saving}
                style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 size={14} className="animate-spin" />} Enregistrer
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
