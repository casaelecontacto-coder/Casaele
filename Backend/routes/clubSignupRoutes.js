import ClubSignup from '../models/ClubSignup.js'
import { makeSignupRouter } from './signupRouter.js'
import { addPayment } from './signupPayment.js'
import { getSitePrices } from '../services/sitePrices.js'

// Prices come from the admin's Prices tab on the server, never from the browser,
// so nobody can pay less by editing the page.
const CLUBS = { Lower: 'Lower intermediate', Higher: 'Higher intermediate' }
const PLAN_NAMES = { Monthly: 'Monthly', Bimonthly: 'Bi-Monthly', Fourmonth: 'Four-Month' }

const priceFor = async (clubTitle, planName) => {
  const club = Object.keys(CLUBS).find((k) => CLUBS[k] === clubTitle)
  const plan = Object.keys(PLAN_NAMES).find((k) => PLAN_NAMES[k] === planName)
  if (!club || !plan) return 0
  const p = await getSitePrices()
  return p['club' + club + plan] || 0
}

const router = makeSignupRouter({
  Model: ClubSignup,
  title: 'New Club de Conversación signup',
  adminLabel: 'Conversation Club',
  fields: [
    { key: 'club', label: 'Club' },
    { key: 'plan', label: 'Plan' },
    { key: 'whatsapp', label: 'WhatsApp', max: 40 },
    { key: 'age', label: 'Age', max: 10 },
    { key: 'superpower', label: 'If Spanish were a superpower', max: 2000 },
    { key: 'confidence', label: 'What would help them speak confidently', max: 2000 },
    { key: 'culture', label: 'Into Spanish-speaking cultures', max: 2000 }
  ],
  // The same person can't sign up twice for the same club and plan.
  dedupeBy: ['club', 'plan'],
  // The team alert and the confirmation email go out once the payment is confirmed.
  deferEmails: true,
  confirmation: (e) => ({
    subject: 'You\'re signed up for Club de Conversación',
    message: `Thanks for signing up for the ${e.club || 'Club de Conversación'} club${e.plan ? `, ${e.plan} plan` : ''}. We've received your payment and we'll be in touch with the next steps.`
  })
})

addPayment(router, {
  Model: ClubSignup,
  priceFor: (s) => priceFor(s.club, s.plan),
  describe: (s) => `Conversation Club - ${s.club} - ${s.plan}`,
  who: (s) => ({ name: s.name, club: s.club, plan: s.plan })
})

export default router
