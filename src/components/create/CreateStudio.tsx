'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import {
  Sparkles,
  Save,
  Heart,
  Calendar,
  Clock,
  ArrowRight,
  ArrowLeft,
  Check,
  CheckCircle2,
  ShieldCheck,
  Smartphone,
  CreditCard,
  Lock,
  Mail,
  User,
  Crown,
  Eye,
  Gift,
  PartyPopper,
  Share2,
  X,
  Layers,
  ChevronRight,
  Download,
  ExternalLink,
  LayoutDashboard,
  Search,
  RotateCcw,
  MessageSquare,
  MessageCircle
} from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import { isSuperAdminEmail } from '@/lib/adminAuth';
import { validateEmailAction, verifyActiveSessionAccountAction } from '@/app/actions/validateEmail';
import EmailOtpModal from '@/components/auth/EmailOtpModal';
import ModelCard from '@/components/landing/ModelCard';
import { modelMatchesQuery } from '@/lib/modelSearch';
import { EVENT_TYPES, EVENT_TYPE_ICONS as EVENT_ICONS } from '@/lib/eventTypes';
import { defaultClassification, mockInvitationModels } from '@/data/mock/invitations';
import { subscribeToSync, broadcastChange } from '@/lib/syncService';
import { EventDetailsFields } from '@/components/events/EventDetailsFields';
import { EMPTY_EVENT_DETAILS, eventDetailsToRow, missingEventDetails, requiresEventDetails, type EventDetails } from '@/lib/eventDetails';
import { generateAccompanimentMessage, getAccompanimentSuggestions } from '@/lib/accompanimentMessages';
import {
  ANIMATED_INVITATION_PRICE_FCFA,
  COUPLE_PRICE_FCFA,
  MOT_DOUX_PRICE_FCFA,
  STATIC_CARD_PRICE_FCFA,
  VOEU_PRICE_FCFA,
} from '@/lib/payments/pricing';
import {
  MODEL_PRICING_ROW_ID,
  fetchModelPrices,
  getCustomModelPrice,
  invalidateModelPricesCache,
  resolveModelPrice,
  summarizeKindPricing,
  type ModelPriceMap,
} from '@/lib/modelPricing';
import { getAvailablePaymentModesAction, startCheckoutAction } from '@/app/actions/paymentActions';
import type { CreditCardData } from '@/components/ui/CreditCardFields';

// Model defaults & read-only invitations
import { VELOURS_MODEL_ID, DEFAULT_VELOURS, withDefaults as veloursDefaults, type VeloursContent } from '@/components/invitations/velours/content';
import VeloursInvitation from '@/components/invitations/velours/VeloursInvitation';

import { SCEAU_MODEL_ID, DEFAULT_SCEAU, withDefaults as sceauDefaults, type SceauContent } from '@/components/invitations/sceau/content';
import SceauInvitation from '@/components/invitations/sceau/SceauInvitation';

import { IVOIRE_MODEL_ID, DEFAULT_IVOIRE, withDefaults as ivoireDefaults, type IvoireContent } from '@/components/invitations/ivoire/content';
import IvoireInvitation from '@/components/invitations/ivoire/IvoireInvitation';

import { ROSE_OR_MODEL_ID, DEFAULT_ROSE_OR, withDefaults as roseOrDefaults, type RoseOrContent } from '@/components/invitations/rose-or/content';
import RoseOrInvitation from '@/components/invitations/rose-or/RoseOrInvitation';

import { ANNIVERSAIRE_MODEL_ID, DEFAULT_ANNIVERSAIRE, withDefaults as anniversaireDefaults, type AnniversaireContent } from '@/components/invitations/anniversaire/content';
import AnniversaireInvitation from '@/components/invitations/anniversaire/AnniversaireInvitation';
import { InvitationCtaContext } from '@/components/invitations/InvitationCtaContext';
import { forInvitationKind } from '@/lib/staticCard';
import CustomInvitationFrame from '@/components/invitations/custom/CustomInvitationFrame';
import {
  customModelId,
  customModelUrl,
  customValues,
  fetchCustomModel,
  fetchCustomModels,
  hasNativeStudio,
  invalidateCustomModelsCache,
  isCustomModelId,
  nativeStudioDraftKey,
  slugOfModelId,
  withoutMusicValues,
  type CustomModelRow,
  type CustomValues,
} from '@/lib/customModels';
import { classificationOf, fetchModelDefaults, hiddenModelIds, invalidateModelDefaultsCache, isModelDeleted, modelCoverOf, modelNameOf, type InvitationKind, type ModelDefaultRow } from '@/lib/modelDefaults';
import { CartesStudio, type CartesStudioValue } from '@/components/cartes/CartesStudio';
import { CardStudioModal } from '@/components/cartes/CardStudioModal';
import {
  CartesInvitationPreview,
  DEFAULT_VOEU_CONTENT,
  DEFAULT_MOT_DOUX_CONTENT,
  DEFAULT_COUPLE_CONTENT,
} from '@/components/admin/models/registry';
import { VOEUX_INSPIRATIONS } from '@/data/mock/voeux';
import { ROMANCE_INSPIRATIONS } from '@/data/mock/romance';

const VOEU_EXCEPTION_MODEL_ID = "__legacy_voeu_exception__";
const MOT_DOUX_MODEL_ID = "__legacy_mot_doux__";
const INVI_COUPLE_MODEL_ID = "__legacy_invitation_couple__";

/** « public » : parcours du site. « dashboard » : événement supplémentaire d'un client déjà connecté. */
export type CreateStudioMode = 'public' | 'dashboard';

// Catalogue des modèles
interface ModelItem {
  id: string;
  name: string;
  subtitle: string;
  image: string;
  color: string;
  badge: string;
  category: string;
  compatibleEvents: string[];
  liveUrl: string;
  kind?: InvitationKind;
}

const CATALOG_MODELS: ModelItem[] = [
  {
    id: VELOURS_MODEL_ID,
    name: "Velours Bordeaux",
    subtitle: "Enveloppe de cire, velours bordeaux & satin ivoire",
    image: "/invit-velours-cover.jpg",
    color: "from-[#800020] to-[#4A0012]",
    badge: "Prestige Impérial",
    category: "Mariage",
    compatibleEvents: ["Mariage", "Anniversaire de mariage", "Noël", "Fêtes de fin d'année"],
    liveUrl: "/invitation-mariage"
  },
  {
    id: SCEAU_MODEL_ID,
    name: "Sceau d'Or Impérial",
    subtitle: "Sceau de cire doré à briser & rideaux de velours carmin",
    image: "/invit-sceau-dor-cover.jpg",
    color: "from-[#b8924a] to-[#8C6D1F]",
    badge: "Cérémonie Royale",
    category: "Mariage",
    compatibleEvents: ["Mariage", "Anniversaire de mariage", "Gala", "Soirée", "Noël", "Fêtes de fin d'année"],
    liveUrl: "/invitation-sceau-dor"
  },
  {
    id: IVOIRE_MODEL_ID,
    name: "Ivoire Couture",
    subtitle: "Papier de cuve aux bords frangés, rubans satin & dorure",
    image: "/invit-ivoire-cover.jpg",
    color: "from-[#EAE0D5] to-[#C6AC8F]",
    badge: "Haute Couture",
    category: "Mariage",
    compatibleEvents: ["Mariage", "Anniversaire de mariage"],
    liveUrl: "/invitation-ivoire"
  },
  {
    id: ROSE_OR_MODEL_ID,
    name: "Rose Poudrée & Or",
    subtitle: "Soie dorée, colonnes fleuries & ambiance poétique",
    image: "/invit-rose-or-cover.jpg",
    color: "from-[#F3D9DC] to-[#b8924a]",
    badge: "Romantique & Féerique",
    category: "Mariage",
    compatibleEvents: ["Mariage", "Anniversaire de mariage"],
    liveUrl: "/invitation-rose-or"
  },
  {
    id: ANNIVERSAIRE_MODEL_ID,
    name: "Anniversaire Bordeaux & Or",
    subtitle: "Deux pages : photo « Happy Birthday » & carte aux roses dorées",
    image: "/invit-anniversaire-cover.jpg",
    color: "from-[#6b1428] to-[#c9a35c]",
    badge: "Anniversaire Prestige",
    category: "Anniversaire",
    compatibleEvents: ["Anniversaire"],
    liveUrl: "/invitation-anniversaire"
  }
];

type ServiceFilter = "tous" | "animée" | "carte" | "voeu" | "mot_doux" | "couple";

const matchesServiceFilter = (m: ModelItem, filter: ServiceFilter): boolean => {
  if (filter === "tous") return true;
  const k = (m.kind || "animée").toLowerCase();
  if (filter === "animée") return k === "animée" || k === "animee";
  if (filter === "carte") return k === "carte" || k === "statique";
  if (filter === "voeu") return k === "voeu";
  if (filter === "mot_doux") return k === "mot_doux";
  if (filter === "couple") return k === "couple";
  return true;
};

// Types d'événements adaptatifs pour le format/service sélectionné (uniquement ceux qui ont des modèles > 0)
const buildEventCategories = (models: ModelItem[]): { id: string; label: string; icon: string; count: number }[] => {
  const allNames = new Set<string>(EVENT_TYPES as readonly string[]);
  for (const m of models) {
    for (const ev of m.compatibleEvents || []) {
      if (ev && ev.trim()) allNames.add(ev.trim());
    }
  }

  const list = Array.from(allNames)
    .map((t) => ({
      id: t,
      label: t,
      icon: (EVENT_ICONS as Record<string, string>)[t] || "🎉",
      count: models.filter((m) => (m.compatibleEvents || []).some((ev) => ev.toLowerCase() === t.toLowerCase())).length,
    }))
    .filter((item) => item.count > 0);

  list.sort((a, b) => {
    const idxA = (EVENT_TYPES as readonly string[]).indexOf(a.id);
    const idxB = (EVENT_TYPES as readonly string[]).indexOf(b.id);
    return (idxA >= 0 ? idxA : 999) - (idxB >= 0 ? idxB : 999);
  });

  return list;
};

interface VerifiedClientUser {
  id: string;
  email: string;
  fullName: string;
  phone: string;
}

interface CreateStudioProps {
  mode?: CreateStudioMode;
  initialPublishedModels?: Record<string, ModelDefaultRow>;
  initialCustomModels?: CustomModelRow[];
  initialModelPrices?: ModelPriceMap;
  initialVerifiedUser?: VerifiedClientUser | null;
}

