import next from 'eslint-config-next/core-web-vitals'
import typescript from 'eslint-config-next/typescript'
const config = [
  ...next,
  ...typescript,
  {
    ignores: [
      '.next/**',
      '.next-trial/**',
      'backups/**',
      'media/**',
      'uploads/**',
      'next-env.d.ts',
      'src/payload-types.ts',
      'src/migrations/**',
      'src/app/(payload)/admin/importMap.js',
    ],
  },
]
export default config
