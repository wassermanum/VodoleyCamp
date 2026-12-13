import { once } from 'node:events'
import net from 'node:net'
import { it, expect } from 'vitest'
import type { Payload } from 'payload'
import { emailTransport, runtime } from '@/lib/runtime'

it('separates public, trial and staging settings and does not print reset messages', async () => {
  const env = {
    DATABASE_URL: 'postgres://localhost/camp',
    PAYLOAD_SECRET: 'a'.repeat(40),
    SITE_URL: 'https://camp.example.invalid',
    SITE_MODE: 'public',
  }
  expect(runtime(env).origin).toBe(env.SITE_URL)
  for (const change of [
    { PAYLOAD_SECRET: '' },
    { SITE_URL: 'http://camp.example.invalid' },
    { DATABASE_URL: 'bad' },
    { TRIAL_BUILD: '1' },
    { SITE_MODE: 'prod' },
  ])
    expect(() => runtime({ ...env, ...change })).toThrow()
  expect(() => emailTransport({ SMTP_HOST: 'mail.example.invalid' })).toThrow()
  expect(() => emailTransport({ SMTP_PASSWORD: 'missing-login' })).toThrow()
  const adapter = await emailTransport({})
  await expect(
    adapter({ payload: {} as Payload }).sendEmail({ subject: 'Password reset' }),
  ).rejects.toThrow('SMTP')
})
it('delivers only to a local test socket when explicitly configured', async () => {
  let content = ''
  const server = net.createServer((socket) => {
    socket.setEncoding('utf8')
    socket.write('220 localhost ESMTP\r\n')
    let input = '',
      data = false
    socket.on('data', (chunk) => {
      input += chunk
      while (input.includes('\r\n')) {
        const i = input.indexOf('\r\n')
        const line = input.slice(0, i)
        input = input.slice(i + 2)
        if (data && line !== '.') {
          content += line + '\n'
          continue
        }
        if (line === 'DATA') {
          data = true
          socket.write('354 Ready\r\n')
          continue
        }
        if (line === 'QUIT') {
          socket.end('221 bye\r\n')
          return
        }
        data = false
        socket.write('250 ok\r\n')
      }
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const port = (server.address() as net.AddressInfo).port
    const adapter = await emailTransport({
      SMTP_HOST: '127.0.0.1',
      SMTP_FROM_ADDRESS: 'admin@example.invalid',
      SMTP_PORT: String(port),
    })
    await adapter({ payload: {} as Payload }).sendEmail({
      to: 'local@example.invalid',
      subject: 'Check transport',
      text: 'Local only',
    })
    expect(content).toContain('Subject: Check transport')
    expect(content).toContain('Local only')
  } finally {
    server.close()
  }
})
