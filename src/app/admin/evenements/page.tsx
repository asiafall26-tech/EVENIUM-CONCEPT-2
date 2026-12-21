import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { getInvitationModelThumbnail } from "@/data/mock/invitations";
import { fetchAdminModelNamesMap, resolveModelNameFromMap } from "@/lib/payments/modelLabel";
import { invitationPrice } from "@/lib/payments/pricing";
import { fetchModelPrices } from "@/lib/modelPricing";
import { computeEventDates } from "@/utils/date-helpers";
import AdminEventsManager, { type AdminEventCardItem } from "@/components/admin/AdminEventsManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function makeInvoiceRef(id: string): string {
  return `EV-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

export default async function AdminEvenementsPage() {
  const admin = getSupabaseAdmin();

  const [eventsRes, profilesRes, paymentsRes, modelNamesMap, modelPrices] = await Promise.all([
    admin.from("events").select("*").order("created_at", { ascending: false }).limit(300),
    admin.from("profiles").select("id, full_name, email"),
    admin
      .from("paiements")
      .select("id, target_id, amount, status, meta, created_at")
      .order("created_at", { ascending: false })
      .limit(500),
    fetchAdminModelNamesMap(admin),
    fetchModelPrices(admin, true),
  ]);

  const events = eventsRes.data || [];
  const profileMap = new Map((profilesRes.data || []).map((p: any) => [p.id, p]));

  // Rattacher les vraies factures actives (hors corbeille) à chaque événement
  const payByTarget = new Map<string, { ref: string; amount: number; status: "completed" | "pending" | "failed" }>();
  for (const p of paymentsRes.data || []) {
    const meta = (p.meta || {}) as Record<string, unknown>;
    if (meta.trashed) continue;
    if (!p.target_id) continue;
    const prev = payByTarget.get(p.target_id);
    if (!prev || (prev.status !== "completed" && p.status === "completed")) {
      payByTarget.set(p.target_id, {
        ref: String(meta.referenceCode || makeInvoiceRef(p.id)),
        amount: Number(p.amount) || 0,
        status: p.status,
      });
    }
  }

  const now = new Date();
  const nowDayTime = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const items: AdminEventCardItem[] = events.map((e: any) => {
    const profile = profileMap.get(e.client_id);
    const modelId = e.invitation_model_id || e.invitationModelId || null;
    const modelName = resolveModelNameFromMap(modelNamesMap, modelId);
    const modelThumbnail = modelId ? getInvitationModelThumbnail(modelId) : null;
    const fallbackAmount = invitationPrice({ plan: e.plan, format: e.format, invitation_model_id: modelId }, modelPrices);
    const linkedPay = payByTarget.get(e.id) || null;
    const datesInfo = computeEventDates(e.date, e.end_date);

    const isTerminated = e.status === "terminé" || e.status === "completed";
    let diffDays = 0;
    let isPassed = false;
    if (e.date) {
      const evtDate = new Date(e.date);
      if (!Number.isNaN(evtDate.getTime())) {
        const evtDayTime = new Date(evtDate.getFullYear(), evtDate.getMonth(), evtDate.getDate()).getTime();
        diffDays = Math.floor((nowDayTime - evtDayTime) / (1000 * 60 * 60 * 24));
        isPassed = diffDays >= 0;
      }
    }

    const cycleState: AdminEventCardItem["cycleState"] =
      isTerminated || diffDays >= 7 ? "terminated" : isPassed ? "closing_soon" : "active";

    return {
      id: e.id,
      name: e.name || "Événement sans titre",
      type: e.type || "Événement",
      date: e.date || null,
      endDate: e.end_date || null,
      endDateFormatted: datesInfo.endDateFormatted,
      closingDateShort: datesInfo.closingDateShort,
      location: e.location || "Lieu non défini",
      status: e.status || "active",
      cycleState,
      daysLeft: Math.max(0, 7 - diffDays),
      plan: e.plan || "Premium",
      format:
        e.format?.toLowerCase().includes("carte") || e.format?.toLowerCase().includes("statique")
          ? "Carte"
          : "Animée",
      modelName,
      modelThumbnail,
      amount: linkedPay ? linkedPay.amount : fallbackAmount,
      invoiceRef: linkedPay ? linkedPay.ref : null,
      paymentStatus: linkedPay
        ? linkedPay.status
        : String(e.payment_status || "").toLowerCase() === "paid"
          ? "completed"
          : "none",
      clientId: e.client_id || null,
      clientName: profile?.full_name || "Organisateur",
      clientEmail: profile?.email || "",
      createdAt: e.created_at || new Date().toISOString(),
    };
  });

  return <AdminEventsManager events={items} />;
}
