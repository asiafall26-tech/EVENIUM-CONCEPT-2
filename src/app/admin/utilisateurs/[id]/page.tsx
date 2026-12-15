import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Mail,
  Phone,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  XCircle,
} from "lucide-react";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { toggleUserSuspension } from "../../admin-actions";
import { getInvitationModelThumbnail } from "@/data/mock/invitations";
import { fetchAdminModelNamesMap, resolveModelNameFromMap } from "@/lib/payments/modelLabel";
import { PAYMENT_METHOD_LABEL } from "@/lib/payments/pricing";
import { computeEventDates } from "@/utils/date-helpers";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function makeInvoiceRef(id: string): string {
  return `EV-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

export default async function AdminUserProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = getSupabaseAdmin();

  // 1. Profil + Auth user (toujours frais, zéro RLS)
  const [profileRes, authRes, eventsRes, paymentsRes, modelNamesMap] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.auth.admin.getUserById(id).catch(() => ({ data: { user: null }, error: null })),
    supabase.from("events").select("*").eq("client_id", id).order("created_at", { ascending: false }),
    supabase
      .from("paiements")
      .select("id, user_id, purpose, target_id, label, amount, method, status, customer_name, customer_email, customer_phone, created_at, paid_at, failure_reason, meta")
      .order("created_at", { ascending: false })
      .limit(500),
    fetchAdminModelNamesMap(supabase),
  ]);

  let profile = profileRes.data;
  const authUser = authRes?.data?.user || null;

  if (!profile && authUser) {
    profile = {
      id: authUser.id,
      email: authUser.email,
      full_name: authUser.user_metadata?.full_name || authUser.email?.split("@")[0] || "Utilisateur",
      phone: authUser.user_metadata?.phone || authUser.phone || "",
      role: authUser.user_metadata?.role || "client",
      created_at: authUser.created_at,
      is_active: true,
    };
  }

  if (!profile) {
    return (
      <div className="p-8 max-w-2xl mx-auto text-center space-y-3">
        <p className="text-gray-600 font-semibold">Utilisateur introuvable.</p>
        <Link href="/admin/utilisateurs" className="text-sm font-bold text-[#8f6f33] hover:underline">
          ← Retour aux utilisateurs
        </Link>
      </div>
    );
  }

  if (profile.role === "prestataire") {
    redirect(`/admin/prestataires/${id}`);
  }

  const bannedUntil = (authUser as { banned_until?: string | null } | null)?.banned_until;
  const isSuspended =
    profile.is_active === false || Boolean(bannedUntil && new Date(bannedUntil).getTime() > Date.now());

  const events = eventsRes.data || [];
  const eventIds = new Set(events.map((e: any) => e.id));
  const emailLower = String(profile.email || authUser?.email || "").trim().toLowerCase();

  // Factures réelles de ce client (hors corbeille)
  const clientPayments = (paymentsRes.data || [])
    .filter((p: any) => {
      const meta = (p.meta || {}) as Record<string, unknown>;
      if (meta.trashed) return false;
      if (p.user_id === id) return true;
      if (p.target_id && eventIds.has(p.target_id)) return true;
      if (emailLower && String(p.customer_email || "").trim().toLowerCase() === emailLower) return true;
      return false;
    })
    .map((p: any) => {
      const meta = (p.meta || {}) as Record<string, unknown>;
      return {
        id: p.id,
        referenceCode: String(meta.referenceCode || makeInvoiceRef(p.id)),
        targetId: p.target_id || "",
        label: p.label || "Commande Evenium",
        amount: Number(p.amount) || 0,
        method: p.method || "wave",
        methodLabel: PAYMENT_METHOD_LABEL[p.method] || p.method || "Wave",
        status: p.status as "pending" | "completed" | "failed",
        submittedAt: typeof meta.submitted_at === "string" ? meta.submitted_at : null,
        senderPhone: typeof meta.sender_phone === "string" ? meta.sender_phone : p.customer_phone || null,
        failureReason: p.failure_reason || null,
        createdAt: p.created_at,
        paidAt: p.paid_at || null,
      };
    });

  const paymentByTargetId = new Map<string, (typeof clientPayments)[number]>();
  for (const pay of clientPayments) {
    if (pay.targetId && !paymentByTargetId.has(pay.targetId)) {
      paymentByTargetId.set(pay.targetId, pay);
    }
  }

  // Enrichissement des événements avec les VRAIS noms de modèles du site et les VRAIES factures EV-...
  const enrichedPurchases = events.map((e: any) => {
    const modelId = e.invitation_model_id || e.invitationModelId || null;
    const modelName = resolveModelNameFromMap(modelNamesMap, modelId);
    const thumbnail = modelId ? getInvitationModelThumbnail(modelId) : null;
    const plan = (e.plan || "").toLowerCase() === "gold" ? "Gold" : "Premium";
    const format = e.format?.toLowerCase().includes("carte") ? "Carte" : "Animée";
    const isGold = plan === "Gold";
    const isAnim = format === "Animée";
    const fallbackAmount = isGold ? (isAnim ? 20000 : 15000) : isAnim ? 10000 : 7500;
    const linkedPay = paymentByTargetId.get(e.id) || null;
    const datesInfo = computeEventDates(e.date, e.end_date);

    return {
      ...e,
      plan,
      format,
      modelName,
      thumbnail,
      amount: linkedPay ? linkedPay.amount : fallbackAmount,
      invoiceRef: linkedPay ? linkedPay.referenceCode : null,
      paymentMethod: linkedPay ? linkedPay.methodLabel : e.payment_method || "Non payé",
      paymentStatus: linkedPay
        ? linkedPay.status
        : String(e.payment_status || "").toLowerCase() === "paid"
          ? "completed"
          : "pending",
      datesInfo,
    };
  });

  const validatedPayments = clientPayments.filter((p) => p.status === "completed");
  const totalValidatedFcfa = validatedPayments.reduce((acc, p) => acc + p.amount, 0);
  const phoneDisplay = profile.phone || clientPayments[0]?.senderPhone || "";
  const latestModelName = enrichedPurchases[0]?.modelName || "Aucun modèle";

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6 animate-in fade-in duration-300">
      {/* Retour + Carte identité */}
      <div className="space-y-4">
        <Link
          href="/admin/utilisateurs"
          className="inline-flex items-center gap-2 text-xs sm:text-sm text-gray-500 hover:text-black transition-colors font-semibold"
        >
          <ArrowLeft size={15} /> Retour aux utilisateurs
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-gray-200/90 shadow-xs">
          <div className="flex items-center gap-4 min-w-0">
            <div
              style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
              className="w-14 h-14 rounded-2xl border border-[#c9a45e]/40 flex items-center justify-center font-serif text-2xl font-bold uppercase shrink-0"
            >
              {(profile.full_name || "U").substring(0, 2)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-serif text-2xl sm:text-3xl font-bold text-gray-950 truncate">
                  {profile.full_name || "Client Organisateur"}
                </h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                    isSuspended
                      ? "bg-red-100 text-red-700 border border-red-200"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  {isSuspended ? "Suspendu" : "Actif"}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-gray-500 mt-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Mail size={14} className="text-gray-400" /> {profile.email || authUser?.email || "—"}
                </span>
                {phoneDisplay && (
                  <span className="inline-flex items-center gap-1 font-mono text-xs bg-gray-100 text-gray-800 px-2 py-0.5 rounded-md">
                    <Phone size={12} className="text-gray-400" /> {phoneDisplay}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <CalendarIcon size={13} className="text-gray-400" /> Inscrit le{" "}
                  {new Date(profile.created_at).toLocaleDateString("fr-FR")}
                </span>
              </div>
            </div>
          </div>

          <div className="flex gap-2 shrink-0">
            <form
              action={async () => {
                "use server";
                await toggleUserSuspension(id, isSuspended ? "suspendu" : "actif");
                revalidatePath(`/admin/utilisateurs/${id}`);
                revalidatePath("/admin/utilisateurs");
              }}
            >
              <button
                type="submit"
                className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  isSuspended
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                    : "bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
                }`}
              >
                {isSuspended ? "Réactiver le compte" : "Suspendre le compte"}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* 4 KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200/90 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#faf7f2] text-[#8f6f33] flex items-center justify-center shrink-0">
            <Sparkles size={20} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-gray-400 font-semibold uppercase">Dernier modèle</p>
            <p className="font-bold text-gray-900 text-sm sm:text-base truncate">{latestModelName}</p>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200/90 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <Activity size={20} />
          </div>
          <div>
            <p className="text-[11px] text-gray-400 font-semibold uppercase">Événements</p>
            <p className="font-serif font-bold text-gray-900 text-xl">{events.length}</p>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200/90 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Receipt size={20} />
          </div>
          <div>
            <p className="text-[11px] text-gray-400 font-semibold uppercase">Factures actives</p>
            <p className="font-serif font-bold text-gray-900 text-xl">{clientPayments.length}</p>
          </div>
        </div>

        <div
          className="p-4 sm:p-5 rounded-2xl border border-[#c9a45e]/40 text-white flex items-center gap-3.5"
          style={{ backgroundColor: "#1c140e" }}
        >
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0" style={{ backgroundColor: "rgba(212,175,55,0.16)", color: "#f0d999" }}>
            <ShoppingBag size={20} />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase" style={{ color: "#e8cf8a" }}>Total validé</p>
            <p className="font-serif font-bold text-white text-xl">
              {totalValidatedFcfa.toLocaleString("fr-FR")} <span className="text-xs font-sans" style={{ color: "#d6c3a5" }}>F</span>
            </p>
          </div>
        </div>
      </div>

      {/* SECTION 1 : ÉVÉNEMENTS & MODÈLES CHOISIS (VRAIS NOMS DU SITE) */}
      <div className="bg-white rounded-3xl border border-gray-200/90 shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#7a5e2b] bg-[#faf7f2] px-2.5 py-1 rounded-full border border-[#eadfca]">
              Modèles &amp; Événements
            </span>
            <h2 className="font-serif text-xl font-bold text-gray-950 mt-1.5">
              Invitations créées par ce client
            </h2>
          </div>
        </div>

        {enrichedPurchases.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {enrichedPurchases.map((purchase: any) => (
              <div
                key={purchase.id}
                className="rounded-2xl border border-gray-200/90 bg-[#faf7f2]/40 p-4 sm:p-5 space-y-3.5 hover:border-[#b8924a]/60 hover:bg-white transition-all"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {purchase.thumbnail ? (
                      <img
                        src={purchase.thumbnail}
                        alt={purchase.modelName}
                        className="w-12 h-16 rounded-xl object-cover shrink-0 border border-gray-200"
                      />
                    ) : (
                      <div className="w-12 h-16 rounded-xl border border-[#eadfca] bg-[#faf7f2] text-[#8f6f33] flex items-center justify-center shrink-0">
                        <Sparkles size={18} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {purchase.invoiceRef && (
                          <span
                            style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
                            className="font-mono text-[10px] font-extrabold px-2 py-0.5 rounded"
                          >
                            {purchase.invoiceRef}
                          </span>
                        )}
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                          {purchase.plan} · {purchase.format}
                        </span>
                      </div>
                      <p className="font-bold text-sm sm:text-base text-gray-950 truncate">{purchase.modelName}</p>
                      <p className="text-xs text-gray-500 truncate">{purchase.name || "Événement sans titre"}</p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-serif text-lg font-bold text-gray-950">
                      {purchase.amount.toLocaleString("fr-FR")} <span className="text-[10px] font-sans text-gray-400">F</span>
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full mt-1 ${
                        purchase.paymentStatus === "completed"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : purchase.paymentStatus === "failed"
                            ? "bg-red-50 text-red-700 border border-red-200"
                            : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {purchase.paymentStatus === "completed"
                        ? "Payé"
                        : purchase.paymentStatus === "failed"
                          ? "Refusé"
                          : "En attente"}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100 text-xs text-gray-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Smartphone size={12} className="text-gray-400" />
                    {purchase.paymentMethod}
                  </span>
                  <span>Date événement : {purchase.datesInfo?.eventDateFormatted || "Non définie"}</span>
                  <Link
                    href={`/admin/evenements/${purchase.id}`}
                    className="inline-flex items-center gap-1 font-bold text-[#8f6f33] hover:underline"
                  >
                    <Eye size={13} /> Voir l&apos;événement
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-400 text-center py-6">Aucun événement créé par ce client pour le moment.</p>
        )}
      </div>

      {/* SECTION 2 : JOURNAL DES FACTURES WAVE & ORANGE MONEY (HORS CORBEILLE) */}
      <div className="bg-white rounded-3xl border border-gray-200/90 shadow-xs overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-bold text-gray-950 flex items-center gap-2">
              <CreditCard size={19} className="text-[#b8924a]" />
              Factures &amp; Paiements ({clientPayments.length})
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Historique réel Wave &amp; Orange Money (hors éléments placés en corbeille).
            </p>
          </div>
          <Link
            href="/admin/paiements"
            className="text-xs font-bold text-[#8f6f33] hover:underline"
          >
            Ouvrir la comptabilité complète →
          </Link>
        </div>

        {clientPayments.length === 0 ? (
          <div className="p-10 text-center text-sm text-gray-400">Aucune facture enregistrée pour ce client.</div>
        ) : (
          <div className="divide-y divide-gray-100">
            {clientPayments.map((pay) => (
              <div key={pay.id} className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
                      className="font-mono text-xs font-extrabold px-2 py-0.5 rounded"
                    >
                      {pay.referenceCode}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        pay.method === "wave"
                          ? "bg-[#E8F5FD] text-[#0b6ea9]"
                          : pay.method === "orange_money"
                            ? "bg-[#FFF2E8] text-[#c74f00]"
                            : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {pay.methodLabel}
                    </span>
                    {pay.status === "completed" && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 size={11} /> Validé
                      </span>
                    )}
                    {pay.status === "pending" && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        <Clock size={11} /> En attente
                      </span>
                    )}
                    {pay.status === "failed" && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                        <XCircle size={11} /> Refusé
                      </span>
                    )}
                    <span className="text-xs text-gray-400">
                      {new Date(pay.submittedAt || pay.createdAt).toLocaleString("fr-FR", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-gray-900">{pay.label}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                    {pay.senderPhone && (
                      <span className="font-mono bg-gray-100 px-2 py-0.5 rounded text-gray-800">
                        N° validation : {pay.senderPhone}
                      </span>
                    )}
                    {pay.failureReason && <span className="text-red-600">Motif : {pay.failureReason}</span>}
                  </div>
                </div>

                <div className="text-left sm:text-right shrink-0">
                  <p className="font-serif text-lg font-bold text-gray-950">
                    {pay.amount.toLocaleString("fr-FR")}{" "}
                    <span className="text-xs font-sans text-gray-400">FCFA</span>
                  </p>
                  {pay.paidAt && (
                    <p className="text-[11px] text-emerald-700 inline-flex items-center gap-1">
                      <ShieldCheck size={11} /> Validé le {new Date(pay.paidAt).toLocaleDateString("fr-FR")}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