function CreateExpressStudioContent({
  mode,
  initialPublishedModels = {},
  initialCustomModels = [],
  initialModelPrices = {},
  initialVerifiedUser = null,
}: CreateStudioProps & { mode: CreateStudioMode }) {
  const inDashboard = mode === 'dashboard';
  const router = useRouter();
  const searchParams = useSearchParams();
  const modelParam = searchParams.get('model');
  const supabase = createClient();

  // Modale de prévisualisation plein écran du résultat avec modifications
  const [isPreviewFullScreenOpen, setIsPreviewFullScreenOpen] = useState(false);

  // État de sélection du modèle : afficher la galerie par défaut, sauf si un modèle est spécifié dans l'URL
  const [hasChosenModel, setHasChosenModel] = useState<boolean>(() => Boolean(searchParams.get('model')));

  // Événement, format/service & Modèle sélectionné
  const categoryParam = searchParams.get('category') || searchParams.get('cat');
  const formatParam = searchParams.get('format') || searchParams.get('type');
  const eventParam = searchParams.get('event') || searchParams.get('evt');

  const resolveInitialService = (fmt: string | null, cat: string | null): ServiceFilter => {
    const f = (fmt || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    if (f === "carte" || f === "cartes" || f === "statique" || f === "statiques") return "carte";
    if (f === "animee" || f === "animees" || f === "video") return "animée";
    const c = (cat || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    if (c === "carte" || c === "cartes" || c === "statique" || c === "statiques") return "carte";
    if (c === "animee" || c === "animees") return "animée";
    if (c === "voeux" || c === "voeu") return "voeu";
    if (c === "mots_doux" || c === "mots-doux" || c === "mot_doux" || c === "mot-doux" || c === "mots doux" || c === "mot doux") return "mot_doux";
    if (c === "couple" || c === "espace_couple" || c === "espace-couple" || c === "invitations_couple") return "couple";
    return "tous";
  };

  const resolveInitialEvent = (evt: string | null, cat: string | null): string => {
    if (evt && evt.trim() && evt.toLowerCase() !== "all" && evt.toLowerCase() !== "tous") return evt.trim();
    const c = (cat || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    if (!c || ["tous", "all", "invitations", "invitation", "evenementielles", "carte", "cartes", "statique", "statiques", "animee", "animees", "voeux", "voeu", "mots_doux", "mots-doux", "mot_doux", "mot-doux", "mots doux", "mot doux", "couple", "espace_couple", "espace-couple", "invitations_couple"].includes(c)) {
      return "Tous";
    }
    if (c === "noel") return "Noël";
    if (c === "fetes" || c === "nouvel-an" || c.includes("fin")) return "Fêtes de fin d'année";
    return cat!.trim();
  };

  const [selectedServiceFilter, setSelectedServiceFilter] = useState<ServiceFilter>(() => {
    if (searchParams.get('model') && !categoryParam && !formatParam) return "tous";
    return resolveInitialService(formatParam, categoryParam);
  });

  const [selectedEventCategory, setSelectedEventCategory] = useState<string>(() => {
    if (searchParams.get('model') && !categoryParam && !eventParam) return "Tous";
    return resolveInitialEvent(eventParam, categoryParam);
  });
  const [selectedModelId, setSelectedModelId] = useState<string>(() => {
    const p = searchParams.get('model');
    return p || "custom:fatou-ibrahima-v2";
  });
  const [searchQuery, setSearchQuery] = useState<string>(() => searchParams.get('q') || "");

  useEffect(() => {
    const cat = searchParams.get('category') || searchParams.get('cat');
    const fmt = searchParams.get('format') || searchParams.get('type');
    const evt = searchParams.get('event') || searchParams.get('evt');
    const mdl = searchParams.get('model');
    setSelectedServiceFilter(resolveInitialService(fmt, cat));
    setSelectedEventCategory(resolveInitialEvent(evt, cat));
    if (!mdl && (cat || fmt || evt)) {
      setHasChosenModel(false);
    }
  }, [searchParams]);

  // État d'édition dédié aux Vœux, Mots Doux & Invitations Couple
  const [cartesContent, setCartesContent] = useState<CartesStudioValue>({
    recipient: "Mon Amour",
    sender: "Moi",
    kicker: "Attention Particulière",
    title: "Pour que tu n'oublies jamais à quel point tu comptes",
    message: "Au milieu du bruit du monde, il y a ton sourire qui apaise tout. Je voulais simplement te rappeler à quel point ma vie a pris une saveur unique depuis que tu en fais partie.",
    music: "",
    sealColor: "ruby",
    paperTheme: "rose",
    rendezVousDate: "Ce vendredi soir",
    rendezVousTime: "20h30 précises",
    rendezVousPlace: "Lieu secret... Je passe te chercher en bas",
    dressCode: "Chic & Séduction",
  });
  const [isCartesModalOpen, setIsCartesModalOpen] = useState(false);
  const isCardStudioModel = false;

  // Modèles ajustés, classés ou retirés du site par l'admin (studio des modèles)
  const [publishedModels, setPublishedModels] = useState<Record<string, ModelDefaultRow>>(initialPublishedModels);
  const [modelPrices, setModelPrices] = useState<ModelPriceMap>(initialModelPrices);
  const classifiedModels = useMemo(
    () =>
      CATALOG_MODELS.map((m) => {
        const c = classificationOf(publishedModels[m.id], defaultClassification(m.id));
        return {
          ...m,
          name: modelNameOf(publishedModels[m.id], m.name),
          image: modelCoverOf(publishedModels[m.id], m.image),
          compatibleEvents: c.events,
          category: c.events[0] ?? m.category,
          kind: c.type as InvitationKind,
          priceFcfa: resolveModelPrice(m.id, c.type, modelPrices),
        };
      }),
    [publishedModels, modelPrices]
  );
  // Modèles importés par l'admin (ZIP / HTML), publiés
  const [customModels, setCustomModels] = useState<CustomModelRow[]>(initialCustomModels);
  const [customContents, setCustomContents] = useState<Record<string, CustomValues>>({});
  const reloadCustoms = React.useCallback((force = false) => {
    if (force) invalidateCustomModelsCache();
    return fetchCustomModels(createClient(), { publishedOnly: true, force }).then((rows) => {
      setCustomModels(rows);
    });
  }, []);

  useEffect(() => {
    reloadCustoms(true);
  }, [reloadCustoms]);
  const customItems = useMemo(
    () =>
      customModels.map((m) => {
        const mockMatch = mockInvitationModels.find((b) => b.id === `invit-${m.slug}` || b.liveUrl?.includes(m.slug));
        const id = customModelId(m.slug);
        return {
          id,
          name: m.name,
          subtitle: mockMatch?.description || "Création exclusive Evenium",
          image: m.cover_url || mockMatch?.thumbnail || "/invit-velours-cover.jpg",
          color: "",
          // « Nouveau » seulement pendant 30 jours après la publication
          badge: m.published_at && Date.now() - new Date(m.published_at).getTime() < 30 * 864e5 ? "Nouveau" : "",
          category: m.event_types[0] ?? mockMatch?.category ?? "Mariage",
          compatibleEvents: m.event_types && m.event_types.length > 0 ? m.event_types : (mockMatch?.events || ["Mariage"]),
          liveUrl: customModelUrl(m),
          kind: m.invitation_type as InvitationKind,
          priceFcfa: resolveModelPrice(id, m.invitation_type, modelPrices),
        };
      }),
    [customModels, modelPrices]
  );
  const siteModels = useMemo(() => {
    const isExcluded = (idOrSlug: string) => {
      const slug = idOrSlug.replace(/^(custom:|invit-)/, "");
      const cid = customModelId(slug);
      const invId = `invit-${slug}`;
      const r = publishedModels[idOrSlug] || publishedModels[cid] || publishedModels[slug] || publishedModels[invId];
      if (!r) return false;
      return r.is_hidden || isModelDeleted(r);
    };
    return [
      ...customItems.filter((m) => !isExcluded(m.id)),
      ...classifiedModels.filter((m) => !isExcluded(m.id)),
    ];
  }, [classifiedModels, publishedModels, customItems]);
  const customOf = (id: string) => {
    if (!id) return null;
    return (
      customModels.find(
        (m) =>
          customModelId(m.slug) === id ||
          `invit-${m.slug}` === id ||
          m.slug === id ||
          (isCustomModelId(id) && slugOfModelId(id) === m.slug)
      ) ?? null
    );
  };
  /** Contenu en cours d'un modèle importé (sinon celui publié par l'admin) */
  const customContentOf = (m: CustomModelRow) => customContents[customModelId(m.slug)] ?? customValues(m.fields, m.content);

  // Onglets de formats & services (Invitations animées, Cartes statiques, Vœux, Mots doux, Couple) avec tarifs dynamiques et compteurs
  const serviceTabs = useMemo(() => {
    const animee = siteModels.filter((m) => matchesServiceFilter(m, "animée"));
    const carte = siteModels.filter((m) => matchesServiceFilter(m, "carte"));
    const voeu = siteModels.filter((m) => matchesServiceFilter(m, "voeu"));
    const motDoux = siteModels.filter((m) => matchesServiceFilter(m, "mot_doux"));
    const couple = siteModels.filter((m) => matchesServiceFilter(m, "couple"));
    const list: { id: ServiceFilter; label: string; price?: string; count: number }[] = [
      { id: "tous", label: "Tous", count: siteModels.length },
      { id: "animée", label: "Invitations animées", price: summarizeKindPricing(animee, "animée", modelPrices).shortLabel, count: animee.length },
      { id: "carte", label: "Cartes statiques", price: summarizeKindPricing(carte, "carte", modelPrices).shortLabel, count: carte.length },
      { id: "voeu", label: "Vœux", price: summarizeKindPricing(voeu, "voeu", modelPrices).shortLabel, count: voeu.length },
      { id: "mot_doux", label: "Mots doux", price: summarizeKindPricing(motDoux, "mot_doux", modelPrices).shortLabel, count: motDoux.length },
      { id: "couple", label: "Couple", price: summarizeKindPricing(couple, "couple", modelPrices).shortLabel, count: couple.length },
    ];
    return list.filter((t) => t.id === "tous" || t.count > 0);
  }, [siteModels, modelPrices]);

  // Sous-filtres d'événements pour le format/service sélectionné
  const eventCategories = useMemo(() => {
    const base = siteModels.filter((m) => matchesServiceFilter(m, selectedServiceFilter));
    return buildEventCategories(base);
  }, [siteModels, selectedServiceFilter]);

  // Synchronisation du modèle choisi depuis les paramètres d'URL (ex: /create?model=invit-9)
  useEffect(() => {
    if (!modelParam) return;
    const p = modelParam.toLowerCase().trim();
    let foundId: string | null = null;
    if (p === 'invit-1' || p === 'velours' || p === 'velours-bordeaux') {
      foundId = VELOURS_MODEL_ID;
    } else if (p === 'invit-8' || p === 'sceau' || p === 'sceau-dor' || p === 'sceau-d-or') {
      foundId = SCEAU_MODEL_ID;
    } else if (p === 'invit-9' || p === 'ivoire' || p === 'ivoire-couture') {
      foundId = IVOIRE_MODEL_ID;
    } else if (p === 'invit-10' || p === 'rose-or' || p === 'rose-poudree') {
      foundId = ROSE_OR_MODEL_ID;
    } else if (p === 'invit-11' || p === 'anniversaire') {
      foundId = ANNIVERSAIRE_MODEL_ID;
    } else {
      const found = CATALOG_MODELS.find(m => m.id === modelParam || m.id.toLowerCase() === p);
      if (found) foundId = found.id;
    }
    if (foundId) {
      setSelectedModelId(foundId);
      setHasChosenModel(true);
      // Le filtre d'événement suit le modèle, sinon il serait remplacé par un modèle compatible
      const model = CATALOG_MODELS.find(m => m.id === foundId);
      if (model && !model.compatibleEvents.includes(selectedEventCategory)) setSelectedEventCategory(model.category);
    }
  }, [modelParam]);

  // Lien direct vers un modèle importé (ex. depuis sa démo) : ouvert dès que la liste est chargée
  useEffect(() => {
    if (!modelParam || !isCustomModelId(modelParam)) return;
    const targetId = isCustomModelId(modelParam) ? customModelId(slugOfModelId(modelParam)) : modelParam;
    const item = customItems.find((m) => m.id === targetId || m.id === modelParam);
    if (!item) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedModelId(item.id);
    setHasChosenModel(true);
    if (!item.compatibleEvents.includes(selectedEventCategory) && selectedEventCategory !== "Tous") setSelectedEventCategory(item.category);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelParam, customItems]);

  // Choisir un modèle depuis la galerie
  const handleChooseModel = (modelId: string) => {
    const model = [...classifiedModels, ...customItems].find(m => m.id === modelId);
    if (model && selectedEventCategory !== "Tous" && !model.compatibleEvents.includes(selectedEventCategory)) setSelectedEventCategory(model.category);
    setSelectedModelId(modelId);
    setHasChosenModel(true);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('model', modelId);
      window.history.replaceState(null, '', url.toString());
    }
  };

  // Revenir à la galerie des modèles
  const handleReturnToGallery = () => {
    setHasChosenModel(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('model');
      window.history.replaceState(null, '', url.pathname);
    }
  };

  // État complet d'édition pour chaque modèle (initialisé avec defaults)
  const [veloursContent, setVeloursContent] = useState<VeloursContent>(DEFAULT_VELOURS);
  const [sceauContent, setSceauContent] = useState<SceauContent>(DEFAULT_SCEAU);
  const [ivoireContent, setIvoireContent] = useState<IvoireContent>(DEFAULT_IVOIRE);
  const [roseOrContent, setRoseOrContent] = useState<RoseOrContent>(DEFAULT_ROSE_OR);
  const [anniversaireContent, setAnniversaireContent] = useState<AnniversaireContent>(DEFAULT_ANNIVERSAIRE);
  const defaultsHydratedRef = useRef(false);
  const pendingEventIdRef = useRef<string | null>(null);
  const [cardOnlineAvailable, setCardOnlineAvailable] = useState(false);

  useEffect(() => {
    getAvailablePaymentModesAction()
      .then((m) => setCardOnlineAvailable(Boolean(m.cardOnline)))
      .catch(() => {});
  }, []);

  // Modèles ajustés par l'admin (studio des modèles) : chargés au montage sans jamais écraser les saisies en cours du client
  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    const reload = (force = false) => {
      if (force) {
        invalidateModelDefaultsCache();
        invalidateCustomModelsCache();
        invalidateModelPricesCache();
      }
      reloadCustoms(force);
      fetchModelPrices(supabase, force).then((pricesMap) => {
        if (!cancelled) setModelPrices(pricesMap);
      });
      fetchModelDefaults(supabase, force).then((rows) => {
        if (cancelled) return;
        setPublishedModels(rows);
        if (!defaultsHydratedRef.current) {
          defaultsHydratedRef.current = true;
          if (rows[VELOURS_MODEL_ID]?.content) setVeloursContent(veloursDefaults(rows[VELOURS_MODEL_ID].content as any));
          if (rows[SCEAU_MODEL_ID]?.content) setSceauContent(sceauDefaults(rows[SCEAU_MODEL_ID].content as any));
          if (rows[IVOIRE_MODEL_ID]?.content) setIvoireContent(ivoireDefaults(rows[IVOIRE_MODEL_ID].content as any));
          if (rows[ROSE_OR_MODEL_ID]?.content) setRoseOrContent(roseOrDefaults(rows[ROSE_OR_MODEL_ID].content as any));
          if (rows[ANNIVERSAIRE_MODEL_ID]?.content) setAnniversaireContent(anniversaireDefaults(rows[ANNIVERSAIRE_MODEL_ID].content as any));
        }
      });
    };

    reload();

    const unsubSync = subscribeToSync("models", () => reload(true));

    // Abonnement Supabase Realtime : recharger aussi quand la grille des tarifs par modèle change
    const channel = supabase
      .channel("create_studio_models_realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "invitation_model_defaults" },
        (payload) => {
          const id = String((payload.new as { model_id?: string } | null)?.model_id || (payload.old as { model_id?: string } | null)?.model_id || "");
          if (id === MODEL_PRICING_ROW_ID) {
            invalidateModelPricesCache();
            fetchModelPrices(supabase, true).then((pricesMap) => {
              if (!cancelled) setModelPrices(pricesMap);
            });
            return;
          }
          if (id.startsWith("__")) return;
          reload(true);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "custom_invitation_models" },
        () => reload(true)
      )
      .subscribe();

    return () => {
      cancelled = true;
      unsubSync();
      supabase.removeChannel(channel);
    };
  }, []);

  // Si le modèle actuellement sélectionné a été désactivé par l'admin, basculer automatiquement sur le premier modèle actif disponible
  useEffect(() => {
    if (siteModels.length > 0 && !siteModels.some((m) => m.id === selectedModelId)) {
      setSelectedModelId(siteModels[0].id);
    }
  }, [siteModels, selectedModelId]);

  const publishedContent = (id: string) => publishedModels[id]?.content as any;

  // Synchronisation des champs communs lors du changement de modèle
  const handleModelChange = (newModelId: string) => {
    // Si l'utilisateur a modifié des noms ou dates dans le modèle courant, on synchronise vers le nouveau modèle
    if (selectedModelId === VELOURS_MODEL_ID) {
      const { partnerA, partnerB, date, time, venue, city } = veloursContent;
      if (newModelId === SCEAU_MODEL_ID) {
        setSceauContent(prev => ({ ...prev, partnerA, partnerB, date, time, venue, city }));
      } else if (newModelId === IVOIRE_MODEL_ID) {
        setIvoireContent(prev => ({ ...prev, partnerA, partnerB, date, time }));
      } else if (newModelId === ROSE_OR_MODEL_ID) {
        setRoseOrContent(prev => ({ ...prev, partnerA, partnerB, date, time, venue }));
      }
    } else if (selectedModelId === SCEAU_MODEL_ID) {
      const { partnerA, partnerB, date, time, venue, city } = sceauContent;
      if (newModelId === VELOURS_MODEL_ID) {
        setVeloursContent(prev => ({ ...prev, partnerA, partnerB, date, time, venue, city }));
      } else if (newModelId === IVOIRE_MODEL_ID) {
        setIvoireContent(prev => ({ ...prev, partnerA, partnerB, date, time }));
      } else if (newModelId === ROSE_OR_MODEL_ID) {
        setRoseOrContent(prev => ({ ...prev, partnerA, partnerB, date, time, venue }));
      }
    }
    setSelectedModelId(newModelId);
  };

  // Modèle actuel
  const currentModel = useMemo(() => {
    return [...classifiedModels, ...customItems].find(m => m.id === selectedModelId) || classifiedModels[0];
  }, [selectedModelId, classifiedModels, customItems]);

  // Carte statique : pas de musique (à l'édition, à l'achat et après)
  const isStaticCard = currentModel?.kind === 'carte';

  // Filtrage des modèles selon le format/service (Animées / Cartes / Vœux / Mots doux / Couple), l'événement et la recherche
  const filteredModels = useMemo(() => {
    let result = siteModels.filter((m) => matchesServiceFilter(m, selectedServiceFilter));

    if (selectedEventCategory !== "Tous") {
      result = result.filter((m) =>
        (m.compatibleEvents || []).some((ev) => ev.toLowerCase() === selectedEventCategory.toLowerCase())
      );
    }

    if (searchQuery.trim()) {
      result = result.filter((m) =>
        modelMatchesQuery(searchQuery, {
          id: m.id,
          name: m.name,
          category: m.category,
          subtitle: m.subtitle,
          events: m.compatibleEvents,
          kind: m.kind,
        })
      );
    }

    return result;
  }, [selectedServiceFilter, selectedEventCategory, searchQuery, siteModels]);

  const globalSearchCount = useMemo(() => {
    if (!searchQuery.trim() || filteredModels.length > 0) return 0;
    return siteModels.filter((m) =>
      modelMatchesQuery(searchQuery, {
        id: m.id,
        name: m.name,
        category: m.category,
        subtitle: m.subtitle,
        events: m.compatibleEvents,
        kind: m.kind,
      })
    ).length;
  }, [searchQuery, filteredModels.length, siteModels]);

  // Si l'événement choisi n'existe pas dans le format/service sélectionné, revenir à "Tous"
  useEffect(() => {
    if (selectedEventCategory !== "Tous") {
      const exists = eventCategories.some((e) => e.id.toLowerCase() === selectedEventCategory.toLowerCase());
      if (!exists) setSelectedEventCategory("Tous");
    }
  }, [eventCategories, selectedEventCategory]);

  // Chargement à la demande des champs complets d'un modèle importé lorsqu'il est sélectionné
  useEffect(() => {
    if (!isCustomModelId(selectedModelId)) return;
    const slug = selectedModelId.replace(/^custom:/, "");
    const m = customModels.find((x) => x.slug === slug);
    if (m && (!m.fields || m.fields.length === 0)) {
      fetchCustomModel(supabase, slug).then((full) => {
        if (full) {
          setCustomModels((prev) => prev.map((x) => (x.slug === slug ? full : x)));
        }
      });
    }
  }, [selectedModelId, customModels, supabase]);

  // Modèle retiré du site alors qu'il était ouvert par un lien : retour à la galerie
  useEffect(() => {
    if (!hasChosenModel || !selectedModelId) return;
    const slug = selectedModelId.replace(/^(custom:|invit-)/, "");
    const cid = customModelId(slug);
    const invId = `invit-${slug}`;
    const r = publishedModels[selectedModelId] || publishedModels[cid] || publishedModels[slug] || publishedModels[invId];
    if (r && (r.is_hidden || isModelDeleted(r))) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHasChosenModel(false);
    }
  }, [publishedModels, selectedModelId, hasChosenModel]);

  // Si le modèle actuellement sélectionné n'est pas compatible avec la nouvelle catégorie, basculer sur le premier disponible
  useEffect(() => {
    if (hasChosenModel && siteModels.some((m) => m.id === selectedModelId)) return;
    const isCurrentCompatible = filteredModels.some(m => m.id === selectedModelId);
    if (!isCurrentCompatible && filteredModels.length > 0) {
      setSelectedModelId(filteredModels[0].id);
    }
  }, [selectedEventCategory, filteredModels, selectedModelId, hasChosenModel, siteModels]);

  const [demoModelId, setDemoModelId] = useState<string | null>(null);
  const demoOpenRef = useRef(false);
  const demoModelIdRef = useRef<string | null>(null);
  const selectedModelIdRef = useRef(selectedModelId);
  useEffect(() => {
    selectedModelIdRef.current = selectedModelId;
  }, [selectedModelId]);

  useEffect(() => {
    demoOpenRef.current = !!demoModelId;
    demoModelIdRef.current = demoModelId;
  }, [demoModelId]);

  // Aperçu plein écran : la page de création ne défile pas derrière
  useEffect(() => {
    if (!isPreviewFullScreenOpen && !demoModelId) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isPreviewFullScreenOpen, demoModelId]);

  // Modale de finalisation & paiement
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const handleFinalizeFromEditor = () => {
    setIsCheckoutModalOpen(true);
  };

  // Studio natif (modèle avec son propre éditeur, ex. Loy) : une seule barre Modifier en ligne · Aperçu · Sauvegarder
  const selectedSlug = isCustomModelId(selectedModelId) ? slugOfModelId(selectedModelId) : null;
  const isNativeStudio = hasNativeStudio(selectedSlug);
  const [studioTab, setStudioTab] = useState<'edit' | 'preview'>('edit');
  const [studioBusy, setStudioBusy] = useState(0);
  const [studioReady, setStudioReady] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStudioTab('edit');
    setStudioBusy(0);
    setStudioReady(false);
  }, [selectedModelId, hasChosenModel]);
  const switchStudioTab = (tab: 'edit' | 'preview') => {
    setStudioTab(tab);
    try {
      iframeRef.current?.contentWindow?.postMessage({ type: 'loy:tab', tab }, window.location.origin);
    } catch { }
  };
  const handleStudioSave = () => {
    if (studioBusy > 0) return;
    // Dernier état de l'éditeur (déjà reçu en direct), puis tunnel de paiement
    try {
      iframeRef.current?.contentWindow?.postMessage({ type: 'loy:get' }, window.location.origin);
    } catch { }
    setTimeout(() => setIsCheckoutModalOpen(true), 120);
  };

  // Raccourci clavier universel Échap pour fermer les modales et studios
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName?.toLowerCase();
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
      if (e.key === "Escape") {
        if (isCheckoutModalOpen) {
          setIsCheckoutModalOpen(false);
        } else if (isPreviewFullScreenOpen) {
          setIsPreviewFullScreenOpen(false);
        } else if (demoModelId) {
          setDemoModelId(null);
        } else if (hasChosenModel) {
          handleReturnToGallery();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isCheckoutModalOpen, isPreviewFullScreenOpen, demoModelId, hasChosenModel]);

  // Écouteurs globaux pour la communication avec les boutons de l'invitation
  useEffect(() => {
    const handleClose = () => {
      if (demoOpenRef.current) {
        setDemoModelId(null);
      } else {
        setIsPreviewFullScreenOpen(false);
      }
    };
    const handleCheckout = () => {
      if (demoOpenRef.current && demoModelIdRef.current) {
        handleChooseModel(demoModelIdRef.current);
        setDemoModelId(null);
        window.scrollTo({ top: 0 });
      } else {
        setIsPreviewFullScreenOpen(false);
        setIsCheckoutModalOpen(true);
      }
    };

    window.addEventListener('evenium:close-preview', handleClose);
    window.addEventListener('evenium:open-checkout', handleCheckout);

    const handleMessage = (e: MessageEvent) => {
      // Seules les pages des modèles (même domaine) dialoguent avec le studio
      if (e.origin !== window.location.origin) return;
      if (e.data?.type === 'loy:busy') {
        setStudioBusy(Math.max(0, Number(e.data.busy) || 0));
        return;
      }
      if (e.data?.type === 'loy:ready') {
        setStudioReady(true);
        return;
      }
      if (e.data?.type === 'evenium:content-change' && e.data?.content?.config) setStudioReady(true);
      if (e.data?.type === 'evenium:close-preview') handleClose();
      if (e.data?.type === 'evenium:open-checkout') handleCheckout();
      if (
        e.data?.type === 'evenium:content-change' ||
        e.data?.type === 'velours:content' ||
        e.data?.type === 'ev:content'
      ) {
        const updated = e.data.content || e.data.values || e.data.data;
        if (updated) {
          const currentId = selectedModelIdRef.current;
          if (currentId === VELOURS_MODEL_ID) setVeloursContent((prev: any) => ({ ...prev, ...updated }));
          else if (currentId === SCEAU_MODEL_ID) setSceauContent((prev: any) => ({ ...prev, ...updated }));
          else if (currentId === IVOIRE_MODEL_ID) setIvoireContent((prev: any) => ({ ...prev, ...updated }));
          else if (currentId === ROSE_OR_MODEL_ID) setRoseOrContent((prev: any) => ({ ...prev, ...updated }));
          else if (currentId === ANNIVERSAIRE_MODEL_ID) setAnniversaireContent((prev: any) => ({ ...prev, ...updated }));
          else if (isCustomModelId(currentId)) {
            setCustomContents((all) => ({ ...all, [customModelId(slugOfModelId(currentId))]: updated }));
          }
        }
      }
    };
    window.addEventListener('message', handleMessage);

    return () => {
      window.removeEventListener('evenium:close-preview', handleClose);
      window.removeEventListener('evenium:open-checkout', handleCheckout);
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  // Formule & Paiement (Formule Premium unique : Invitation + Suivi des réponses)
  const selectedPlan = 'Premium' as const;
  const [eventDetails, setEventDetails] = useState<EventDetails>(EMPTY_EVENT_DETAILS);
  const [showDetailsErrors, setShowDetailsErrors] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'wave' | 'om' | 'card'>('wave');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [cardData, setCardData] = useState<CreditCardData>({
    cardHolder: '',
    cardNumber: '',
    cardExpiry: '',
    cardCvc: '',
  });

  // Authentification de l'organisateur (pré-hydratée côté serveur si déjà dans Supabase → zéro flash)
  const [currentUser, setCurrentUser] = useState<any>(() =>
    initialVerifiedUser
      ? {
          id: initialVerifiedUser.id,
          email: initialVerifiedUser.email,
          user_metadata: { full_name: initialVerifiedUser.fullName },
        }
      : null,
  );
  const [checkingSession, setCheckingSession] = useState<boolean>(!initialVerifiedUser);
  const [email, setEmail] = useState(initialVerifiedUser?.email || '');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(initialVerifiedUser?.fullName || '');
  const [customEventName, setCustomEventName] = useState<string>('');

  // États de soumission & succès standard
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [standardSuccessEvent, setStandardSuccessEvent] = useState<any>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCreds, setCopiedCreds] = useState(false);

  // Pré-remplissage des informations déjà renseignées (Persistance)
  useEffect(() => {
    try {
      const saved = localStorage.getItem('evenium_client_saved_info');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.fullName && !fullName) setFullName(parsed.fullName);
        if (parsed.email && !email) setEmail(parsed.email);
        if (parsed.phoneNumber && !phoneNumber) setPhoneNumber(parsed.phoneNumber);
        if (parsed.cardHolder) {
          setCardData(prev => ({ ...prev, cardHolder: parsed.cardHolder }));
        }
      }
    } catch { }
  }, []);

  // Vérifier en direct dans Supabase si le compte de la session existe toujours
  // (si déjà inscrit dans Supabase → pas de mail/mot de passe redemandé ; si retiré de Supabase → purge et redemande)
  const syncVerifiedSession = useCallback(async () => {
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const hintId = sessData?.session?.user?.id || null;
      const check = await verifyActiveSessionAccountAction(hintId);

      if (check.active && check.user) {
        setCurrentUser({
          id: check.user.id,
          email: check.user.email,
          user_metadata: { full_name: check.user.fullName },
        });
        setEmail(check.user.email);
        if (check.user.fullName) setFullName(check.user.fullName);
        if (check.user.phone && !phoneNumber) setPhoneNumber(check.user.phone);
      } else {
        if (check.removed || hintId) {
          await supabase.auth.signOut().catch(() => {});
          try {
            localStorage.removeItem("evenium_client_saved_info");
          } catch { }
          setEmail('');
          setPassword('');
        }
        setCurrentUser(null);
      }
    } catch {
    } finally {
      setCheckingSession(false);
    }
  }, [supabase, phoneNumber]);

  useEffect(() => {
    syncVerifiedSession();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'SIGNED_OUT') {
        syncVerifiedSession();
      }
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, [supabase, syncVerifiedSession]);

  // Re-vérifier à chaque ouverture de la modale de validation (détecte immédiatement si le mail a été retiré de Supabase)
  useEffect(() => {
    if (isCheckoutModalOpen) {
      syncVerifiedSession();
    }
  }, [isCheckoutModalOpen, syncVerifiedSession]);

  // URL de l'iframe du modèle sélectionné (aperçu propre sans l'ancien système d'édition superposé)
  const previewIframeSrc = useMemo(() => {
    let base = "/invitation-mariage";
    if (selectedModelId === SCEAU_MODEL_ID) base = "/invitation-sceau-dor";
    else if (selectedModelId === IVOIRE_MODEL_ID) base = "/invitation-ivoire";
    else if (selectedModelId === ROSE_OR_MODEL_ID) base = "/invitation-rose-or";
    else if (selectedModelId === ANNIVERSAIRE_MODEL_ID) base = "/invitation-anniversaire";
    else if (isCustomModelId(selectedModelId)) {
      const custom = customOf(selectedModelId);
      base = custom ? customModelUrl(custom) : `/m/${slugOfModelId(selectedModelId)}/index.html`;
      // Éditeur intégré au modèle : ouvert directement, sans barre interne (celle du site suffit)
      if (hasNativeStudio(slugOfModelId(selectedModelId))) return `${base}${base.includes("?") ? "&" : "?"}studio=1`;
    }
    const delim = base.includes("?") ? "&" : "?";
    return `${base}${delim}preview=1&hideEdit=1&hideCta=1`;
  }, [selectedModelId, customModels]);

  // Extraction automatique des métadonnées de l'événement depuis le contenu complet de l'invitation
  const eventMetadata = useMemo(() => {
    let name = "";
    let date = "";
    let time = "";
    let location = "";
    let welcomeTitle = "";
    let welcomeText = "";
    let contentJson: any = null;

    const formatCoupleTitle = (cat: string, partnerA?: string, partnerB?: string) => {
      const pA = partnerA?.trim();
      const pB = partnerB?.trim();
      if (cat === "Anniversaire de mariage") {
        return pB
          ? `Anniversaire de mariage de ${pA || "—"} & ${pB}`
          : `Anniversaire de mariage de ${pA || "Mon Événement"}`;
      }
      const isSingle = ["Baptême", "Anniversaire", "Noël", "Fêtes de fin d'année"].includes(cat);
      if (isSingle || !pB) {
        const prefix = cat === "Anniversaire"
          ? "Anniversaire de"
          : cat === "Baptême"
            ? "Baptême de"
            : cat === "Noël"
              ? "Célébration de Noël de"
              : cat === "Fêtes de fin d'année"
                ? "Fêtes de fin d'année de"
                : cat;
        return `${prefix} ${pA || "Mon Événement"}`;
      }
      return `Mariage de ${pA} & ${pB}`;
    };

    if (selectedModelId === VELOURS_MODEL_ID) {
      name = formatCoupleTitle(selectedEventCategory, veloursContent.partnerA, veloursContent.partnerB);
      date = veloursContent.date;
      time = veloursContent.time;
      location = [veloursContent.venue, veloursContent.city].filter(Boolean).join(", ");
      welcomeTitle = veloursContent.welcomeTitle || name;
      welcomeText = veloursContent.welcomeText;
      contentJson = veloursContent;
    } else if (selectedModelId === SCEAU_MODEL_ID) {
      name = formatCoupleTitle(selectedEventCategory, sceauContent.partnerA, sceauContent.partnerB);
      date = sceauContent.date;
      time = sceauContent.time;
      location = [sceauContent.venue, sceauContent.city].filter(Boolean).join(", ");
      welcomeTitle = sceauContent.welcomeTitle || name;
      welcomeText = sceauContent.welcomeText;
      contentJson = sceauContent;
    } else if (selectedModelId === IVOIRE_MODEL_ID) {
      name = formatCoupleTitle(selectedEventCategory, ivoireContent.partnerA, ivoireContent.partnerB);
      date = ivoireContent.date;
      time = ivoireContent.time;
      const v0 = ivoireContent.venues?.[0];
      location = [v0?.name, v0?.address].filter(Boolean).join(", ");
      welcomeTitle = ivoireContent.welcomeLead || name;
      welcomeText = ivoireContent.welcomeText;
      contentJson = ivoireContent;
    } else if (selectedModelId === ROSE_OR_MODEL_ID) {
      name = formatCoupleTitle(selectedEventCategory, roseOrContent.partnerA, roseOrContent.partnerB);
      date = roseOrContent.date;
      time = roseOrContent.time;
      location = [roseOrContent.venue, roseOrContent.address].filter(Boolean).join(", ");
      welcomeTitle = roseOrContent.kicker || name;
      welcomeText = roseOrContent.quote;
      contentJson = roseOrContent;
    } else if (selectedModelId === ANNIVERSAIRE_MODEL_ID) {
      const c = anniversaireContent;
      name = `Anniversaire de ${c.celebrant || "Mon Événement"}`;
      date = c.date;
      time = c.time;
      location = [c.venueName, c.venueCity].filter(Boolean).join(", ");
      welcomeTitle = [c.kicker, c.title].filter(Boolean).join(" ") || name;
      welcomeText = c.message;
      contentJson = c;
    } else if (isCustomModelId(selectedModelId)) {
      const m = customOf(selectedModelId);
      if (m) {
        const raw: any = customContentOf(m) || {};
        const val: any = { ...raw };
        const txt = { ...(val.texts || {}) };
        // Modèle à éditeur intégré : noms, date et lieu lus dans sa configuration
        const cfg = val.config;
        // Modèles reliés par public/ev-studio.js : titre, date, heure et lieu calculés par le modèle
        const meta = cfg && typeof cfg === "object" ? cfg.meta : null;
        if (meta && typeof meta === "object") {
          if (!txt.title && typeof meta.title === "string" && meta.title.trim()) txt.title = meta.title.trim();
          if (!val.date && typeof meta.date === "string" && meta.date) val.date = meta.time ? `${meta.date}T${meta.time}` : meta.date;
          if (!txt.venue && typeof meta.location === "string" && meta.location) txt.venue = meta.location;
        }
        if (cfg && typeof cfg === "object" && cfg.couple && Array.isArray(cfg.events) && cfg.events.length) {
          const first = [...cfg.events].sort((a: any, b: any) => String(a.datetime).localeCompare(String(b.datetime)))[0];
          if (!txt.n1 && cfg.couple.bride) txt.n1 = cfg.couple.bride;
          if (!txt.n2 && cfg.couple.groom) txt.n2 = cfg.couple.groom;
          if (!val.date && first?.datetime) val.date = String(first.datetime);
          if (!txt.venue && first?.place) txt.venue = first.place;
          if (!meta && !txt.city && (first?.address || cfg.opening?.city)) txt.city = first.address || cfg.opening.city;
        }
        // Prénoms du couple : chercher n1/n2 (Redesign Fatou & Ibrahima), pA/pB, partnerA/partnerB, prenom1/prenom2, mariee/marie
        const pA = txt.n1 || txt.pA || txt.partnerA || txt.prenom1 || txt.mariee || val.n1 || val.partnerA || val.celebrant || '';
        const pB = txt.n2 || txt.pB || txt.partnerB || txt.prenom2 || txt.marie || val.n2 || val.partnerB || '';
        const explicitTitle = txt.eventName || txt.nomEvenement || txt.title || txt.titre || val.title || val.name || '';

        if (explicitTitle && explicitTitle.trim() && !explicitTitle.includes("{{")) {
          name = explicitTitle.trim();
        } else if (pA && pB) {
          name = formatCoupleTitle(selectedEventCategory, pA, pB);
        } else if (pA) {
          name = formatCoupleTitle(selectedEventCategory, pA);
        } else {
          const type = selectedEventCategory === "Tous" ? m.event_types[0] ?? "Événement" : selectedEventCategory;
          name = `${type} · ${m.name}`;
        }
        if (val.date) {
          const parts = String(val.date).split('T');
          if (parts[0]) date = parts[0];
          if (parts[1]) time = parts[1].slice(0, 5);
        }
        const progVenue = Array.isArray(val.prog) ? val.prog[0]?.l : null;
        if (txt.venue || progVenue || val.venue) {
          location = [txt.venue || progVenue || val.venue, txt.city || val.city].filter(Boolean).join(", ");
        }
        welcomeTitle = name;
        welcomeText = txt.quote || txt.welcome || welcomeText;
        contentJson = { values: raw };
      }
    }

    const officialName = customEventName.trim() || name.trim() || "Mon Événement";

    return {
      name: officialName,
      date: date || new Date().toISOString().split('T')[0],
      time: time || "16:00",
      location: location || "",
      // Valeurs réellement saisies dans l'invitation (sans valeur par défaut)
      rawDate: date || "",
      rawTime: time || "",
      rawLocation: location.trim(),
      welcomeTitle,
      welcomeText,
      contentJson
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedModelId, selectedEventCategory, veloursContent, sceauContent, ivoireContent, roseOrContent, anniversaireContent, customModels, customContents, customEventName]);

  // Identification précise des 3 grands univers de services Evenium
  const isVoeu = useMemo(() => {
    const cat = (currentModel?.category || selectedEventCategory || "").toLowerCase();
    const kind = (currentModel?.kind || "").toLowerCase();
    const name = (currentModel?.name || "").toLowerCase();
    return cat.includes("vœu") || cat.includes("voeu") || kind === "voeu" || name.includes("vœu") || name.includes("voeu") || name.includes("birthday queen");
  }, [currentModel, selectedEventCategory]);

  const isMotDoux = useMemo(() => {
    const cat = (currentModel?.category || selectedEventCategory || "").toLowerCase();
    const kind = (currentModel?.kind || "").toLowerCase();
    const name = (currentModel?.name || "").toLowerCase();
    return cat.includes("mots doux") || cat.includes("mot doux") || kind === "mot_doux" || name.includes("mot doux") || name.includes("lettre");
  }, [currentModel, selectedEventCategory]);

  const isCouple = useMemo(() => {
    const cat = (currentModel?.category || selectedEventCategory || "").toLowerCase();
    const kind = (currentModel?.kind || "").toLowerCase();
    const name = (currentModel?.name || "").toLowerCase();
    return !isMotDoux && (cat.includes("couple") || kind === "couple" || name.includes("rendez-vous") || name.includes("princesse") || name.includes("amour") || name.includes("notre rendez-vous"));
  }, [currentModel, selectedEventCategory, isMotDoux]);

  const isMicroService = isVoeu || isMotDoux || isCouple;
  // Tarif personnalisé du modèle s'il est configuré dans l'admin, sinon barème officiel par format/service
  const microFixedPrice = isMotDoux
    ? MOT_DOUX_PRICE_FCFA
    : isVoeu
      ? VOEU_PRICE_FCFA
      : isCouple
        ? COUPLE_PRICE_FCFA
        : COUPLE_PRICE_FCFA;
  const fallbackActualPrice = isMicroService
    ? microFixedPrice
    : (isStaticCard ? STATIC_CARD_PRICE_FCFA : ANIMATED_INVITATION_PRICE_FCFA);
  const customSelectedPrice = getCustomModelPrice(modelPrices, currentModel?.id || selectedModelId);
  const currentActualPrice = customSelectedPrice !== null ? customSelectedPrice : fallbackActualPrice;

  // Message d'accompagnement adapté au modèle et à son contexte (religieux, musulman, chrétien, baptême…)
  // Ne jamais injecter le titre du modèle acheté dans le message d'accompagnement.
  const defaultAccompaniment = useMemo(() => {
    return generateAccompanimentMessage({
      modelId: currentModel?.id,
      modelName: currentModel?.name,
      isStatic: isStaticCard,
      serviceType: currentModel?.kind,
      eventType: selectedEventCategory !== "Tous" ? selectedEventCategory : currentModel?.category,
      eventName: customEventName.trim() || eventMetadata.name,
      isVoeu,
      isMotDoux,
      isCouple,
      dateFormatted: eventMetadata.rawDate,
      time: eventMetadata.rawTime,
      location: eventMetadata.rawLocation,
    });
  }, [
    currentModel?.id,
    currentModel?.kind,
    currentModel?.category,
    currentModel?.name,
    isStaticCard,
    selectedEventCategory,
    customEventName,
    eventMetadata.name,
    eventMetadata.rawDate,
    eventMetadata.rawTime,
    eventMetadata.rawLocation,
    isVoeu,
    isMotDoux,
    isCouple,
  ]);

  const accompanimentSuggestions = useMemo(() => {
    return getAccompanimentSuggestions({
      modelId: currentModel?.id,
      modelName: currentModel?.name,
      isStatic: isStaticCard,
      serviceType: currentModel?.kind,
      eventType: selectedEventCategory !== "Tous" ? selectedEventCategory : currentModel?.category,
      eventName: customEventName.trim() || eventMetadata.name,
      isVoeu,
      isMotDoux,
      isCouple,
      dateFormatted: eventMetadata.rawDate,
      time: eventMetadata.rawTime,
      location: eventMetadata.rawLocation,
    });
  }, [
    currentModel?.id,
    currentModel?.kind,
    currentModel?.category,
    currentModel?.name,
    isStaticCard,
    selectedEventCategory,
    customEventName,
    eventMetadata.name,
    eventMetadata.rawDate,
    eventMetadata.rawTime,
    eventMetadata.rawLocation,
    isVoeu,
    isMotDoux,
    isCouple,
  ]);

  const [accompanimentMessage, setAccompanimentMessage] = useState<string>("");
  const lastAccompanimentModelRef = useRef<string>("");

  useEffect(() => {
    if (!accompanimentMessage || lastAccompanimentModelRef.current !== selectedModelId) {
      lastAccompanimentModelRef.current = selectedModelId;
      setAccompanimentMessage(defaultAccompaniment);
    }
  }, [defaultAccompaniment, accompanimentMessage, selectedModelId]);

  // Montant selon le format / service (Animée: 14 000 | Statique: 2 000 | Vœux: 1 500 | Mots doux: 1 500 | Couple: 5 000)
  const planPrice = currentActualPrice;

  // Date, heure et lieu de l'invitation reportés dans les détails tant que l'organisateur ne les modifie pas
  const detailsWithInvitation: EventDetails = {
    ...eventDetails,
    date: eventDetails.date || eventMetadata.rawDate,
    time: eventDetails.time || eventMetadata.rawTime,
    location: eventDetails.location || eventMetadata.rawLocation,
  };

  const [otpModalEmail, setOtpModalEmail] = useState<string | null>(null);

  // Action Finale : Inscription / Connexion + Paiement + Insertion en Base + Accès Dashboard & Partage
  const handleFinalActivation = async (e: React.FormEvent) => {
    e.preventDefault();
    await runFinalActivation();
  };

  const runFinalActivation = async (overrideUser?: any) => {
    setIsSubmitting(true);
    setErrorMessage("");

    // Le moyen de paiement (numéro Mobile Money, carte) est saisi sur la page sécurisée Bictorys.
    try {
      // Processus express : aucun blocage sur les détails organisationnels.
      // Toutes les informations d'organisation (budget, invités, prestataires)
      // sont complétées directement depuis le dashboard débloqué.

      let user = overrideUser || currentUser;

      // Si une session locale existe, revérifier côté Supabase que le compte n'a pas été retiré
      if (user && !overrideUser) {
        const liveCheck = await verifyActiveSessionAccountAction(user.id);
        if (!liveCheck.active || !liveCheck.user) {
          await supabase.auth.signOut().catch(() => {});
          try {
            localStorage.removeItem("evenium_client_saved_info");
          } catch { }
          setCurrentUser(null);
          setEmail('');
          setPassword('');
          user = null;
          throw new Error("Votre compte n'est plus actif dans notre base. Veuillez renseigner votre nom, adresse email et mot de passe.");
        }
        user = {
          id: liveCheck.user.id,
          email: liveCheck.user.email,
          user_metadata: { full_name: liveCheck.user.fullName },
        };
      }

      // 1. Si pas connecté, créer le compte avec les éléments d'authentification ou connecter l'organisateur existant
      if (!user) {
        if (!email || !fullName) {
          throw new Error("Veuillez renseigner votre nom et une adresse email pour recevoir votre lien.");
        }

        if (!password || password.length < 6) {
          throw new Error("Veuillez renseigner un mot de passe d'au moins 6 caractères pour sécuriser l'accès à votre tableau de bord.");
        }

        // Vérification côté serveur de l'existence réelle du domaine email (DNS MX + anti-jetables + anti-fautes)
        const emailCheck = await validateEmailAction(email);
        if (!emailCheck.valid) {
          throw new Error(emailCheck.error || "Cette adresse e-mail n'existe pas. Veuillez utiliser votre vraie adresse e-mail.");
        }
        const cleanEmail = emailCheck.normalizedEmail;
        const generatedPassword = password;

        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: cleanEmail,
          password: generatedPassword,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
            data: {
              full_name: fullName.trim(),
              role: 'client'
            }
          }
        });

        if (authError) {
          const isExisting = authError.message.toLowerCase().includes('already') || authError.status === 400 || authError.status === 422;
          if (isExisting) {
            // Tenter la connexion sur le compte existant avec le mot de passe fourni
            const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
              email: cleanEmail,
              password: generatedPassword
            });
            if (!signInError && signInData?.user) {
              user = signInData.user;
            } else if (signInError?.message?.toLowerCase().includes('not confirmed')) {
              await supabase.auth.resend({
                type: 'signup',
                email: cleanEmail,
                options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard` },
              });
              setOtpModalEmail(cleanEmail);
              setIsSubmitting(false);
              return;
            } else {
              throw new Error("Cette adresse email est déjà enregistrée. Veuillez saisir le mot de passe associé à votre compte Evenium pour rattacher cet événement, ou vous connecter d'abord.");
            }
          } else {
            throw new Error(authError.message || "Erreur lors de la création de votre compte organisateur.");
          }
        } else if (authData?.user) {
          // Si Confirm email est activé dans Supabase, authData.session est null :
          // vérifier si la connexion directe passe ou s'il faut saisir le code OTP reçu par mail
          if (!authData.session) {
            const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
              email: cleanEmail,
              password: generatedPassword
            });
            if (!signInErr && signInData?.user) {
              user = signInData.user;
            } else {
              // Confirmation email obligatoire active -> ouvrir la modale de code à 6 chiffres
              setOtpModalEmail(cleanEmail);
              setIsSubmitting(false);
              return;
            }
          } else {
            user = authData.user;
          }
        }
      }

      if (!user?.id) {
        throw new Error("Impossible d'authentifier votre compte organisateur. Veuillez vérifier votre adresse email et votre mot de passe.");
      }

      const effectiveUserId = user.id;

      if (fullName?.trim()) {
        try {
          const { data: existingProfile } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .maybeSingle();

          const currentRole = existingProfile?.role === 'admin' || isSuperAdminEmail(user.email) ? 'admin' : 'client';

          await supabase
            .from('profiles')
            .upsert({
              id: user.id,
              full_name: fullName.trim(),
              email: email ? email.trim().toLowerCase() : user.email,
              role: currentRole
            }, { onConflict: 'id' });
        } catch { }
      }

      // 2. Insérer le nouvel événement dérivé des informations de l'invitation
      const finalEventName = customEventName?.trim() || eventMetadata.name || "Mon Événement";
      const eventPayload: any = {
        client_id: effectiveUserId,
        name: finalEventName,
        // Les 3 services clairement typés
        type: isMotDoux ? "Mots Doux" : isVoeu ? "Vœux" : isCouple ? "Couple" : (selectedEventCategory === "Tous" ? currentModel.category : selectedEventCategory),
        date: eventMetadata.date,
        time: eventMetadata.time,
        location: eventMetadata.location || "À définir",
        plan: isMotDoux ? "Mots Doux" : isVoeu ? "Vœux" : isCouple ? "Couple" : selectedPlan,
        format: isStaticCard ? 'Carte' : 'Animée',
        // Activé par le webhook Bictorys une fois le paiement confirmé
        status: 'pending_payment',
        invitation_model_id: selectedModelId,
        invitation_title: finalEventName,
        invitation_message: accompanimentMessage || eventMetadata.welcomeText,
        invitation_content: (() => {
          const c = eventMetadata.contentJson || {};
          const m = customOf(selectedModelId);
          let baseContent = m ? (isStaticCard ? withoutMusicValues(m.fields, c.values || m.content) : (c.values || m.content)) : forInvitationKind(c, isStaticCard);
          if (!baseContent || (typeof baseContent === "object" && Object.keys(baseContent).length === 0)) {
            baseContent = m?.content || {};
          }
          return {
            ...(typeof baseContent === "object" ? baseContent : { values: baseContent }),
            values: typeof baseContent === "object" ? baseContent : {},
            accompanimentMessage: accompanimentMessage,
          };
        })(),
        ...(!isMicroService && requiresEventDetails(selectedPlan) ? eventDetailsToRow(detailsWithInvitation) : {})
      };

      // Réutiliser l'événement déjà créé si le client relance le paiement après une erreur (évite les doublons)
      let newEvent: { id: string } | null = null;
      let eventError: any = null;

      if (pendingEventIdRef.current) {
        const upd = await supabase
          .from('events')
          .update(eventPayload)
          .eq('id', pendingEventIdRef.current)
          .eq('status', 'pending_payment')
          .select('id')
          .maybeSingle();
        if (!upd.error && upd.data) {
          newEvent = upd.data;
        }
      }

      if (!newEvent) {
        const ins = await supabase
          .from('events')
          .insert([eventPayload])
          .select('id')
          .single();
        newEvent = ins.data;
        eventError = ins.error;

        // Colonne event_details absente tant que le script SQL n'a pas été exécuté
        if (eventError && eventPayload.event_details && eventError.message?.includes('event_details')) {
          delete eventPayload.event_details;
          const retry = await supabase.from('events').insert([eventPayload]).select('id').single();
          newEvent = retry.data;
          eventError = retry.error;
        }
      }

      if (eventError || !newEvent) {
        console.warn("Création de l'événement impossible :", eventError);
        throw new Error("Votre invitation n'a pas pu être enregistrée. Vérifiez votre connexion puis réessayez.");
      }
      pendingEventIdRef.current = newEvent.id;

      // 3. Paiement : montant fixé côté serveur (Paiement direct Wave / Orange Money ou partenaire en ligne)
      const checkout = await startCheckoutAction({
        purpose: "invitation",
        targetId: newEvent.id,
        mode: paymentMethod === 'card' ? 'card' : 'mobile_money',
        channel: paymentMethod === 'om' ? 'orange_money' : 'wave',
        customerName: fullName?.trim() || user.user_metadata?.full_name || undefined,
        customerEmail: email ? email.trim().toLowerCase() : user.email || undefined,
        customerPhone: phoneNumber.trim() || undefined,
      });
      if (!checkout.ok) throw new Error(checkout.error);

      // 4. Mémoriser les coordonnées non sensibles puis partir vers la page de paiement
      try {
        localStorage.setItem('evenium_client_saved_info', JSON.stringify({
          fullName: fullName?.trim() || user.user_metadata?.full_name || '',
          email: email ? email.trim().toLowerCase() : user.email || '',
          phoneNumber: phoneNumber.trim(),
          cardHolder: cardData.cardHolder.trim()
        }));
        localStorage.removeItem('evenium_last_generated_access');
      } catch { }

      broadcastChange("events");
      broadcastChange("profiles");
      // Invitation enregistrée : le prochain passage dans le studio repart du modèle d'origine
      if (isNativeStudio && selectedSlug) {
        try { localStorage.removeItem(nativeStudioDraftKey(selectedSlug)); } catch { }
      }
      // L'activation (dashboard, partage) se fait au retour, quand Bictorys a confirmé le paiement
      window.location.href = checkout.checkoutUrl;

    } catch (err: any) {
      setIsSubmitting(false);
      setErrorMessage(err.message || "Une erreur est survenue lors de l'activation.");
    }
  };

  const currentModelContent = useMemo(() => {
    if (selectedModelId === VELOURS_MODEL_ID) return veloursContent;
    if (selectedModelId === SCEAU_MODEL_ID) return sceauContent;
    if (selectedModelId === IVOIRE_MODEL_ID) return ivoireContent;
    if (selectedModelId === ROSE_OR_MODEL_ID) return roseOrContent;
    if (selectedModelId === ANNIVERSAIRE_MODEL_ID) return anniversaireContent;
    const m = customOf(selectedModelId);
    if (m) return customContentOf(m);
    return {};
  }, [selectedModelId, veloursContent, sceauContent, ivoireContent, roseOrContent, anniversaireContent, customContents]);

  const handleUpdateModelContent = (updated: Record<string, any>) => {
    if (!updated) return;
    if (selectedModelId === VELOURS_MODEL_ID) setVeloursContent((prev: any) => ({ ...prev, ...updated }));
    else if (selectedModelId === SCEAU_MODEL_ID) setSceauContent((prev: any) => ({ ...prev, ...updated }));
    else if (selectedModelId === IVOIRE_MODEL_ID) setIvoireContent((prev: any) => ({ ...prev, ...updated }));
    else if (selectedModelId === ROSE_OR_MODEL_ID) setRoseOrContent((prev: any) => ({ ...prev, ...updated }));
    else if (selectedModelId === ANNIVERSAIRE_MODEL_ID) setAnniversaireContent((prev: any) => ({ ...prev, ...updated }));
    else {
      const m = customOf(selectedModelId);
      if (m) setCustomContents((all) => ({ ...all, [customModelId(m.slug)]: updated }));
    }
  };

  return (
    <div className="w-full relative min-h-screen overflow-x-clip">

      {!hasChosenModel ? (
        /* ─────────────── 1. GALERIE DES MODÈLES (POUR CEUX QUI CRÉENT SANS MODÈLE D'ABORD) ─────────────── */
        <div className="w-full min-w-0 flex flex-col">
          {/* En-tête minimal de la galerie (mode public) */}
          {mode === 'public' && (
            <header
              className="sticky top-0 z-40 w-full bg-[#faf3e8]/95 backdrop-blur-md border-b border-[#e4d8c4] transition-all"
              style={{
                paddingTop: "env(safe-area-inset-top, 0px)",
                paddingLeft: "env(safe-area-inset-left, 0px)",
                paddingRight: "env(safe-area-inset-right, 0px)",
              }}
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2">
                <a href={inDashboard ? "/dashboard" : "/"} className="flex items-center group shrink-0">
                  <Image
                    src="/logo-horizontal-dark.png"
                    alt="Evenium Logo"
                    width={110}
                    height={28}
                    className="object-contain w-[90px] sm:w-[110px] h-auto transition-transform group-hover:scale-105"
                    priority
                  />
                </a>
                <a
                  href={inDashboard ? "/dashboard" : "/"}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-gray-600 hover:text-black hover:bg-black/5 transition-all border border-gray-200/80 cursor-pointer shrink-0"
                >
                  <span>{inDashboard ? "Tableau de bord" : "Accueil"}</span>
                  <X size={13} />
                </a>
              </div>
            </header>
          )}

          <div className="w-full min-w-0 max-w-[1680px] mx-auto px-3 sm:px-4 lg:px-6 pt-4 pb-12 space-y-4 sm:space-y-6 animate-in fade-in duration-300">
            {/* En-tête minimaliste et parfaitement centré */}
            <div className="w-full min-w-0 max-w-xl mx-auto text-center space-y-3 pt-2">
              <h1 className="text-3xl sm:text-5xl font-serif text-neutral-900 font-bold tracking-tight leading-tight">
                Choisissez votre modèle
              </h1>

              {/* Barre de recherche compacte */}
              <div className="w-full max-w-md mx-auto pt-1">
                <div className="relative w-full">
                  <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher : mariage musulman, église, baptême, carte…"
                    className="w-full pl-11 pr-10 py-3 rounded-full bg-white border border-[#d9c9ad] focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 text-base text-neutral-900 placeholder-neutral-500 outline-none transition-all shadow-2xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 p-0.5 cursor-pointer"
                      aria-label="Effacer la recherche"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Filtres organisés : Ligne 1 Format & Service (Animées, Cartes statiques, Vœux, Mots doux, Couple) · Ligne 2 Événement */}
            <div className="w-full min-w-0 max-w-5xl mx-auto space-y-2.5">
              {/* Ligne 1 : Formats & services avec tarifs clairs */}
              <div
                role="tablist"
                aria-label="Formats et services"
                className="w-full flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto no-scrollbar py-1"
              >
                {serviceTabs.map((tab) => {
                  const isSelected = selectedServiceFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => {
                        setSelectedServiceFilter(tab.id);
                        setSelectedEventCategory("Tous");
                        try {
                          if (tab.id === "tous") sessionStorage.removeItem('evenium:last_category');
                          else sessionStorage.setItem('evenium:last_category', tab.id);
                        } catch { }
                      }}
                      className={`px-4 py-2.5 rounded-full text-sm font-semibold transition-all shrink-0 flex items-center gap-2 cursor-pointer ${
                        isSelected
                          ? "bg-[#1d120a] text-[#f5dfaa] shadow-sm border border-[#1d120a]"
                          : "bg-white text-neutral-900 hover:bg-[#faf4ea] border border-[#d9c9ad]"
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.price && (
                        <span className={`text-xs font-medium ${isSelected ? "text-[#f5dfaa]/85" : "text-[#8f6f33]"}`}>
                          · {tab.price}
                        </span>
                      )}
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
                          isSelected
                            ? "bg-white/15 text-white"
                            : "bg-[#f3eadb] text-[#6b5434]"
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Ligne 2 : Filtres par événement (Mariage, Baptême, Anniversaire…) */}
              {eventCategories.length > 1 && (
                <div className="w-full flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  <button
                    type="button"
                    onClick={() => setSelectedEventCategory("Tous")}
                    className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                      selectedEventCategory === "Tous"
                        ? "bg-[#8f6f33] text-white shadow-2xs"
                        : "bg-white/90 text-neutral-700 hover:bg-neutral-100 border border-[#e4d8c4]"
                    }`}
                  >
                    Tous les événements
                  </button>
                  {eventCategories.map((cat) => {
                    const isSelected = selectedEventCategory.toLowerCase() === cat.id.toLowerCase();
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedEventCategory(isSelected ? "Tous" : cat.id)}
                        className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? "bg-[#8f6f33] text-white font-semibold shadow-2xs"
                            : "bg-white/90 text-neutral-800 hover:bg-neutral-100 border border-[#e4d8c4]"
                        }`}
                      >
                        <span>{cat.label}</span>
                        <span
                          className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold ${
                            isSelected ? "bg-white/20 text-white" : "bg-[#f3eadb] text-[#6b5434]"
                          }`}
                        >
                          {cat.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Puce d'information si un filtre ou une recherche est actif */}
              {(selectedServiceFilter !== "tous" || selectedEventCategory !== "Tous" || searchQuery) && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1 animate-in fade-in duration-200">
                  <span className="text-sm text-[#8f6f33]">
                    Filtre actif :{" "}
                    <strong className="text-neutral-900">
                      {[
                        selectedServiceFilter !== "tous" ? serviceTabs.find((t) => t.id === selectedServiceFilter)?.label : "",
                        selectedEventCategory !== "Tous" ? selectedEventCategory : "",
                        searchQuery ? `« ${searchQuery} »` : "",
                      ].filter(Boolean).join(" · ")}
                    </strong>{" "}
                    · {filteredModels.length} modèle{filteredModels.length > 1 ? "s" : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedServiceFilter("tous");
                      setSelectedEventCategory("Tous");
                      setSearchQuery("");
                    }}
                    className="text-[11px] font-bold text-[#8f6f33] hover:text-neutral-900 underline cursor-pointer flex items-center gap-1 ml-1"
                  >
                    <RotateCcw size={11} /> Réinitialiser
                  </button>
                </div>
              )}
            </div>

            {filteredModels.length === 0 && (
              <div className="bg-white rounded-3xl border border-neutral-200 p-8 sm:p-12 text-center w-full max-w-lg mx-auto shadow-sm">
                <p className="text-3xl mb-3">✨</p>
                <h3 className="font-serif text-xl font-bold text-neutral-900">Aucun modèle trouvé</h3>
                <p className="text-xs text-neutral-500 mt-2">
                  {globalSearchCount > 0
                    ? `${globalSearchCount} modèle${globalSearchCount > 1 ? "s correspondent" : " correspond"} à « ${searchQuery} » dans les autres formats.`
                    : searchQuery
                      ? `Aucun modèle ne correspond à « ${searchQuery} ».`
                      : `Aucun modèle disponible dans cette sélection pour le moment.`}
                </p>
                {globalSearchCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedServiceFilter("tous");
                      setSelectedEventCategory("Tous");
                    }}
                    className="mt-5 px-5 py-2.5 rounded-full bg-neutral-900 text-white text-xs font-semibold flex items-center gap-2 mx-auto cursor-pointer hover:bg-black transition-colors"
                  >
                    <Search size={13} className="text-[#f5dfaa]" />
                    <span>Voir les {globalSearchCount} résultats dans toute la collection</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedServiceFilter("tous");
                      setSelectedEventCategory("Tous");
                      setSearchQuery("");
                    }}
                    className="mt-5 px-5 py-2.5 rounded-full bg-neutral-900 text-white text-xs font-semibold flex items-center gap-2 mx-auto cursor-pointer hover:bg-black transition-colors"
                  >
                    <RotateCcw size={13} className="text-[#f5dfaa]" />
                    <span>Réinitialiser les filtres ({siteModels.length} modèles)</span>
                  </button>
                )}
              </div>
            )}

            {/* Grille des modèles disponibles grand format */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 max-w-6xl mx-auto w-full pt-2">
              {filteredModels.map((model) => (
                <ModelCard
                  key={model.id}
                  name={model.name}
                  image={model.image}
                  kind={model.kind}
                  priceFcfa={model.priceFcfa}
                  badge={model.badge}
                  eyebrow={model.category}
                  description={model.subtitle}
                  onPreview={() => setDemoModelId(model.id)}
                  sizes="(min-width: 1280px) 18vw, (min-width: 1024px) 22vw, (min-width: 640px) 30vw, 46vw"
                    actions={
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDemoModelId(model.id)}
                          className="py-2 px-1 rounded-full bg-white border border-[#d9c9ad] hover:border-neutral-900 text-neutral-900 text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <Eye size={13} className="text-[#8f6f33] shrink-0" />
                          <span>Aperçu</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChooseModel(model.id)}
                          className="py-2 px-1 rounded-full bg-neutral-900 hover:bg-black text-[#f5dfaa] text-xs font-semibold flex items-center justify-center gap-1 shadow-2xs transition-all active:scale-98 cursor-pointer"
                        >
                          <span>Choisir</span>
                          <ArrowRight size={13} className="text-[#f5dfaa] shrink-0" />
                        </button>
                      </div>
                    }
                  />
                ))}
              </div>

              {/* Rassurance discrète */}
              <div className="max-w-xl mx-auto w-full pt-4 pb-8 flex items-center justify-center gap-4 sm:gap-6 flex-wrap text-xs text-neutral-400">
                <span className="flex items-center gap-1.5">
                  <Sparkles size={12} className="text-[#b8924a]" /> Test en direct
                </span>
                <span className="flex items-center gap-1.5">
                  <Lock size={12} className="text-[#b8924a]" /> Sans engagement avant achat
                </span>
                <span className="flex items-center gap-1.5">
                  <Smartphone size={12} className="text-[#b8924a]" /> Prêt pour WhatsApp
                </span>
              </div>
          </div>
        </div>
      ) : (
        /* ─────────────── 2. MODÈLE SÉLECTIONNÉ (PRÊT POUR L'INTÉGRATION EDIT CLAUDE) ─────────────── */
        <div
          data-claude-edit-slot="true"
          className="fixed inset-0 z-50 bg-[#0e0a08] flex flex-col overflow-hidden font-sans select-none"
        >
          {/* Barre supérieure sobre : retour galerie / nom du modèle / validation */}
          <header
            className="w-full bg-[#13090C] border-b border-black/50 px-2.5 sm:px-6 flex items-center justify-between shrink-0 z-30 select-none shadow-md gap-2"
            style={{
              paddingTop: "max(env(safe-area-inset-top, 0px), 12px)",
              paddingBottom: "10px",
              minHeight: "calc(3.5rem + env(safe-area-inset-top, 0px))",
            }}
          >
            {/* Retour vers le choix des modèles */}
            <button
              type="button"
              onClick={handleReturnToGallery}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-semibold border border-white/20 transition-all cursor-pointer shrink-0"
              title="Changer de modèle (Raccourci : Échap)"
            >
              <ArrowLeft size={14} className="text-[#f0d999] shrink-0" />
              <span className="hidden sm:inline">Changer de modèle</span>
              <span className={`sm:hidden text-xs font-bold ${isNativeStudio ? "hidden" : ""}`}>Modèles</span>
            </button>

            {isNativeStudio ? (
              <>
                {/* Une seule commande d'affichage : modifier en ligne ou voir l'aperçu invité */}
                <div className="flex-1 min-w-0 flex justify-center">
                  <div
                    role="tablist"
                    aria-label="Mode du studio"
                    className="inline-flex items-center p-1 rounded-full bg-white/10 border border-white/15"
                  >
                    {([
                      { id: 'edit', label: 'Modifier en ligne', short: 'Modifier', Icon: Layers },
                      { id: 'preview', label: 'Aperçu', short: 'Aperçu', Icon: Eye },
                    ] as const).map(({ id, label, short, Icon }) => {
                      const active = studioTab === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          disabled={!studioReady}
                          onClick={() => switchStudioTab(id)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-wait ${active
                            ? "bg-white text-[#13090C] shadow"
                            : "text-white/80 hover:text-white"
                            }`}
                        >
                          <Icon size={14} className="shrink-0" />
                          <span className="hidden sm:inline">{label}</span>
                          <span className="sm:hidden">{short}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sauvegarder = enregistrer les modifications puis valider (paiement) */}
                <button
                  type="button"
                  onClick={handleStudioSave}
                  disabled={studioBusy > 0}
                  title={`Enregistrer et valider (${currentActualPrice.toLocaleString('fr-FR')} FCFA)`}
                  className="inline-flex items-center gap-1.5 px-3 sm:px-6 py-1.5 sm:py-2 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F3E5AB] to-[#D4AF37] text-black text-xs sm:text-sm font-extrabold shadow-lg shadow-[#D4AF37]/25 hover:brightness-105 active:scale-95 transition-all border border-[#D4AF37]/60 cursor-pointer shrink-0 disabled:opacity-60 disabled:cursor-wait"
                >
                  <Save size={14} className="text-black shrink-0" />
                  <span>{studioBusy > 0 ? "Envoi…" : "Sauvegarder"}</span>
                </button>
              </>
            ) : (
            <>
            {/* Nom exact du modèle sélectionné */}
            <div className="flex-1 min-w-0 px-2 text-center">
              <h1 className="font-serif text-xs sm:text-base font-bold text-white tracking-wide truncate">
                {currentModel?.name || modelNameOf(publishedModels[selectedModelId], "Modèle d'invitation")}
              </h1>
            </div>

            {/* Validation & accès au lien */}
            <button
              type="button"
              onClick={handleFinalizeFromEditor}
              className="inline-flex items-center gap-1 sm:gap-1.5 px-3 sm:px-6 py-1.5 sm:py-2 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F3E5AB] to-[#D4AF37] text-black text-xs sm:text-sm font-extrabold shadow-lg shadow-[#D4AF37]/25 hover:brightness-105 active:scale-95 transition-all border border-[#D4AF37]/60 cursor-pointer shrink-0"
            >
              <Lock size={13} className="text-black shrink-0" />
              <span className="hidden md:inline">Valider &amp; Obtenir mon lien ({currentActualPrice.toLocaleString('fr-FR')} FCFA)</span>
              <span className="md:hidden text-[11px] font-black">Valider ({currentActualPrice.toLocaleString('fr-FR')} F)</span>
            </button>
            </>
            )}
          </header>

          {/* Zone modèle sélectionné (aperçu propre, prêt pour l'éditeur Claude) */}
          <main className="flex-1 w-full h-full bg-[#0e0a08] relative flex items-center justify-center overflow-hidden p-0">
            <div className="w-full h-full bg-black overflow-hidden flex flex-col relative">
              <iframe
                ref={iframeRef}
                src={previewIframeSrc}
                title={currentModel?.name || "Modèle Evenium"}
                className="w-full h-full border-0 bg-black block"
                allow="autoplay; fullscreen"
              />
            </div>
          </main>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* MODALE D'APERÇU PLEIN ÉCRAN DU RÉSULTAT AVEC MODIFICATIONS       */}
      {/* (Protégé : sans téléchargement avant paiement)                     */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {isPreviewFullScreenOpen && (
        <InvitationCtaContext.Provider value={{ force: inDashboard }}>
          <div
            className="fixed inset-0 z-[100] h-dvh bg-black overflow-y-auto overscroll-contain select-none flex flex-col"
            onContextMenu={(e) => e.preventDefault()}
          >
            {/* En-tête sur une ligne format très simple au clic avec safe-area */}
            <header
              className="fixed top-0 left-0 right-0 z-[120] bg-[#0e0a08]/94 backdrop-blur-md border-b border-[#D4AF37]/35 flex items-center justify-between gap-2 px-2.5 sm:px-6 shadow-lg select-none"
              style={{
                paddingTop: "max(env(safe-area-inset-top, 0px), 14px)",
                paddingBottom: "10px",
                minHeight: "calc(3.75rem + env(safe-area-inset-top, 0px))",
              }}
            >
              <button
                type="button"
                onClick={() => setIsPreviewFullScreenOpen(false)}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 hover:border-[#D4AF37]/50 transition-all active:scale-95 whitespace-nowrap cursor-pointer shrink-0"
              >
                <ArrowLeft size={14} className="shrink-0" />
                <span className="hidden sm:inline">Revenir à la création</span>
                <span className="sm:hidden text-[11px]">Modifier</span>
              </button>

              <div className="text-center min-w-0 max-w-md hidden sm:block">
                <span className="text-[10px] uppercase tracking-[0.2em] text-[#D4AF37] font-extrabold block">Aperçu de votre invitation</span>
                <p className="font-serif text-sm text-white/90 truncate font-medium">Votre création Evenium</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsPreviewFullScreenOpen(false);
                  setIsCheckoutModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F3E5AB] to-[#D4AF37] text-black font-extrabold text-xs shadow-md shadow-[#D4AF37]/25 hover:brightness-105 active:scale-95 transition-all border border-[#D4AF37]/60 whitespace-nowrap cursor-pointer shrink-0"
              >
                <Sparkles size={13} className="text-black shrink-0" />
                <span>Valider l&apos;achat</span>
              </button>
            </header>

            {/* Corps de l'invitation en plein écran avec modifications */}
            <div
              className="w-full relative min-h-dvh"
              style={{
                paddingTop: "calc(3.5rem + env(safe-area-inset-top, 0px))",
              }}
            >
              {selectedModelId === VELOURS_MODEL_ID && (
                <VeloursInvitation
                  content={forInvitationKind(veloursContent, isStaticCard)}
                  preview={true}
                  hideCta={true}
                  onBackToEdit={() => setIsPreviewFullScreenOpen(false)}
                  onFinalize={() => {
                    setIsPreviewFullScreenOpen(false);
                    setIsCheckoutModalOpen(true);
                  }}
                />
              )}
              {selectedModelId === SCEAU_MODEL_ID && (
                <SceauInvitation
                  content={forInvitationKind(sceauContent, isStaticCard)}
                  preview={true}
                  hideCta={true}
                  onBackToEdit={() => setIsPreviewFullScreenOpen(false)}
                  onFinalize={() => {
                    setIsPreviewFullScreenOpen(false);
                    setIsCheckoutModalOpen(true);
                  }}
                />
              )}
              {selectedModelId === IVOIRE_MODEL_ID && (
                <IvoireInvitation
                  content={forInvitationKind(ivoireContent, isStaticCard)}
                  preview={true}
                  hideCta={true}
                  onBackToEdit={() => setIsPreviewFullScreenOpen(false)}
                  onFinalize={() => {
                    setIsPreviewFullScreenOpen(false);
                    setIsCheckoutModalOpen(true);
                  }}
                />
              )}
              {selectedModelId === ROSE_OR_MODEL_ID && (
                <RoseOrInvitation
                  content={forInvitationKind(roseOrContent, isStaticCard)}
                  hideCta={true}
                  onBackToEdit={() => setIsPreviewFullScreenOpen(false)}
                  onFinalize={() => {
                    setIsPreviewFullScreenOpen(false);
                    setIsCheckoutModalOpen(true);
                  }}
                />
              )}
              {(() => {
                const m = customOf(selectedModelId);
                if (!m) return null;
                const values = customContentOf(m);
                return (
                  <div className="w-full h-dvh">
                    <CustomInvitationFrame
                      model={m}
                      values={isStaticCard ? withoutMusicValues(m.fields, values) : values}
                      hideCta={true}
                      className="w-full h-dvh border-0 block bg-white"
                      onBackToEdit={() => setIsPreviewFullScreenOpen(false)}
                      onFinalize={() => {
                        setIsPreviewFullScreenOpen(false);
                        setIsCheckoutModalOpen(true);
                      }}
                    />
                  </div>
                );
              })()}
              {isCardStudioModel && (
                <div className="min-h-screen bg-[#0d0603] text-[#fbf7ee] flex items-center justify-center p-4">
                  <div className="w-full max-w-xl mx-auto space-y-4 my-auto">
                    <div className={`p-8 sm:p-12 rounded-3xl ${cartesContent.paperTheme === "rose"
                      ? "bg-[#fff5f6] text-[#2d1217]"
                      : cartesContent.paperTheme === "parchment"
                        ? "bg-[#f8f0de] text-[#28180c]"
                        : cartesContent.paperTheme === "dark_velvet"
                          ? "bg-[#160f0c] text-[#fbf7ee]"
                          : "bg-[#fcf9f2] text-[#24170e]"
                      } border border-[#d9c08c] shadow-2xl text-center space-y-4 relative`}>
                      <div className="absolute inset-2 border border-[#d4af37]/30 rounded-2xl pointer-events-none" />
                      <span className="text-[10px] uppercase font-bold tracking-widest text-[#8f6f33]">
                        {cartesContent.kicker || "Attention Particulière"}
                      </span>
                      <h3 className="font-serif text-2xl sm:text-3xl font-bold">{cartesContent.title}</h3>
                      <p className="font-serif text-base sm:text-lg italic leading-relaxed whitespace-pre-line">
                        "{cartesContent.message}"
                      </p>
                      {selectedModelId === INVI_COUPLE_MODEL_ID && (cartesContent.rendezVousDate || cartesContent.rendezVousPlace) && (
                        <div className="p-4 bg-black/5 rounded-2xl border border-[#b8924a]/30 text-xs text-left space-y-1.5">
                          <p className="font-bold text-[#8f6f33]">🕯️ Rendez-vous en Amoureux</p>
                          {cartesContent.rendezVousDate && <p><strong>Date :</strong> {cartesContent.rendezVousDate} {cartesContent.rendezVousTime && `à ${cartesContent.rendezVousTime}`}</p>}
                          {cartesContent.rendezVousPlace && <p><strong>Lieu :</strong> {cartesContent.rendezVousPlace}</p>}
                          {cartesContent.dressCode && <p><strong>Dress Code :</strong> {cartesContent.dressCode}</p>}
                          <p className="pt-2 text-center text-[#d62828] font-bold">Bouton invité : « J'accepte avec amour ❤️ »</p>
                        </div>
                      )}
                      <div className="pt-4 border-t border-black/10 text-right text-xs font-serif italic">
                        Avec toute mon affection, <br />
                        <strong className="not-italic font-bold">{cartesContent.sender || "L'Expéditeur"}</strong>
                      </div>
                    </div>
                    <div className="flex items-center justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsPreviewFullScreenOpen(false)}
                        className="px-6 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
                      >
                        Revenir à l'édition
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPreviewFullScreenOpen(false);
                          setIsCartesModalOpen(true);
                        }}
                        className="btn-lux px-6 py-2.5 text-xs font-bold cursor-pointer"
                      >
                        Valider &amp; Finaliser ({currentActualPrice.toLocaleString('fr-FR')} FCFA)
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {selectedModelId === ANNIVERSAIRE_MODEL_ID && (
                <AnniversaireInvitation
                  content={forInvitationKind(anniversaireContent, isStaticCard)}
                  preview
                  hideCta
                  onBackToEdit={() => setIsPreviewFullScreenOpen(false)}
                  onFinalize={() => {
                    setIsPreviewFullScreenOpen(false);
                    setIsCheckoutModalOpen(true);
                  }}
                />
              )}
            </div>
          </div>
        </InvitationCtaContext.Provider>
      )}

      {/* Aperçu d'un modèle de la galerie : immersion avec navigation claire (Choisir / Revenir) */}
      {demoModelId && (
        <InvitationCtaContext.Provider value={{ force: true, variant: 'choose' }}>
          <div
            className="fixed inset-0 z-[100] w-full h-dvh bg-[#0c0a09] flex flex-col overflow-hidden select-none"
            onContextMenu={(e) => e.preventDefault()}
          >
            {/* Barre de navigation supérieure claire & ergonomique avec safe-area */}
            <header
              className="w-full bg-[#13090C]/95 backdrop-blur-md border-b border-[#D4AF37]/30 px-2.5 sm:px-6 flex items-center justify-between shrink-0 z-50 select-none shadow-md gap-2"
              style={{
                paddingTop: "max(env(safe-area-inset-top, 0px), 12px)",
                paddingBottom: "10px",
                minHeight: "calc(3.5rem + env(safe-area-inset-top, 0px))",
              }}
            >
              {/* Bouton retour vers la galerie des modèles */}
              <button
                type="button"
                onClick={() => setDemoModelId(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-semibold border border-white/20 hover:border-[#D4AF37]/50 transition-all cursor-pointer shadow-sm shrink-0"
              >
                <ArrowLeft size={14} className="text-[#f0d999] shrink-0" />
                <span className="hidden sm:inline">Retourner aux modèles</span>
                <span className="sm:hidden text-xs font-bold">Modèles</span>
              </button>

              {/* Titre du modèle */}
              <div className="flex-1 min-w-0 px-2 text-center">
                <span className="font-serif text-xs sm:text-base font-bold text-white tracking-wide truncate block">
                  {modelNameOf(publishedModels[demoModelId], "Aperçu du modèle")}
                </span>
              </div>

              {/* Bouton Doré : Choisir ce modèle ✨ */}
              <button
                type="button"
                onClick={() => {
                  handleChooseModel(demoModelId);
                  setDemoModelId(null);
                  window.scrollTo({ top: 0 });
                }}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-3 sm:px-6 py-1.5 sm:py-2 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F3E5AB] to-[#D4AF37] text-black text-xs sm:text-sm font-extrabold shadow-lg shadow-[#D4AF37]/25 hover:brightness-105 active:scale-95 transition-all border border-[#D4AF37]/60 cursor-pointer shrink-0"
              >
                <Sparkles size={13} className="text-black shrink-0" />
                <span className="hidden sm:inline">Choisir ce modèle</span>
                <span className="sm:hidden text-[11px] font-black">Choisir</span>
              </button>
            </header>

            {/* Corps de l'aperçu : centré dans un châssis smartphone sur grand écran, pleine page sur mobile */}
            <div className="flex-1 min-h-0 w-full flex items-center justify-center p-0 sm:p-4 md:p-6 overflow-hidden relative">
              <div aria-hidden className="hidden sm:block absolute -top-40 left-1/4 w-[600px] h-[600px] rounded-full bg-[#b8924a]/10 blur-[140px] pointer-events-none" />
              <div aria-hidden className="hidden sm:block absolute -bottom-40 right-1/4 w-[500px] h-[500px] rounded-full bg-[#6b1428]/20 blur-[140px] pointer-events-none" />

              <div className="relative w-full h-full sm:w-[430px] sm:h-[min(90vh,880px)] sm:max-h-[880px] bg-white sm:rounded-[38px] sm:shadow-[0_25px_90px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.1),0_0_0_6px_#1c1714] overflow-hidden flex flex-col">
                <div className="w-full h-full overflow-y-auto overscroll-contain">
                  {(() => {
                    const back = () => setDemoModelId(null);
                    const choose = () => {
                      handleChooseModel(demoModelId);
                      setDemoModelId(null);
                      window.scrollTo({ top: 0 });
                    };
                    if (demoModelId === VELOURS_MODEL_ID) return <VeloursInvitation content={forInvitationKind(veloursDefaults(publishedContent(VELOURS_MODEL_ID) ?? DEFAULT_VELOURS), classifiedModels.find((m) => m.id === VELOURS_MODEL_ID)?.kind === 'carte')} preview hideCta={true} onBackToEdit={back} onFinalize={choose} />;
                    if (demoModelId === SCEAU_MODEL_ID) return <SceauInvitation content={forInvitationKind(sceauDefaults(publishedContent(SCEAU_MODEL_ID) ?? DEFAULT_SCEAU), classifiedModels.find((m) => m.id === SCEAU_MODEL_ID)?.kind === 'carte')} preview hideCta={true} onBackToEdit={back} onFinalize={choose} />;
                    if (demoModelId === IVOIRE_MODEL_ID) return <IvoireInvitation content={forInvitationKind(ivoireDefaults(publishedContent(IVOIRE_MODEL_ID) ?? DEFAULT_IVOIRE), classifiedModels.find((m) => m.id === IVOIRE_MODEL_ID)?.kind === 'carte')} preview hideCta={true} onBackToEdit={back} onFinalize={choose} />;
                    if (demoModelId === ROSE_OR_MODEL_ID) return <RoseOrInvitation content={forInvitationKind(roseOrDefaults(publishedContent(ROSE_OR_MODEL_ID) ?? DEFAULT_ROSE_OR), classifiedModels.find((m) => m.id === ROSE_OR_MODEL_ID)?.kind === 'carte')} hideCta={true} onBackToEdit={back} onFinalize={choose} />;
                    const custom = customOf(demoModelId);
                    if (custom) {
                      const values = customValues(custom.fields, custom.content);
                      return (
                        <div className="w-full h-full">
                          <CustomInvitationFrame
                            model={custom}
                            values={custom.invitation_type === 'carte' ? withoutMusicValues(custom.fields, values) : values}
                            hideCta={true}
                            canEdit={false}
                            hideEdit={true}
                            className="w-full h-full border-0 block bg-white"
                            onBackToEdit={back}
                            onFinalize={choose}
                          />
                        </div>
                      );
                    }
                    if (demoModelId === ANNIVERSAIRE_MODEL_ID) return <AnniversaireInvitation content={forInvitationKind(anniversaireDefaults(publishedContent(ANNIVERSAIRE_MODEL_ID) ?? DEFAULT_ANNIVERSAIRE), classifiedModels.find((m) => m.id === ANNIVERSAIRE_MODEL_ID)?.kind === 'carte')} preview hideCta={true} onBackToEdit={back} onFinalize={choose} />;
                    if (demoModelId === VOEU_EXCEPTION_MODEL_ID) return <CartesInvitationPreview content={{ ...DEFAULT_VOEU_CONTENT, ...(publishedContent(VOEU_EXCEPTION_MODEL_ID) as any) }} onBackToEdit={back} onFinalize={choose} />;
                    if (demoModelId === MOT_DOUX_MODEL_ID) return <CartesInvitationPreview content={{ ...DEFAULT_MOT_DOUX_CONTENT, ...(publishedContent(MOT_DOUX_MODEL_ID) as any) }} onBackToEdit={back} onFinalize={choose} />;
                    if (demoModelId === INVI_COUPLE_MODEL_ID) return <CartesInvitationPreview content={{ ...DEFAULT_COUPLE_CONTENT, ...(publishedContent(INVI_COUPLE_MODEL_ID) as any) }} onBackToEdit={back} onFinalize={choose} />;
                    return null;
                  })()}
                </div>
              </div>
            </div>
          </div>
        </InvitationCtaContext.Provider>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* MODALE DE FINALISATION, FORMULE & ACTIVATION DU COMPTE             */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* Modale d'achat direct pour Vœux, Mots Doux & Invitations Couple */}
      {isCartesModalOpen && (
        <CardStudioModal
          isOpen={isCartesModalOpen}
          onClose={() => setIsCartesModalOpen(false)}
          cardConfig={{
            type: selectedModelId === VOEU_EXCEPTION_MODEL_ID
              ? "voeu"
              : selectedModelId === MOT_DOUX_MODEL_ID
                ? "mot_doux"
                : "invitation_couple",
            templateId: selectedModelId,
            occasionId: selectedModelId === VOEU_EXCEPTION_MODEL_ID ? "anniversaire" : "diner_secret",
            occasionName: currentModel.name,
            templateTitle: currentModel.name,
            theme: cartesContent.paperTheme,
            waxSealColor: cartesContent.sealColor,
            defaultSender: cartesContent.sender,
            defaultRecipient: cartesContent.recipient,
            defaultKicker: cartesContent.kicker,
            defaultTitle: cartesContent.title,
            defaultMessage: cartesContent.message,
            suggestedMusic: cartesContent.music,
            defaultDate: cartesContent.rendezVousDate,
            defaultTime: cartesContent.rendezVousTime,
            defaultPlace: cartesContent.rendezVousPlace,
            defaultDressCode: cartesContent.dressCode,
            priceFcfa: selectedModelId === INVI_COUPLE_MODEL_ID ? COUPLE_PRICE_FCFA : VOEU_PRICE_FCFA,
            priceEur: selectedModelId === INVI_COUPLE_MODEL_ID ? "7,60 €" : "2,30 €",
          }}
        />
      )}

      {isCheckoutModalOpen && (
        <div
          className="fixed inset-0 z-[150] flex items-start sm:items-center justify-center p-3 sm:p-6 pt-[max(env(safe-area-inset-top,0px),40px)] pb-8 bg-black/80 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget && !standardSuccessEvent) setIsCheckoutModalOpen(false);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden my-auto animate-in zoom-in-95 duration-200">
            {standardSuccessEvent ? (
              /* Paiement validé : un seul chemin, le dashboard */
              <div className="px-6 py-10 sm:px-8 sm:py-12 text-center">
                <div className="w-16 h-16 rounded-full bg-[#fbf7f0] border border-[#b8924a]/40 mx-auto flex items-center justify-center">
                  <CheckCircle2 size={34} className="text-[#b8924a]" />
                </div>
                <h3 className="font-serif text-2xl sm:text-3xl text-gray-900 mt-5">Paiement validé</h3>
                <p className="text-sm text-gray-500 mt-1.5 truncate">{standardSuccessEvent.name || eventMetadata.name}</p>
                <button
                  type="button"
                  onClick={() => {
                    const targetId = standardSuccessEvent.id;
                    window.location.href = isMicroService || String(targetId).startsWith("evt-") ? "/dashboard" : `/dashboard/events/${targetId}`;
                  }}
                  className="mt-8 w-full py-4 rounded-2xl bg-black hover:bg-neutral-800 text-[#f0d999] font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                >
                  <LayoutDashboard size={18} />
                  <span>Accéder à mon dashboard</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleFinalActivation}>
                {/* En-tête */}
                <div className="flex items-center justify-between px-5 sm:px-6 pt-5 pb-4 border-b border-gray-100">
                  <h3 className="font-serif text-xl sm:text-2xl text-gray-900">Valider mon invitation</h3>
                  <button
                    type="button"
                    onClick={() => setIsCheckoutModalOpen(false)}
                    aria-label="Fermer"
                    className="w-9 h-9 rounded-full hover:bg-gray-100 text-gray-500 hover:text-black flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="px-5 sm:px-6 py-5 space-y-5">
                  {/* Invitation */}
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-16 rounded-xl overflow-hidden relative border border-gray-200 shrink-0 bg-[#fbf7f0]">
                      <Image key={currentModel.id} src={currentModel.image} alt={currentModel.name} fill sizes="48px" className="object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <input
                        type="text"
                        aria-label="Nom de l'événement"
                        value={customEventName !== '' ? customEventName : eventMetadata.name}
                        onChange={(e) => {
                          const newName = e.target.value;
                          setCustomEventName(newName);
                          setAccompanimentMessage(generateAccompanimentMessage({
                            modelId: currentModel?.id,
                            modelName: currentModel?.name,
                            isStatic: isStaticCard,
                            serviceType: currentModel?.kind,
                            eventType: selectedEventCategory !== "Tous" ? selectedEventCategory : currentModel?.category,
                            eventName: newName.trim(),
                            isVoeu,
                            isMotDoux,
                            isCouple,
                            dateFormatted: eventMetadata.rawDate,
                            time: eventMetadata.rawTime,
                            location: eventMetadata.rawLocation,
                          }));
                        }}
                        className="w-full font-serif text-base sm:text-lg text-gray-900 bg-transparent border-0 border-b border-dashed border-gray-300 focus:border-[#b8924a] px-0 py-0.5 outline-none"
                      />
                      {!isMicroService && eventMetadata.rawDate && (
                        <p className="text-xs text-gray-500 mt-1">
                          {new Date(`${eventMetadata.rawDate}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                          {eventMetadata.rawTime ? ` · ${eventMetadata.rawTime.replace(':', 'h')}` : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Compte : déjà inscrit dans Supabase → direct vers validation sans redemander mail ni mot de passe */}
                  {checkingSession && !currentUser ? (
                    <div className="px-3.5 py-2.5 rounded-xl bg-gray-50 border border-gray-200 flex items-center gap-2 text-xs text-gray-500">
                      <div className="w-3.5 h-3.5 border-2 border-[#b8924a] border-t-transparent rounded-full animate-spin shrink-0" />
                      <span>Vérification de votre compte…</span>
                    </div>
                  ) : currentUser ? (
                    <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5 min-w-0">
                        <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                        <span className="truncate">{currentUser.email}</span>
                      </p>
                      <span className="text-[10px] font-bold uppercase text-emerald-700 shrink-0">Compte vérifié</span>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Votre nom"
                        autoComplete="name"
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-[#b8924a] focus:bg-white outline-none"
                      />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email"
                        autoComplete="email"
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-[#b8924a] focus:bg-white outline-none"
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mot de passe (6 caractères min.)"
                        autoComplete="new-password"
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-[#b8924a] focus:bg-white outline-none"
                      />
                    </div>
                  )}

                  {/* Paiement Wave & Orange Money (numéro de validation demandé une seule fois à l'étape suivante) */}
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { id: 'wave', label: 'Wave', on: 'border-[#1DA1F2] bg-[#E8F5FD] text-[#0d7fc4]' },
                        { id: 'om', label: 'Orange Money', on: 'border-[#FF6600] bg-[#FFF2E8] text-[#d45500]' },
                      ] as const).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPaymentMethod(m.id)}
                          className={`py-3 px-2 rounded-xl border-2 text-xs font-bold transition-all truncate cursor-pointer ${paymentMethod === m.id ? m.on : 'border-gray-200 text-gray-600 bg-white hover:border-gray-300'}`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-gray-500 leading-snug">
                      À l&apos;étape suivante, vous obtiendrez notre numéro {paymentMethod === 'om' ? 'Orange Money' : 'Wave'} puis saisirez votre numéro de validation en 1 clic.
                    </p>
                  </div>

                  {errorMessage && (
                    <p className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs font-medium">{errorMessage}</p>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-4 rounded-2xl bg-black hover:bg-neutral-800 text-[#f0d999] font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60 active:scale-[0.98] cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <div className="w-4 h-4 border-2 border-[#f0d999] border-t-transparent rounded-full animate-spin shrink-0" />
                        <span>Préparation du paiement…</span>
                      </>
                    ) : (
                      <span>Payer {currentActualPrice.toLocaleString('fr-FR')} FCFA</span>
                    )}
                  </button>
                  <p className="text-[11px] text-gray-400 text-center flex items-center justify-center gap-1">
                    <Lock size={11} className="shrink-0" /> Paiement sécurisé Evenium · Wave &amp; Orange Money
                  </p>
                </div>
              </form>
            )}
          </div>
        </div>
      )}


      <EmailOtpModal
        isOpen={Boolean(otpModalEmail)}
        email={otpModalEmail || ""}
        onClose={() => setOtpModalEmail(null)}
        onVerified={(verifiedUser) => {
          setOtpModalEmail(null);
          setCurrentUser(verifiedUser);
          void runFinalActivation(verifiedUser);
        }}
      />
    </div>
  );
}

export default function CreateStudio({
  mode = 'public',
  initialPublishedModels = {},
  initialCustomModels = [],
  initialModelPrices = {},
  initialVerifiedUser = null,
}: CreateStudioProps) {
  return (
    <Suspense
      fallback={
        <div className="w-full min-h-[600px] flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-[#b8924a] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <CreateExpressStudioContent
        mode={mode}
        initialPublishedModels={initialPublishedModels}
        initialCustomModels={initialCustomModels}
        initialModelPrices={initialModelPrices}
        initialVerifiedUser={initialVerifiedUser}
      />
    </Suspense>
  );
}
