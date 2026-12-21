"use server";

import { createClient } from "@supabase/supabase-js";
import { revalidatePath, unstable_noStore as noStore } from "next/cache";
import fs from "fs";
import { computeEventDates } from "@/utils/date-helpers";
import { invitationPrice } from "@/lib/payments/pricing";

export async function saveDebugData(data: any) {
  try {
    fs.writeFileSync('debug_prestataires.json', JSON.stringify(data, null, 2));
  } catch (e) {}
}

export async function createProviderAccount(formData: FormData) {
  const companyName = formData.get("companyName") as string;
  const email = formData.get("email") as string;
  
  // Types d'événements, prestations et zones : renseignés par le prestataire à sa première connexion
  if (!companyName || !email) {
    return { error: "Tous les champs sont requis." };
  }

  // 1. Initialiser le client Supabase avec la clé Service Role (Admin)
  // Cela permet de créer des utilisateurs sans modifier la session de l'admin actuel.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  
  if (!supabaseServiceKey) {
    return { error: "Configuration serveur manquante (Service Role Key)." };
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });

  // 2. Générer un mot de passe temporaire robuste
  const tempPassword = `EvNm-${Math.random().toString(36).slice(-6)}${Math.floor(Math.random() * 100)}!`;

  try {
    // 3. Créer l'utilisateur dans Supabase Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: email,
      password: tempPassword,
      email_confirm: true, // Auto-confirm email
      user_metadata: {
        full_name: companyName,
        role: "prestataire"
      }
    });

    if (authError) throw authError;

    const newUserId = authData.user.id;

    // 4. Mettre à jour (ou insérer) le profil dans la table 'profiles'
    // L'utilisation de upsert évite l'erreur "duplicate key" si Supabase a un trigger automatique.
    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .upsert({
        id: newUserId,
        full_name: companyName,
        email: email,
        role: "prestataire", // This is the role saved in DB
        is_evenium_certified: true // Important: This marks them as an Evenium Certified Partner
      });

    if (profileError) {
      // Rollback (delete auth user) if profile insertion fails
      await supabaseAdmin.auth.admin.deleteUser(newUserId);
      throw profileError;
    }

    return { 
      success: true, 
      credentials: {
        email: email,
        password: tempPassword
      }
    };

  } catch (error: any) {
    return { error: error.message || "Erreur lors de la création du prestataire." };
  }
}

export async function resetProviderPassword(userId: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  
  if (!supabaseServiceKey) return { error: "Configuration serveur manquante." };

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const tempPassword = `EvNm-${Math.random().toString(36).slice(-6)}${Math.floor(Math.random() * 100)}!`;

  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    password: tempPassword
  });

  if (error) return { error: error.message };

  return { success: true, newPassword: tempPassword };
}

export async function toggleUserSuspension(userId: string, currentStatus: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  
  if (!supabaseServiceKey) return { error: "Configuration serveur manquante." };

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  try {
    const newStatus = currentStatus === 'actif' ? 'suspendu' : 'actif';
    
    // Update auth user if you want to actually ban them in Supabase Auth
    // The ban_duration is a string like "8760h" for 1 year.
    const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(
      userId,
      { ban_duration: newStatus === 'suspendu' ? '87600h' : 'none' }
    );
    if (banError) throw banError;
    
    return { success: true, status: newStatus };
  } catch (error: any) {
    return { error: error.message };
  }
}


export async function getPrestataires() {
  noStore();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  
  if (!supabaseServiceKey) return { data: [], error: "Configuration serveur manquante." };

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data: profiles, error } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('role', 'prestataire');

  if (error || !profiles) return { data: [], error: error?.message };

  // Fetch statistics for each provider (e.g. accepted devis)
  const { data: devis } = await supabaseAdmin
    .from('demandes_devis')
    .select('prestataire_id, status');

  const enrichedProfiles = profiles.map(profile => {
    const providerDevis = (devis || []).filter(d => d.prestataire_id === profile.id);
    const acceptedCount = providerDevis.filter(d => d.status === 'Accepté').length;
    const totalCount = providerDevis.length;

    return {
      ...profile,
      events_count: acceptedCount,
      total_devis: totalCount
    };
  });

  return { data: enrichedProfiles, error: null };
}

