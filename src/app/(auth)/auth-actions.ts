'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { createClient } from '@/utils/supabase/server'
import { validateEmailAction } from '@/app/actions/validateEmail'

async function resolveSiteOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
  }
  try {
    const h = await headers()
    const host = h.get('x-forwarded-host') || h.get('host')
    const proto = h.get('x-forwarded-proto') || (host?.includes('localhost') ? 'http' : 'https')
    if (host) return `${proto}://${host}`
  } catch {}
  return 'http://localhost:3000'
}

export async function login(formData: FormData) {
  const supabase = await createClient()

  const email = String(formData.get('email') || '').trim().toLowerCase()
  const password = String(formData.get('password') || '')
  const redirectTo = formData.get('redirectTo') as string | null

  const { data: authData, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error || !authData.user) {
    const isUnconfirmed = error?.message?.toLowerCase().includes('not confirmed')
    if (isUnconfirmed) {
      const qs = new URLSearchParams({
        error: 'unconfirmed',
        email,
      })
      if (redirectTo) qs.set('redirectTo', redirectTo)
      redirect(`/login?${qs.toString()}`)
    }

    const errorUrl = redirectTo
      ? `/login?error=${encodeURIComponent('Email ou mot de passe incorrect')}&redirectTo=${encodeURIComponent(redirectTo)}`
      : `/login?error=${encodeURIComponent('Email ou mot de passe incorrect')}`
    redirect(errorUrl)
  }

  // Fetch user role from profiles table
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', authData.user.id)
    .maybeSingle()

  const { isSuperAdminEmail } = await import('@/lib/adminAuth')

  // user_metadata est modifiable par l'utilisateur : jamais source du rôle admin
  const metaRole = authData.user.user_metadata?.role === 'admin' ? null : authData.user.user_metadata?.role
  const role = isSuperAdminEmail(authData.user.email)
    ? 'admin'
    : (profile?.role || metaRole || 'client')

  // Determine destination
  let destination = '/dashboard'
  if (role === 'prestataire') {
    destination = '/prestataire'
  } else if (role === 'admin') {
    destination = '/admin'
  }

  // Honor redirectTo if it is a valid path appropriate for the user's role
  if (redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//')) {
    if (role === 'admin' && redirectTo !== '/dashboard') {
      destination = redirectTo
    } else if (role === 'prestataire' && redirectTo.startsWith('/prestataire')) {
      destination = redirectTo
    } else if (role === 'client' && (redirectTo.startsWith('/dashboard') || redirectTo.startsWith('/events') || redirectTo.startsWith('/create') || redirectTo.startsWith('/paiement'))) {
      destination = redirectTo
    }
  }

  if (role === 'prestataire') {
    revalidatePath('/prestataire', 'layout')
  } else if (role === 'admin') {
    revalidatePath('/admin', 'layout')
  } else {
    revalidatePath('/dashboard', 'layout')
  }

  redirect(destination)
}

export async function signup(formData: FormData) {
  const supabase = await createClient()

  // Inscription publique = organisateur uniquement. Le rôle n'est JAMAIS pris du formulaire
  // (sinon n'importe qui pourrait s'inscrire « admin ») ; espace prestataires en pause.
  const role: string = 'client'
  const fullName = String(formData.get('fullName') || '').trim()
  const rawEmail = String(formData.get('email') || '')
  const password = String(formData.get('password') || '')
  const redirectTo = formData.get('redirectTo') as string | null

  // Rejet immédiat des faux domaines, fautes de frappe et mails jetables
  const check = await validateEmailAction(rawEmail)
  if (!check.valid) {
    const msg = encodeURIComponent(check.error || "Cette adresse e-mail n'existe pas.")
    redirect(redirectTo ? `/register?error=${msg}&redirectTo=${encodeURIComponent(redirectTo)}` : `/register?error=${msg}`)
  }

  const email = check.normalizedEmail
  const origin = await resolveSiteOrigin()
  const destinationAfterConfirm = role === 'prestataire' ? '/prestataire' : '/dashboard'

  const data = {
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(destinationAfterConfirm)}`,
      data: {
        full_name: fullName,
        role: role,
      }
    }
  }

  const { data: authData, error } = await supabase.auth.signUp(data)

  if (error || !authData.user) {
    const msg = encodeURIComponent(error?.message || 'Erreur lors de la création du compte')
    const errorUrl = redirectTo
      ? `/register?error=${msg}&redirectTo=${encodeURIComponent(redirectTo)}`
      : `/register?error=${msg}`
    redirect(errorUrl)
  }

  if (authData.user && fullName) {
    await supabase.from('profiles').upsert({
      id: authData.user.id,
      full_name: fullName,
      email: email,
      role: role
    }, { onConflict: 'id' })
  }

  // Si Confirm email est activé dans Supabase -> rediriger vers /login avec saisie du code OTP
  if (!authData.session) {
    const qs = new URLSearchParams({
      error: 'unconfirmed',
      email,
      redirectTo: destinationAfterConfirm,
    })
    redirect(`/login?${qs.toString()}`)
  }

  let destination = destinationAfterConfirm
  if (redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//')) {
    if (role === 'prestataire' && redirectTo.startsWith('/prestataire')) {
      destination = redirectTo
    } else if (role === 'client' && (redirectTo.startsWith('/dashboard') || redirectTo.startsWith('/events') || redirectTo.startsWith('/create') || redirectTo.startsWith('/paiement'))) {
      destination = redirectTo
    }
  }

  if (role === 'prestataire') {
    revalidatePath('/prestataire', 'layout')
  } else {
    revalidatePath('/dashboard', 'layout')
  }

  redirect(destination)
}

export async function requestPasswordResetAction(rawEmail: string) {
  const check = await validateEmailAction(rawEmail)
  if (!check.valid) {
    return { success: false, error: check.error || "Cette adresse e-mail n'existe pas." }
  }

  const supabase = await createClient()
  const origin = await resolveSiteOrigin()

  const { error } = await supabase.auth.resetPasswordForEmail(check.normalizedEmail, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  })

  if (error) {
    return { success: false, error: error.message || "Impossible d'envoyer l'e-mail de réinitialisation." }
  }

  return {
    success: true,
    message: `Si un compte existe pour ${check.normalizedEmail}, un lien de réinitialisation vient d'y être envoyé.`,
  }
}

export async function loginWithProvider(provider: 'google' | 'apple' | 'github') {
  const supabase = await createClient()
  
  // NOTE: This approach requires the browser to redirect to the URL returned
  // by Supabase. So we return the URL and let the client handle the redirect.
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'}/auth/callback`,
    },
  })

  if (error) {
    console.error(error)
    return { error: error.message }
  }

  if (data.url) {
    redirect(data.url)
  }
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/')
}
