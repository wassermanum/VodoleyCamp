import path from 'node:path'
import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import type { EmailAdapter } from 'payload'

type Env = Record<string, string | undefined>
const local = (host: string) => ['localhost', '127.0.0.1', '[::1]', '::1'].includes(host)

export function runtime(env: Env) {
  const live = env.SITE_MODE === 'public'
  if (env.SITE_MODE && !['staging', 'public'].includes(env.SITE_MODE))
    throw Error('SITE_MODE должен быть staging или public.')
  if (env.SITE_THEME && !['plain', 'journal'].includes(env.SITE_THEME))
    throw Error('Неизвестный SITE_THEME.')
  const secret = env.PAYLOAD_SECRET
  if (!secret?.trim() || (live && secret.length < 32))
    throw Error('Задайте PAYLOAD_SECRET. Для публичного режима нужно минимум 32 символа.')
  const database = env.DATABASE_URL
  let parsed: URL
  try {
    parsed = new URL(database || '')
    if (!['postgresql:', 'postgres:'].includes(parsed.protocol) || parsed.pathname.length < 2)
      throw new Error()
  } catch {
    throw Error('Нужен корректный DATABASE_URL PostgreSQL.')
  }
  if (live && (env.TRIAL_BUILD === '1' || parsed.pathname === '/vodoley_design_trial'))
    throw Error('Пробный сайт не предназначен для публичного режима.')
  if (
    (env.TRIAL_BUILD === '1' || parsed.pathname === '/vodoley_design_trial') &&
    (!env.LOCAL_STORAGE_ROOT || !path.isAbsolute(env.LOCAL_STORAGE_ROOT))
  )
    throw Error('Для пробного оформления задайте отдельный абсолютный LOCAL_STORAGE_ROOT.')
  let origin: URL
  try {
    origin = new URL(env.SITE_URL || (live ? '' : 'http://localhost:3000'))
    if (
      !['http:', 'https:'].includes(origin.protocol) ||
      origin.username ||
      origin.password ||
      origin.search ||
      origin.hash ||
      origin.pathname !== '/' ||
      (live && !local(origin.hostname) && origin.protocol !== 'https:')
    )
      throw new Error()
  } catch {
    throw Error(
      'SITE_URL должен содержать адрес сайта без пути. Для рабочего домена требуется HTTPS.',
    )
  }
  return { secret, database, origin: origin.origin }
}

const disabled: EmailAdapter = () => ({
  name: 'disabled',
  defaultFromName: 'Водолей',
  defaultFromAddress: 'no-reply@example.invalid',
  sendEmail: async () => {
    throw Error('Отправка писем выключена. Настройте SMTP.')
  },
})
export function emailTransport(env: Env) {
  const host = env.SMTP_HOST?.trim()
  if (!host) {
    if (env.SMTP_USER || env.SMTP_PASSWORD || env.SMTP_FROM_ADDRESS || env.SMTP_PORT)
      throw Error('Неполная настройка SMTP. Укажите SMTP_HOST.')
    return disabled
  }
  const from = env.SMTP_FROM_ADDRESS
  const user = env.SMTP_USER
  const pass = env.SMTP_PASSWORD
  if (!from || !/^[^@\s<>]+@[^@\s<>]+$/.test(from) || Boolean(user) !== Boolean(pass))
    throw Error('Проверьте SMTP_FROM_ADDRESS и пару SMTP_USER / SMTP_PASSWORD.')
  if (env.SMTP_SECURE && !['true', 'false'].includes(env.SMTP_SECURE))
    throw Error('SMTP_SECURE принимает true или false.')
  const secure = env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : env.SMTP_PORT === '465'
  const port = Number(env.SMTP_PORT || (secure ? 465 : 587))
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Проверьте SMTP_PORT.')
  return nodemailerAdapter({
    defaultFromName: env.SMTP_FROM_NAME || 'Водолей',
    defaultFromAddress: from,
    skipVerify: true,
    transportOptions: {
      host,
      port,
      secure,
      requireTLS: !secure && !local(host),
      auth: user ? { user, pass } : undefined,
      connectionTimeout: 10000,
      socketTimeout: 20000,
      disableFileAccess: true,
      disableUrlAccess: true,
    },
  })
}