export async function toggleProviderBadge(userId: string, currentCertified: boolean) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  
  if (!supabaseServiceKey) return { error: "Configuration serveur manquante." };

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  try {
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ is_evenium_certified: !currentCertified })
      .eq("id", userId);
      
    if (error) throw error;
    
    return { success: true, certified: !currentCertified };
  } catch (error: any) {
    return { error: error.message };
  }
}

export async function deleteUserAccount(userId: string) {
  const { performFullUserDeletion } = await import("@/utils/supabase/delete-user");
  const result = await performFullUserDeletion(userId);

  if (!result.success) {
    return { error: result.error || "Erreur lors de la suppression du compte." };
  }

  revalidatePath("/admin/utilisateurs");
  revalidatePath("/admin/prestataires");
  return { success: true };
}

export interface ClientInvoiceSummary {
  id: string;
  referenceCode: string;
  amount: number;
  method: string;
  status: "pending" | "completed" | "failed";
  label: string;
  targetId: string;
  purpose: string;
  createdAt: string;
  paidAt: string | null;
  submittedAt: string | null;
  senderPhone: string | null;
}

export interface AdminClientRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: string;
  is_active: boolean;
  is_suspended: boolean;
  created_at: string;
  events_count: number;
  total_budget: number;
  latest_event_id: string | null;
  latest_event_name: string;
  plan: string;
  format: string;
  model_id: string | null;
  model_name: string;
  model_thumbnail: string | null;
  models_used: string[];
  purchase_amount: number;
  pending_amount: number;
  purchase_status: "Payé" | "En attente" | "Refusé" | "Aucun achat";
  payment_method: string | null;
  latest_invoice_ref: string | null;
  invoice_refs: string[];
  invoices: ClientInvoiceSummary[];
  events: Array<{
    id: string;
    name: string;
    type?: string;
    date?: string;
    plan?: string;
    format?: string;
    invitation_model_id?: string | null;
    model_name: string;
    created_at?: string;
  }>;
}

