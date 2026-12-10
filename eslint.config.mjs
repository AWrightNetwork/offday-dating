import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  { ignores: ['.next/**', 'node_modules/**', 'public/**', 'data/**', 'next-env.d.ts', 'mobile/**'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    // Member photos come from private storage as short-lived signed links. Next's image optimizer would
    // re-host them (and bill for it), so plain <img> is the deliberate choice here.
    files: ['components/Avatar.tsx', 'components/PhotoManager.tsx', 'components/SwipeDeck.tsx', 'components/ProfileView.tsx'],
    rules: { '@next/next/no-img-element': 'off' },
  },
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
];

export default config;
