"use server";

import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { createClient as createServerClient } from "@/utils/supabase/server";
import { revalidatePath } from "next/cache";

export type AgendaTag = "jour-j" | "rdv" | "preparatif";

export interface AgendaItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  location?: string;
  note?: string;
  tag: AgendaTag;
  done: boolean;
}

export interface EventAgendaInfo {
  id: string;
  name: string;
  type?: string;
  date?: string;
  time?: string;
  location?: string;
}

async function verifyEventOwnership(eventId: string) {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Non authentifié." };

  const admin = getSupabaseAdmin();
  const [{ data: ev }, { data: profile }] = await Promise.all([
    admin
      .from("events")
      .select("id, client_id, name, type, date, time, location, event_details")
      .eq("id", eventId)
      .maybeSingle(),
    admin.from("profiles").select("role").eq("id", user.id).maybeSingle(),
  ]);

  if (!ev) return { ok: false as const, error: "Événement introuvable." };
  if (ev.client_id !== user.id && profile?.role !== "admin") {
    return { ok: false as const, error: "Accès non autorisé." };
  }
  return { ok: true as const, ev, admin };
}

export async function getEventAgendaAction(eventId: string): Promise<{
  success: boolean;
  event: EventAgendaInfo | null;
  items: AgendaItem[];
  error?: string;
}> {
  try {
    const check = await verifyEventOwnership(eventId);
    if (!check.ok) {
      return { success: false, event: null, items: [], error: check.error };
    }

    const { ev } = check;
    const details =
      ev.event_details && typeof ev.event_details === "object"
        ? (ev.event_details as Record<string, any>)
        : {};
    const rawItems = Array.isArray(details.agenda_items) ? details.agenda_items : [];

    const items: AgendaItem[] = rawItems
      .filter((it: any) => it && typeof it === "object" && typeof it.title === "string")
      .map((it: any) => ({
        id: String(it.id || crypto.randomUUID()),
        title: String(it.title),
        date: String(it.date || ev.date || new Date().toISOString().split("T")[0]),
        time: it.time ? String(it.time) : "",
        location: it.location ? String(it.location) : "",
        note: it.note ? String(it.note) : "",
        tag: (["jour-j", "rdv", "preparatif"].includes(it.tag) ? it.tag : "preparatif") as AgendaTag,
        done: Boolean(it.done),
      }));

    return {
      success: true,
      event: {
        id: ev.id,
        name: ev.name,
        type: ev.type || undefined,
        date: ev.date || undefined,
        time: ev.time || undefined,
        location: ev.location || undefined,
      },
      items,
    };
  } catch (err: any) {
    console.error("getEventAgendaAction error:", err);
    return { success: false, event: null, items: [], error: err?.message || "Erreur chargement agenda" };
  }
}

export async function saveEventAgendaAction(
  eventId: string,
  items: AgendaItem[]
): Promise<{ success: boolean; error?: string }> {
  try {
    const check = await verifyEventOwnership(eventId);
    if (!check.ok) {
      return { success: false, error: check.error };
    }

    const { ev, admin } = check;
    const currentDetails =
      ev.event_details && typeof ev.event_details === "object"
        ? (ev.event_details as Record<string, any>)
        : {};

    const cleanItems: AgendaItem[] = items.map((it) => ({
      id: String(it.id || crypto.randomUUID()),
      title: String(it.title || "").trim().slice(0, 140),
      date: String(it.date || "").trim(),
      time: it.time ? String(it.time).trim().slice(0, 10) : "",
      location: it.location ? String(it.location).trim().slice(0, 140) : "",
      note: it.note ? String(it.note).trim().slice(0, 400) : "",
      tag: (["jour-j", "rdv", "preparatif"].includes(it.tag) ? it.tag : "preparatif") as AgendaTag,
      done: Boolean(it.done),
    }));

    const { error } = await admin
      .from("events")
      .update({
        event_details: {
          ...currentDetails,
          agenda_items: cleanItems,
        },
      })
      .eq("id", eventId);

    if (error) {
      console.error("saveEventAgendaAction update error:", error);
      return { success: false, error: error.message };
    }

    revalidatePath(`/dashboard/events/${eventId}/agenda`);
    revalidatePath(`/dashboard/events/${eventId}`);
    return { success: true };
  } catch (err: any) {
    console.error("saveEventAgendaAction unexpected error:", err);
    return { success: false, error: err?.message || "Impossible d'enregistrer l'agenda" };
  }
}
