import 'dotenv/config'
const url = new URL(process.env.DATABASE_URL || '')
if (!url.pathname.endsWith('_test'))
  throw new Error(
    'Для интеграционных тестов нужна отдельная DATABASE_URL с именем базы, оканчивающимся на _test.',
  )
