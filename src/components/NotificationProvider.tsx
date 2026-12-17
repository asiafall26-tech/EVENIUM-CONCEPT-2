'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useNotificationStore } from '@/store/NotificationStore';
import { messagesHref, totalNewRsvps, totalPending, useBadgeStore } from '@/store/BadgeStore';
import type { BadgeCounts } from '@/app/actions/notifications';
import { createClient } from '@/utils/supabase/client';
import { Bell, X, CheckCircle, Info, MessageSquare, LifeBuoy } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';
import { getNotificationSoundConfig, playNotificationSound } from '@/lib/notifications/soundManager';
import { autoSyncPushSubscription } from '@/lib/notifications/pushManager';
import { PushNotificationPrompt } from '@/components/notifications/PushNotificationPrompt';
import { decodeSupportTicket, normalizeSupportStatus } from '@/lib/support/supportPayload';

/** Fallback when realtime is not enabled on a table: counters are re-read every 30 s */
const POLL_MS = 30_000;
const TITLE_PREFIX = /^\(\d+\+?\)\s/;

/** Counters that raise a toast when they go up, per role */
interface Watched {
  key: string;
  roles: BadgeCounts['role'][];
  value: (c: BadgeCounts) => number;
  href: (c: BadgeCounts) => string;
  title: (added: number) => string;
  detail: (total: number) => string;
  icon?: 'support';
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

const WATCHED: Watched[] = [
  {
    key: 'pendingSupport',
    roles: ['admin'],
    value: (c) => c.pendingSupport,
    href: () => '/admin/support',
    title: (n) => (n > 1 ? `${n} nouvelles réclamations` : 'Nouvelle réclamation support'),
    detail: (t) => `${plural(t, 'réclamation')} en attente de traitement.`,
    icon: 'support',
  },
  {
    key: 'newPrestataires',
    roles: ['admin'],
    value: (c) => c.newPrestataires,
    href: () => '/admin/prestataires',
    title: (n) => (n > 1 ? `${n} nouveaux prestataires inscrits` : 'Nouveau prestataire inscrit'),
    detail: () => "Vérifiez son profil dans l'annuaire des prestataires.",
  },
  {
    key: 'pendingDemandes',
    roles: ['prestataire'],
    value: (c) => c.pendingDemandes,
    href: () => '/prestataire/demandes',
    title: (n) => (n > 1 ? `${n} nouvelles demandes` : 'Nouvelle demande de devis'),
    detail: (t) => `${plural(t, 'demande')} à traiter.`,
  },
  {
    key: 'unansweredReviews',
    roles: ['prestataire'],
    value: (c) => c.unansweredReviews,
    href: () => '/prestataire/avis',
    title: (n) => (n > 1 ? `${n} nouveaux avis clients` : 'Nouvel avis client'),
    detail: (t) => `${plural(t, 'avis')} sans réponse.`,
  },
  {
    key: 'pendingDevis',
    roles: ['client'],
    value: (c) => c.pendingDevis,
    href: () => '/dashboard/devis',
    title: (n) => (n > 1 ? `${n} nouveaux devis reçus` : 'Nouveau devis reçu'),
    detail: (t) => `${plural(t, 'devis')} en attente de votre validation.`,
  },
  {
    key: 'newRsvps',
    roles: ['client'],
    value: (c) => totalNewRsvps(c.newRsvps),
    href: (c) => {
      const eventId = Object.keys(c.newRsvps)[0];
      return eventId ? `/dashboard/events/${eventId}/invitations` : '/dashboard';
    },
    title: (n) => (n > 1 ? `${n} nouvelles réponses d'invités` : "Nouvelle réponse d'un invité"),
    detail: (t) => `${plural(t, 'réponse')} RSVP à consulter.`,
  },
  {
    key: 'unreadMessages',
    roles: ['admin', 'client', 'prestataire'],
    value: (c) => c.unreadMessages,
    href: (c) => messagesHref(c.role),
    title: (n) => (n > 1 ? `${n} nouveaux messages` : 'Nouveau message'),
    detail: (t) => `${plural(t, 'message')} non lu${t > 1 ? 's' : ''}.`,
  },
];

export function NotificationProvider() {
  const { notifications, addNotification, removeNotification } = useNotificationStore();
  const store = useBadgeStore();
  const { userId, role, refresh } = store;
  const [supabase] = useState(() => createClient());
  const pathname = usePathname();
  /** Time of the last message toast sent by realtime (it carries the sender name, so the generic one is skipped) */
  const lastRealtimeMessage = useRef(0);

  const isPrivate = pathname.startsWith('/dashboard') || pathname.startsWith('/prestataire') || pathname.startsWith('/admin');
  const wasPrivate = useRef(false);

  // Initial load, refresh on sign-in/out and when the tab comes back to the foreground
  useEffect(() => {
    if (!isPrivate) {
      wasPrivate.current = false;
      return;
    }

    // Ne rafraîchir à l'entrée dans l'espace privé que lors de la première arrivée
    if (!wasPrivate.current) {
      wasPrivate.current = true;
      refresh();
    }

    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    const { data: auth } = supabase.auth.onAuthStateChange(() => refresh());
    return () => {
      window.removeEventListener('focus', onFocus);
      auth.subscription.unsubscribe();
    };
  }, [supabase, refresh, isPrivate]);

  useEffect(() => {
    if (!userId || !isPrivate) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [userId, isPrivate, refresh]);

  // Pending count in the browser tab, only on private dashboards (never on public guest invitations)
  const total = totalPending(store);
  useEffect(() => {
    if (!isPrivate) return;
    const apply = () => {
      const base = document.title.replace(TITLE_PREFIX, '');
      const next = total > 0 ? `(${total > 99 ? '99+' : total}) ${base}` : base;
      if (document.title !== next) document.title = next;
    };
    apply();
    // Next.js rewrites the title on navigation: re-apply right after
    const t = setTimeout(apply, 300);
    return () => clearTimeout(t);
  }, [total, pathname, isPrivate]);

  // Synchronisation automatique de l'abonnement push en arrière-plan
  useEffect(() => {
    if (!userId) return;
    autoSyncPushSubscription(userId);
  }, [userId]);

  // Realtime: every table that feeds a counter triggers a refresh
  useEffect(() => {
    if (!userId) return;
    const channels: any[] = [];

    channels.push(
      supabase
        .channel(`messages-${userId}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${userId}` },
          async (payload) => {
            lastRealtimeMessage.current = Date.now();
            refresh();
            const { data: sender } = await supabase.from('profiles').select('full_name, role').eq('id', payload.new.sender_id).single();
            const senderName = sender?.role === 'admin' ? 'Support Evenium' : (sender?.full_name || 'Utilisateur');
            const content = String(payload.new.content ?? '');
            const cfg = getNotificationSoundConfig();
            if (cfg.enabled) {
              playNotificationSound(cfg.messageSound, cfg.volume);
            }
            addNotification({
              title: `Nouveau message de ${senderName}`,
              message: content.substring(0, 60) + (content.length > 60 ? '…' : ''),
              type: 'info',
              href: messagesHref(role),
            });
          }
        )
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `receiver_id=eq.${userId}` }, () => refresh())
        .subscribe()
    );

    if (role === 'admin') {
      channels.push(
        supabase
          .channel(`support-admin-${userId}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_tickets' }, (payload) => {
            refresh(true);
            const row: any = payload.new || {};
            const cfg = getNotificationSoundConfig();
            if (cfg.enabled) playNotificationSound(cfg.defaultSound, cfg.volume);
            addNotification({
              title: 'Nouvelle réclamation support 🛟',
              message: row.subject ? `Sujet : ${row.subject}` : 'Une nouvelle demande vient d’arriver.',
              type: 'warning',
              href: '/admin/support',
            });
            if (typeof window !== 'undefined') window.dispatchEvent(new Event('evenium_support_updated'));
          })
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'support_tickets' }, (payload) => {
            refresh(true);
            const next = decodeSupportTicket(payload.new);
            const prev = decodeSupportTicket(payload.old);
            if (next?.clientConfirmation && next.clientConfirmation !== prev?.clientConfirmation) {
              const cfg = getNotificationSoundConfig();
              if (cfg.enabled) playNotificationSound(cfg.defaultSound, cfg.volume);
              addNotification({
                title:
                  next.clientConfirmation === 'confirmed'
                    ? 'Résolution confirmée par le client ✅'
                    : 'Problème non résolu (retour client) ⚠️',
                message: `« ${next.subject || 'Réclamation'} »${next.clientConfirmationNote ? ` — ${next.clientConfirmationNote}` : ''}`,
                type: next.clientConfirmation === 'confirmed' ? 'success' : 'error',
                href: '/admin/support',
              });
            }
            if (typeof window !== 'undefined') window.dispatchEvent(new Event('evenium_support_updated'));
          })
          .subscribe()
      );
    }

    if (role === 'prestataire') {
      channels.push(
        supabase
          .channel(`prestataire-${userId}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'demandes_devis', filter: `prestataire_id=eq.${userId}` }, () => refresh(true))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'devis', filter: `prestataire_id=eq.${userId}` }, () => refresh(true))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'reviews', filter: `prestataire_id=eq.${userId}` }, () => refresh(true))
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'support_tickets', filter: `user_id=eq.${userId}` }, (payload) => {
            const next = decodeSupportTicket(payload.new);
            const st = normalizeSupportStatus(next?.status);
            if (st === 'en cours de résolution' || st === 'résolu') {
              const cfg = getNotificationSoundConfig();
              if (cfg.enabled) playNotificationSound(cfg.defaultSound, cfg.volume);
              addNotification({
                title: st === 'résolu' ? 'Réclamation résolue ✅' : 'Réclamation en cours de résolution 🛠️',
                message:
                  st === 'résolu'
                    ? `Votre demande « ${next.subject || 'Support'} » a été résolue. Confirmez dans Support & Réclamations.`
                    : `Votre demande « ${next.subject || 'Support'} » est prise en charge par notre équipe.`,
                type: st === 'résolu' ? 'success' : 'info',
                href: '/prestataire/messages',
              });
            }
            if (typeof window !== 'undefined') window.dispatchEvent(new Event('evenium_support_updated'));
            refresh(true);
          })
          .subscribe()
      );
    }

    if (role === 'client') {
      channels.push(
        supabase
          .channel(`client-${userId}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'devis', filter: `client_id=eq.${userId}` }, () => refresh(true))
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'guests' }, () => refresh(true))
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'support_tickets', filter: `user_id=eq.${userId}` }, (payload) => {
            const next = decodeSupportTicket(payload.new);
            const st = normalizeSupportStatus(next?.status);
            if (st === 'en cours de résolution' || st === 'résolu') {
              const cfg = getNotificationSoundConfig();
              if (cfg.enabled) playNotificationSound(cfg.defaultSound, cfg.volume);
              addNotification({
                title: st === 'résolu' ? 'Réclamation résolue ✅' : 'Réclamation en cours de résolution 🛠️',
                message:
                  st === 'résolu'
                    ? `Votre demande « ${next.subject || 'Support'} » a été résolue. Merci de confirmer dans Support & Réclamations.`
                    : `Notre équipe support travaille actuellement sur « ${next.subject || 'votre demande'} ».`,
                type: st === 'résolu' ? 'success' : 'info',
                href: '/dashboard/messages',
              });
            }
            if (typeof window !== 'undefined') window.dispatchEvent(new Event('evenium_support_updated'));
            refresh(true);
          })
          .subscribe()
      );
    }

    return () => {
      channels.forEach((c) => supabase.removeChannel(c));
    };
  }, [userId, role, supabase, addNotification, refresh]);

  // Toast whenever a counter goes up (from realtime or from the periodic refresh, whichever comes first)
  useEffect(() => {
    if (!store.loaded || !role) return;
    for (const w of WATCHED) {
      if (!w.roles.includes(role)) continue;
      const value = w.value(store);
      const key = `evenium:last:${w.key}`;
      let previous: number | null = null;
      try {
        const v = sessionStorage.getItem(key);
        previous = v === null ? null : Number(v);
        sessionStorage.setItem(key, String(value));
      } catch {}
      if (previous === null || value <= previous) continue;
      const href = w.href(store);
      if (pathname.startsWith(href)) continue; // already on the page that lists them
      if (w.key === 'unreadMessages' && Date.now() - lastRealtimeMessage.current < 60_000) continue;
      const cfg = getNotificationSoundConfig();
      if (cfg.enabled) {
        if (w.key === 'unreadMessages') {
          playNotificationSound(cfg.messageSound, cfg.volume);
        } else if (w.key === 'pendingDevis' || w.key === 'pendingDemandes') {
          playNotificationSound(cfg.devisSound, cfg.volume);
        } else if (w.key === 'newRsvps') {
          playNotificationSound(cfg.rsvpSound, cfg.volume);
        } else {
          playNotificationSound(cfg.defaultSound, cfg.volume);
        }
      }
      addNotification({ title: w.title(value - previous), message: w.detail(value), type: 'warning', href });
    }
    // pathname is read only to skip the toast on the page itself
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, role, addNotification]);

  return (
    <>
      <PushNotificationPrompt userId={userId} />
      <div className="fixed top-20 right-4 z-50 flex flex-col gap-3 pointer-events-none w-[350px] max-w-[calc(100vw-2rem)]">
        <AnimatePresence>
        {notifications.map((notif) => (
          <motion.div
            key={notif.id}
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}
            className={`pointer-events-auto bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden flex flex-col`}
          >
            <div className="p-4 flex items-start gap-3">
              <div className="shrink-0 mt-0.5">
                {notif.type === 'success' && <CheckCircle size={20} className="text-green-500" />}
                {notif.type === 'info' && <MessageSquare size={20} className="text-[#b8924a]" />}
                {notif.type === 'error' && <Info size={20} className="text-red-500" />}
                {notif.type === 'warning' && (notif.href === '/admin/support' ? <LifeBuoy size={20} className="text-orange-500" /> : <Bell size={20} className="text-orange-500" />)}
              </div>
              <div className="flex-1">
                <h4 className="font-bold text-gray-900 text-sm mb-0.5">{notif.title}</h4>
                <p className="text-gray-500 text-xs">{notif.message}</p>
                {notif.href && (
                  <Link href={notif.href} className="text-[#b8924a] text-xs font-semibold mt-2 inline-block hover:underline" onClick={() => removeNotification(notif.id)}>
                    Voir les détails
                  </Link>
                )}
              </div>
              <button
                onClick={() => removeNotification(notif.id)}
                aria-label="Fermer"
                className="shrink-0 text-gray-400 hover:text-gray-600 transition-colors p-1"
              >
                <X size={16} />
              </button>
            </div>
            <div className="h-1 bg-gray-50 w-full relative">
              <motion.div
                initial={{ width: '100%' }}
                animate={{ width: '0%' }}
                transition={{ duration: 5, ease: 'linear' }}
                className={`absolute left-0 top-0 h-full ${notif.type === 'success' ? 'bg-green-500' : notif.type === 'error' ? 'bg-red-500' : notif.type === 'warning' ? 'bg-orange-500' : 'bg-[#b8924a]'}`}
              />
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
      </div>
    </>
  );
}