export async function getClientsWithStats(): Promise<{ data: AdminClientRow[]; error: string | null }> {
  noStore();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  if (!supabaseServiceKey) return { data: [], error: "Configuration serveur manquante." };

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const [
    profilesRes,
    eventsRes,
    paymentsRes,
    authUsersRes,
    modelNamesMap,
    modelPrices,
  ] = await Promise.all([
    supabaseAdmin.from("profiles").select("*").order("created_at", { ascending: false }),
    supabaseAdmin.from("events").select("*").order("created_at", { ascending: false }),
    supabaseAdmin
      .from("paiements")
      .select("id, user_id, purpose, target_id, label, amount, method, status, customer_name, customer_email, customer_phone, created_at, paid_at, meta")
      .order("created_at", { ascending: false })
      .limit(1000),
    supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 500 }).catch(() => ({ data: { users: [] }, error: null })),
    import("@/lib/payments/modelLabel").then((m) => m.fetchAdminModelNamesMap(supabaseAdmin)),
    import("@/lib/modelPricing").then((m) => m.fetchModelPrices(supabaseAdmin, true)),
  ]);

  if (profilesRes.error && !profilesRes.data) {
    return { data: [], error: profilesRes.error.message };
  }

  const allProfiles = profilesRes.data || [];
  const events = eventsRes.data || [];
  const authUsers = authUsersRes?.data?.users || [];
  const authById = new Map(authUsers.map((u) => [u.id, u]));

  // Exclure strictement les paiements mis à la corbeille
  const activePayments = (paymentsRes.data || []).filter((p: any) => {
    const meta = (p.meta || {}) as Record<string, unknown>;
    return !meta.trashed;
  });

  const [{ getInvitationModelThumbnail }, { resolveModelNameFromMap }, { PAYMENT_METHOD_LABEL }] = await Promise.all([
    import("@/data/mock/invitations"),
    import("@/lib/payments/modelLabel"),
    import("@/lib/payments/pricing"),
  ]);

  const makeRef = (id: string) => `EV-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;

  // Liste unifiée des clients (profiles + auth users non-admin/non-prestataire + éventuels client_id d'événements)
  const clientsMap = new Map<string, any>();

  for (const p of allProfiles) {
    if (p.role === "prestataire" || p.role === "admin") continue;
    const authUser = authById.get(p.id);
    const bannedUntil = (authUser as { banned_until?: string | null } | undefined)?.banned_until;
    const isSuspended =
      p.is_active === false ||
      Boolean(bannedUntil && new Date(bannedUntil).getTime() > Date.now());

    clientsMap.set(p.id, {
      ...p,
      email: p.email || authUser?.email || "",
      full_name: p.full_name || authUser?.user_metadata?.full_name || p.email?.split("@")[0] || "Client Organisateur",
      phone: p.phone || (authUser?.user_metadata?.phone as string) || "",
      is_suspended: isSuspended,
    });
  }

  // Ajouter les utilisateurs Auth récents qui n'auraient pas encore de ligne dans profiles
  for (const u of authUsers) {
    const role = String(u.user_metadata?.role || "client").toLowerCase();
    if (role === "admin" || role === "prestataire") continue;
    if (u.email?.toLowerCase() === "saasevenium@gmail.com") continue;
    if (!clientsMap.has(u.id)) {
      const bannedUntil = (u as { banned_until?: string | null }).banned_until;
      clientsMap.set(u.id, {
        id: u.id,
        full_name: (u.user_metadata?.full_name as string) || u.email?.split("@")[0] || "Client Organisateur",
        email: u.email || "",
        phone: (u.user_metadata?.phone as string) || u.phone || "",
        role: "client",
        is_active: true,
        is_suspended: Boolean(bannedUntil && new Date(bannedUntil).getTime() > Date.now()),
        created_at: u.created_at || new Date().toISOString(),
      });
    }
  }

  // S'assurer qu'aucun client ayant créé un événement n'est omis
  for (const e of events) {
    if (e.client_id && !clientsMap.has(e.client_id)) {
      // Vérifier si cet ID appartient à un admin ou prestataire
      const existingRole = allProfiles.find((p) => p.id === e.client_id)?.role;
      if (existingRole === "admin" || existingRole === "prestataire") continue;
      clientsMap.set(e.client_id, {
        id: e.client_id,
        full_name: (e as any).client_name || `Client #${String(e.client_id).slice(0, 6)}`,
        email: (e as any).client_email || "",
        phone: (e as any).client_phone || "",
        role: "client",
        is_active: true,
        is_suspended: false,
        created_at: e.created_at || new Date().toISOString(),
      });
    }
  }

  const enrichedClients: AdminClientRow[] = Array.from(clientsMap.values()).map((client) => {
    const clientEvents = events.filter((e) => e.client_id === client.id);
    const clientEventIds = new Set(clientEvents.map((e) => e.id));
    const clientEmailLower = String(client.email || "").trim().toLowerCase();

    // Factures réelles (hors corbeille) rattachées au client par user_id, target_id ou email
    const clientPaymentsRaw = activePayments.filter((p: any) => {
      if (p.user_id && p.user_id === client.id) return true;
      if (p.target_id && clientEventIds.has(p.target_id)) return true;
      if (clientEmailLower && String(p.customer_email || "").trim().toLowerCase() === clientEmailLower) return true;
      return false;
    });

    const invoices: ClientInvoiceSummary[] = clientPaymentsRaw.map((p: any) => {
      const meta = (p.meta || {}) as Record<string, unknown>;
      return {
        id: p.id,
        referenceCode: String(meta.referenceCode || makeRef(p.id)),
        amount: Number(p.amount) || 0,
        method: p.method || "wave",
        status: p.status,
        label: p.label || "Commande Evenium",
        targetId: p.target_id || "",
        purpose: p.purpose || "invitation",
        createdAt: p.created_at,
        paidAt: p.paid_at || null,
        submittedAt: typeof meta.submitted_at === "string" ? meta.submitted_at : null,
        senderPhone: typeof meta.sender_phone === "string" ? meta.sender_phone : p.customer_phone || null,
      };
    });

    const completedInvoices = invoices.filter((inv) => inv.status === "completed");
    const pendingInvoices = invoices.filter((inv) => inv.status === "pending");
    const failedInvoices = invoices.filter((inv) => inv.status === "failed");

    const totalBudget = clientEvents.reduce((sum, e) => sum + Number(e.budget_total || e.budget?.total || 0), 0);
    const latestEvent = clientEvents[0];

    // Résolution des VRAIS noms de modèles paramétrés sur le site / dashboard admin
    const enrichedEvents = clientEvents.map((e: any) => {
      const mId = e.invitation_model_id || e.invitationModelId || null;
      return {
        id: e.id,
        name: e.name || "Événement sans titre",
        type: e.type,
        date: e.date,
        plan: e.plan,
        format: e.format,
        invitation_model_id: mId,
        model_name: mId ? resolveModelNameFromMap(modelNamesMap, mId) : "Aucun modèle",
        created_at: e.created_at,
      };
    });

    const modelsUsedSet = new Set<string>();
    for (const ev of enrichedEvents) {
      if (ev.invitation_model_id && ev.model_name && ev.model_name !== "Aucun modèle") {
        modelsUsedSet.add(ev.model_name);
      }
    }

    const latestModelId = latestEvent?.invitation_model_id || latestEvent?.invitationModelId || null;
    const latestModelName = latestModelId
      ? resolveModelNameFromMap(modelNamesMap, latestModelId)
      : invoices[0]?.label || "Aucun modèle";
    const modelThumbnail = latestModelId ? getInvitationModelThumbnail(latestModelId) : null;

    const isGold = (latestEvent?.plan || "").toLowerCase() === "gold";
    const isAnim = (latestEvent?.format || "").toLowerCase().includes("anim") || !latestEvent?.format;
    const plan = latestEvent ? (isGold ? "Gold" : "Premium") : "—";
    const format = latestEvent ? (isAnim ? "Animée" : "Carte") : "—";

    const paidFromInvoices = completedInvoices.reduce((s, inv) => s + inv.amount, 0);
    const pendingAmount = pendingInvoices.reduce((s, inv) => s + inv.amount, 0);

    // Si aucun paiement dans la table `paiements` mais événement marqué payé/historique
    const legacyPaidEvents =
      invoices.length === 0
        ? clientEvents.filter((e: any) => {
            const st = String(e.payment_status || "").toLowerCase();
            return st === "paid" || st === "completed" || st === "payé";
          })
        : [];
    const legacyAmount = legacyPaidEvents.reduce((sum, e: any) => {
      return sum + invitationPrice({ plan: e.plan, format: e.format, invitation_model_id: e.invitation_model_id }, modelPrices);
    }, 0);

    const purchaseAmount = paidFromInvoices > 0 ? paidFromInvoices : legacyAmount;

    let purchaseStatus: AdminClientRow["purchase_status"] = "Aucun achat";
    if (completedInvoices.length > 0 || legacyPaidEvents.length > 0) {
      purchaseStatus = "Payé";
    } else if (pendingInvoices.length > 0) {
      purchaseStatus = "En attente";
    } else if (failedInvoices.length > 0) {
      purchaseStatus = "Refusé";
    }

    const primaryInvoice = completedInvoices[0] || pendingInvoices[0] || invoices[0] || null;
    const paymentMethod = primaryInvoice
      ? PAYMENT_METHOD_LABEL[primaryInvoice.method] || primaryInvoice.method
      : null;

    const bestPhone =
      client.phone ||
      primaryInvoice?.senderPhone ||
      "";

    return {
      id: client.id,
      full_name: client.full_name || "Client Organisateur",
      email: client.email || "Non renseigné",
      phone: bestPhone,
      role: client.role || "client",
      is_active: client.is_active !== false,
      is_suspended: Boolean(client.is_suspended),
      created_at: client.created_at || new Date().toISOString(),
      events_count: clientEvents.length,
      total_budget: totalBudget,
      latest_event_id: latestEvent?.id || null,
      latest_event_name: latestEvent?.name || "Aucun événement",
      plan,
      format,
      model_id: latestModelId,
      model_name: latestModelName,
      model_thumbnail: modelThumbnail,
      models_used: Array.from(modelsUsedSet),
      purchase_amount: purchaseAmount,
      pending_amount: pendingAmount,
      purchase_status: purchaseStatus,
      payment_method: paymentMethod,
      latest_invoice_ref: primaryInvoice?.referenceCode || null,
      invoice_refs: invoices.map((i) => i.referenceCode),
      invoices,
      events: enrichedEvents,
    };
  });

  // Trier par activité la plus récente (dernier paiement ou dernière inscription)
  enrichedClients.sort((a, b) => {
    const dateA = a.invoices[0]?.createdAt || a.events[0]?.created_at || a.created_at;
    const dateB = b.invoices[0]?.createdAt || b.events[0]?.created_at || b.created_at;
    return new Date(dateB).getTime() - new Date(dateA).getTime();
  });

  return { data: enrichedClients, error: null };
}

