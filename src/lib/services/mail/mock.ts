// MOCK Mail adapter: nothing is sent. Each email is appended to an in-memory outbox
// (newest first, capped at 200) that the /dev/outbox page renders, and a one-line
// summary is logged. The outbox lives on globalThis so it survives hot reloads, but it
// is not shared between serverless instances and is lost on restart.
import { randomBytes } from 'node:crypto'
import type { Mail } from '../contracts'
import type { Email } from '../../types'

const MAX_EMAILS = 200
const g = globalThis as typeof globalThis & { __belluxeMockOutbox?: Email[] }
const box = () => (g.__belluxeMockOutbox ??= [])

const mockMail: Mail = {
  async send({ to, subject, html, text, kind }) {
    const email: Email = { id: `em_${randomBytes(5).toString('hex')}`, to, subject, html, text, kind, sentAt: new Date().toISOString() }
    const list = box()
    list.unshift(email)
    if (list.length > MAX_EMAILS) list.length = MAX_EMAILS
    console.log(`[mail:mock] ${kind} -> ${to} | ${subject}`)
  },

  async outbox() {
    return structuredClone(box()) // newest first
  },
}

export default mockMail
