import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { getInvitationModelThumbnail } from "@/data/mock/invitations";
import { fetchAdminModelNamesMap, resolveModelNameFromMap } from "@/lib/payments/modelLabel";
import { PAYMENT_METHOD_LABEL } from "@/lib/payments/pricing";
import AdminOverviewDashboard, {
  type AdminDashboardKpis,
  type AdminOrderRow,
  type AdminRecentClientRow,
  type AdminTopModelRow,
} from "@/components/admin/AdminOverviewDashboard";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function makeInvoiceRef(id: string): string {
  return `EV-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

export default async function AdminDashboardPage() {
  const admin = getSupabaseAdmin();

  const [profilesRes, eventsRes, paymentsRes, authUsersRes, modelNamesMap] = await Promise.all([
    admin.from("profiles").select("*").order("created_at", { ascending: false }),
    admin.from("events").select("*").order("created_at", { ascending: false }),
    admin
      .from("paiements")
      .select("id, user_id, purpose, target_id, label, amount, method, status, customer_name, customer_email, customer_phone, created_at, paid_at, meta")
      .order("created_at", { ascending: false })
      .limit(500),
    admin.auth.admin.listUsers({ page: 1, perPage: 500 }).catch(() => ({ data: { users: [] }, error: null })),
    fetchAdminModelNamesMap(admin),
  ]);

  const allProfiles = profilesRes.data || [];
  const allEvents = eventsRes.data || [];
  const rawPayments = paymentsRes.data || [];
  const authUsers = authUsersRes?.data?.users || [];

  const profileMap = new Map(allProfiles.map((p: any) => [p.id, p]));
  const eventMap = new Map(allEvents.map((e: any) => [e.id, e]));

  // Séparation stricte actifs vs corbeille
  const activePayments = rawPayments.filter((p: any) => !Boolean(((p.meta || {}) as Record<string, unknown>).trashed));
  const trashedPayments = rawPayments.filter((p: any) => Boolean(((p.meta || {}) as Record<string, unknown>).trashed));

  // Liste unifiée des clients (profiles + auth users non-admin/non-prestataire)
  const clientsMap = new Map<string, { id: string; fullName: string; email: string; phone: string; createdAt: string }>();
  for (const p of allProfiles) {
    if (p.role === "admin" || p.role === "prestataire") continue;
    clientsMap.set(p.id, {
      id: p.id,
      fullName: p.full_name || p.email?.split("@")[0] || "Client Organisateur",
      email: p.email || "",
      phone: p.phone || "",
      createdAt: p.created_at || new Date().toISOString(),
    });
  }
  for (const u of authUsers) {
    const role = String(u.user_metadata?.role || "client").toLowerCase();
    if (role === "admin" || role === "prestataire") continue;
    if (u.email?.toLowerCase() === "saasevenium@gmail.com") continue;
    if (!clientsMap.has(u.id)) {
      clientsMap.set(u.id, {
        id: u.id,
        fullName: (u.user_metadata?.full_name as string) || u.email?.split("@")[0] || "Client Organisateur",
        email: u.email || "",
        phone: (u.user_metadata?.phone as string) || u.phone || "",
        createdAt: u.created_at || new Date().toISOString(),
      });
    }
  }

  const totalPrestataires = allProfiles.filter((p: any) => p.role === "prestataire").length;
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const newClients7d = Array.from(clientsMap.values()).filter(
    (c) => new Date(c.createdAt).getTime() >= sevenDaysAgo,
  ).length;

  // KPIs financiers réels (100% alignés avec /admin/paiements, hors corbeille)
  const validatedPayments = activePayments.filter((p: any) => p.status === "completed");
  const pendingPayments = activePayments.filter((p: any) => p.status === "pending");
  const toValidatePayments = pendingPayments.filter((p: any) => {
    const meta = (p.meta || {}) as Record<string, unknown>;
    return meta.flow === "direct" && Boolean(meta.submitted_at);
  });

  const sumAmt = (arr: any[]) => arr.reduce((acc, cur) => acc + (Number(cur.amount) || 0), 0);
  const waveValidated = validatedPayments.filter((p: any) => p.method === "wave");
  const omValidated = validatedPayments.filter((p: any) => p.method === "orange_money");

  // Construction de la liste des commandes & factures réelles (hors corbeille)
  const orders: AdminOrderRow[] = activePayments.map((p: any) => {
    const meta = (p.meta || {}) as Record<string, unknown>;
    const ev = p.target_id ? eventMap.get(p.target_id) : null;
    const prof = (p.user_id && profileMap.get(p.user_id)) || (ev?.client_id && profileMap.get(ev.client_id)) || null;
    const modelId = ev?.invitation_model_id || ev?.invitationModelId || null;
    const modelName = modelId
      ? resolveModelNameFromMap(modelNamesMap, modelId)
      : String(p.label || "Commande Evenium");
    const thumbnail = modelId ? getInvitationModelThumbnail(modelId) : null;
    const submittedAt = typeof meta.submitted_at === "string" ? meta.submitted_at : null;
    const senderPhone = typeof meta.sender_phone === "string" ? meta.sender_phone : p.customer_phone || prof?.phone || "";
    const invoiceRef = String(meta.referenceCode || makeInvoiceRef(p.id));

    const status: AdminOrderRow["status"] =
      p.status === "completed"
        ? "completed"
        : p.status === "failed"
          ? "failed"
          : meta.flow === "direct" && Boolean(submittedAt)
            ? "to_validate"
            : "pending";

    return {
      id: p.id,
      invoiceRef,
      createdAt: p.created_at,
      paidAt: p.paid_at || null,
      submittedAt,
      clientId: p.user_id || ev?.client_id || null,
      clientName: p.customer_name || prof?.full_name || "Client Evenium",
      clientEmail: p.customer_email || prof?.email || "",
      phone: senderPhone,
      eventId: ev?.id || null,
      eventName: ev?.name || "",
      modelName,
      modelThumbnail: thumbnail,
      plan: ev?.plan ? ((ev.plan || "").toLowerCase() === "gold" ? "Gold" : "Premium") : "",
      format: ev?.format ? (ev.format.toLowerCase().includes("carte") ? "Carte" : "Animée") : "",
      amount: Number(p.amount) || 0,
      method: p.method || "wave",
      methodLabel: PAYMENT_METHOD_LABEL[p.method] || p.method || "Wave",
      status,
    };
  });

  // Clients récents enrichis avec vrais modèles du site + vraies factures EV-XXXXXX
  const recentClients: AdminRecentClientRow[] = Array.from(clientsMap.values())
    .map((c) => {
      const clientEvents = allEvents.filter((e: any) => e.client_id === c.id);
      const clientEventIds = new Set(clientEvents.map((e: any) => e.id));
      const emailLower = c.email.trim().toLowerCase();

      const clientInvoices = orders.filter(
        (o) =>
          o.clientId === c.id ||
          (o.eventId && clientEventIds.has(o.eventId)) ||
          (emailLower && o.clientEmail.trim().toLowerCase() === emailLower),
      );

      const completedInvs = clientInvoices.filter((i) => i.status === "completed");
      const pendingInvs = clientInvoices.filter((i) => i.status === "to_validate" || i.status === "pending");
      const failedInvs = clientInvoices.filter((i) => i.status === "failed");

      const latestEvent = clientEvents[0];
      const modelId = latestEvent?.invitation_model_id || latestEvent?.invitationModelId || null;
      const modelName = modelId
        ? resolveModelNameFromMap(modelNamesMap, modelId)
        : clientInvoices[0]?.modelName || "Aucun modèle";
      const modelThumbnail = modelId ? getInvitationModelThumbnail(modelId) : null;

      const status: AdminRecentClientRow["status"] =
        completedInvs.length > 0
          ? "Payé"
          : pendingInvs.length > 0
            ? "En attente"
            : failedInvs.length > 0
              ? "Refusé"
              : "Aucun achat";

      return {
        id: c.id,
        fullName: c.fullName,
        email: c.email,
        phone: c.phone || clientInvoices[0]?.phone || "",
        createdAt: c.createdAt,
        eventsCount: clientEvents.length,
        latestEventId: latestEvent?.id || null,
        latestEventName: latestEvent?.name || "Aucun événement",
        modelName,
        modelThumbnail,
        invoiceRefs: clientInvoices.map((i) => i.invoiceRef),
        paidAmount: completedInvs.reduce((s, i) => s + i.amount, 0),
        status,
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // Classement des modèles populaires avec leurs VRAIS noms paramétrés sur le site
  const validatedByEventId = new Map<string, number>();
  for (const p of validatedPayments) {
    if (p.target_id) {
      validatedByEventId.set(p.target_id, (validatedByEventId.get(p.target_id) || 0) + (Number(p.amount) || 0));
    }
  }

  const modelsAgg = new Map<string, AdminTopModelRow>();
  for (const e of allEvents) {
    const modelId = e.invitation_model_id || e.invitationModelId;
    if (!modelId) continue;
    const modelName = resolveModelNameFromMap(modelNamesMap, modelId);
    const existing = modelsAgg.get(modelId) || {
      modelId,
      modelName,
      thumbnail: getInvitationModelThumbnail(modelId),
      eventsCount: 0,
      validatedRevenueFcfa: 0,
    };
    existing.eventsCount += 1;
    existing.validatedRevenueFcfa += validatedByEventId.get(e.id) || 0;
    modelsAgg.set(modelId, existing);
  }

  const topModels = Array.from(modelsAgg.values()).sort(
    (a, b) => b.validatedRevenueFcfa - a.validatedRevenueFcfa || b.eventsCount - a.eventsCount,
  );

  const kpis: AdminDashboardKpis = {
    validatedRevenueFcfa: sumAmt(validatedPayments),
    validatedCount: validatedPayments.length,
    waveRevenueFcfa: sumAmt(waveValidated),
    waveCount: waveValidated.length,
    omRevenueFcfa: sumAmt(omValidated),
    omCount: omValidated.length,
    toValidateCount: toValidatePayments.length,
    toValidateFcfa: sumAmt(toValidatePayments),
    pendingCount: pendingPayments.length,
    pendingFcfa: sumAmt(pendingPayments),
    trashedCount: trashedPayments.length,
    totalClients: clientsMap.size,
    newClients7d,
    totalPrestataires,
    totalEvents: allEvents.length,
    paidEventsCount: validatedByEventId.size,
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
      <AdminOverviewDashboard
        kpis={kpis}
        orders={orders}
        recentClients={recentClients}
        topModels={topModels}
        generatedAt={new Date().toISOString()}
      />
    </div>
  );
}