export async function saveAdminNote(userId: string, note: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  
  if (!supabaseServiceKey) return { error: "Configuration serveur manquante." };

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  try {
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ admin_note: note })
      .eq("id", userId);
      
    if (error) throw error;
    
    return { success: true };
  } catch (error: any) {
    return { error: error.message };
  }
}

export interface AdminAlert {
  id: string;
  eventId: string;
  eventName: string;
  clientName: string;
  clientEmail: string;
  eventDate: string;
  eventEndDate?: string;
  autoClosingDate?: string;
  closingDateShort?: string;
  diffDays: number;
  daysLeft: number;
  type: "pending_reminder" | "auto_terminated" | "upcoming" | "manual_closed";
  title: string;
  message: string;
  badge: string;
  badgeColor: "amber" | "emerald" | "blue" | "gray";
  status: string;
  createdAt: string;
}

export async function getAdminAlertsAndAutoTerminate(): Promise<{
  alerts: AdminAlert[];
  stats: {
    urgentReminders: number;
    autoTerminated: number;
    upcoming: number;
    totalEvents: number;
    completedEvents: number;
  };
  error: string | null;
}> {
  noStore();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  if (!supabaseServiceKey) {
    return {
      alerts: [],
      stats: { urgentReminders: 0, autoTerminated: 0, upcoming: 0, totalEvents: 0, completedEvents: 0 },
      error: "Configuration serveur manquante."
    };
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  // 1. Fetch all events
  const { data: events, error: eventsError } = await supabaseAdmin
    .from("events")
    .select("*")
    .order("created_at", { ascending: false });

  if (eventsError || !events) {
    return {
      alerts: [],
      stats: { urgentReminders: 0, autoTerminated: 0, upcoming: 0, totalEvents: 0, completedEvents: 0 },
      error: eventsError?.message || "Erreur de chargement des événements."
    };
  }

  // 2. Fetch profiles
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, email");

  const profileMap = new Map((profiles || []).map((p: any) => [p.id, p]));

  const now = new Date();
  const nowDayTime = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const alerts: AdminAlert[] = [];
  let urgentRemindersCount = 0;
  let autoTerminatedCount = 0;
  let upcomingCount = 0;
  let completedCount = 0;

  for (const event of events) {
    const prof = profileMap.get(event.client_id);
    const clientName = prof?.full_name || "Organisateur";
    const clientEmail = prof?.email || "";

    const isAlreadyCompleted = event.status === "terminé" || event.status === "completed";
    if (isAlreadyCompleted) {
      completedCount++;
    }

    if (!event.date) continue;

    const eventDate = new Date(event.date);
    if (isNaN(eventDate.getTime())) continue;

    const datesInfo = computeEventDates(event.date, event.end_date);
    const diffDays = datesInfo.daysSinceEnd;

    // RULE 1: If 7 days or more have passed since the event date => AUTO-TERMINATE!
    if (diffDays >= 7) {
      if (!isAlreadyCompleted) {
        // Auto-update status in Supabase database
        await supabaseAdmin
          .from("events")
          .update({ status: "terminé" })
          .eq("id", event.id);

        event.status = "terminé";
        completedCount++;
      }

      autoTerminatedCount++;
      alerts.push({
        id: `auto-${event.id}`,
        eventId: event.id,
        eventName: event.name || "Événement Evenium",
        clientName,
        clientEmail,
        eventDate: datesInfo.eventDateFormatted,
        eventEndDate: datesInfo.endDateFormatted,
        autoClosingDate: datesInfo.closingDateFormatted,
        closingDateShort: datesInfo.closingDateShort,
        diffDays,
        daysLeft: 0,
        type: "auto_terminated",
        title: `Clôture automatique effectuée (+${diffDays}j écoulés)`,
        message: `L'événement « ${event.name} » s'est tenu le ${eventDate.toLocaleDateString("fr-FR")}. Le délai de 7 jours après la fin de l'événement est atteint : l'événement a été automatiquement clôturé et archivé.`,
        badge: `Terminé auto (+7j)`,
        badgeColor: "emerald",
        status: "terminé",
        createdAt: new Date().toISOString()
      });
    }
    // RULE 2: If event date has passed but less than 7 days => REMINDER ALERT!
    else if (diffDays >= 0 && diffDays < 7) {
      const daysLeft = 7 - diffDays;

      if (!isAlreadyCompleted) {
        urgentRemindersCount++;
        alerts.push({
          id: `reminder-${event.id}`,
          eventId: event.id,
          eventName: event.name || "Événement Evenium",
          clientName,
          clientEmail,
          eventDate: datesInfo.eventDateFormatted,
          eventEndDate: datesInfo.endDateFormatted,
          autoClosingDate: datesInfo.closingDateFormatted,
          closingDateShort: datesInfo.closingDateShort,
          diffDays,
          daysLeft,
          type: "pending_reminder",
          title: `Rappel : Événement à clôturer (Clôture auto dans ${daysLeft}j)`,
          message: `L'événement « ${event.name} » s'est terminé le ${datesInfo.endDateFormatted} (il y a ${diffDays === 0 ? "aujourd'hui" : `${diffDays} jour${diffDays > 1 ? "s" : ""}`}). Vous pouvez le clôturer manuellement dès maintenant, ou Evenium le clôturera automatiquement dans ${daysLeft} jour${daysLeft > 1 ? "s" : ""}.`,
          badge: `Clôture auto dans ${daysLeft}j`,
          badgeColor: "amber",
          status: event.status || "active",
          createdAt: new Date().toISOString()
        });
      } else {
        // Manually closed during grace period
        alerts.push({
          id: `closed-${event.id}`,
          eventId: event.id,
          eventName: event.name || "Événement Evenium",
          clientName,
          clientEmail,
          eventDate: datesInfo.eventDateFormatted,
          eventEndDate: datesInfo.endDateFormatted,
          autoClosingDate: datesInfo.closingDateFormatted,
          closingDateShort: datesInfo.closingDateShort,
          diffDays,
          daysLeft: 0,
          type: "manual_closed",
          title: `Événement clôturé manuellement`,
          message: `L'événement « ${event.name} » a été clôturé avec succès par l'administrateur.`,
          badge: `Clôturé`,
          badgeColor: "gray",
          status: "terminé",
          createdAt: new Date().toISOString()
        });
      }
    }
    // RULE 3: If upcoming event within 3 days => UPCOMING ALERT!
    else if (diffDays < 0 && diffDays >= -3) {
      const daysUntil = Math.abs(diffDays);
      upcomingCount++;
      alerts.push({
        id: `upcoming-${event.id}`,
        eventId: event.id,
        eventName: event.name || "Événement Evenium",
        clientName,
        clientEmail,
        eventDate: datesInfo.eventDateFormatted,
        eventEndDate: datesInfo.endDateFormatted,
        autoClosingDate: datesInfo.closingDateFormatted,
        closingDateShort: datesInfo.closingDateShort,
        diffDays,
        daysLeft: daysUntil,
        type: "upcoming",
        title: `Célébration imminente (dans ${daysUntil} jour${daysUntil > 1 ? "s" : ""})`,
        message: `L'événement « ${event.name} » aura lieu le ${datesInfo.eventDateFormatted}. La période de clôture automatique de 7 jours s'activera après la fin de l'événement.`,
        badge: `J-${daysUntil}`,
        badgeColor: "blue",
        status: event.status || "active",
        createdAt: new Date().toISOString()
      });
    }
  }

  // Sort alerts: urgent reminders first, then upcoming, then auto-terminated
  alerts.sort((a, b) => {
    const priority = { pending_reminder: 1, upcoming: 2, auto_terminated: 3, manual_closed: 4 };
    return (priority[a.type] || 5) - (priority[b.type] || 5);
  });

  return {
    alerts,
    stats: {
      urgentReminders: urgentRemindersCount,
      autoTerminated: autoTerminatedCount,
      upcoming: upcomingCount,
      totalEvents: events.length,
      completedEvents: completedCount
    },
    error: null
  };
}

export async function toggleEventTermination(eventId: string, newStatus: "active" | "terminé") {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  if (!supabaseServiceKey) return { error: "Configuration serveur manquante." };

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  try {
    const { error } = await supabaseAdmin
      .from("events")
      .update({ status: newStatus })
      .eq("id", eventId);

    if (error) throw error;

    revalidatePath("/admin");
    revalidatePath("/admin/alertes");
    revalidatePath("/admin/evenements");
    revalidatePath(`/admin/evenements/${eventId}`);
    revalidatePath("/dashboard");

    return { success: true, status: newStatus };
  } catch (err: any) {
    return { error: err.message };
  }
}

export async function listAdminMessageTemplates() {
  noStore();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!supabaseServiceKey) return { templates: [], error: "Clé service manquante" };

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data, error } = await supabaseAdmin
      .from("message_templates")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;
    return { templates: data || [], error: null };
  } catch (err: any) {
    return { templates: [], error: err.message };
  }
}

export async function upsertAdminMessageTemplate(payload: {
  id?: string;
  event_type: string;
  sub_type?: string | null;
  tone: string;
  body: string;
  is_active: boolean;
}) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!supabaseServiceKey) return { error: "Configuration serveur manquante." };

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const row: any = {
      event_type: payload.event_type.toLowerCase().trim(),
      sub_type: payload.sub_type?.trim() || null,
      tone: payload.tone.toLowerCase().trim(),
      body: payload.body.trim(),
      is_active: payload.is_active,
      updated_at: new Date().toISOString(),
    };
    if (payload.id && !payload.id.startsWith("seed-")) {
      row.id = payload.id;
    }

    const { data, error } = await supabaseAdmin
      .from("message_templates")
      .upsert(row)
      .select()
      .single();

    if (error) throw error;
    revalidatePath("/admin/messages-templates");
    return { success: true, data };
  } catch (err: any) {
    return { error: err.message };
  }
}

export async function deleteAdminMessageTemplate(id: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!supabaseServiceKey) return { error: "Configuration serveur manquante." };

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { error } = await supabaseAdmin
      .from("message_templates")
      .delete()
      .eq("id", id);

    if (error) throw error;
    revalidatePath("/admin/messages-templates");
    return { success: true };
  } catch (err: any) {
    return { error: err.message };
  }
}

