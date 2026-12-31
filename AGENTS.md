# Agent Guidelines for formcraft-implementation

## Project Overview
- **Framework**: Next.js 16 with App Router, on Cloudflare Workers through OpenNext
- **Language**: TypeScript (strict)
- **Database**: Cloudflare D1 via Drizzle ORM (`src/db/schema.ts`)
- **Authentication**: NextAuth v5 (credentials provider)
- **Payments**: Stripe Checkout, with each form owner's own key
- **Documents**: pdf-lib and docxtemplater, run in a Durable Object (`worker.ts`)
- **Styling**: Tailwind CSS v4, shared controls in `src/components/ui/controls.tsx`

## Commands

```bash
npm run preview      # Build and run in the Workers runtime (http://localhost:8787)
npm run typecheck    # TypeScript
npm run lint         # ESLint
npm run db:generate  # New migration after a schema change
npm run test:flow    # End to end tests, see README
```

## Code Style Guidelines

### ESLint Rules
- **No `any` types**: Always specify proper types; avoid `any`
- **No unused variables**: Remove or prefix with underscore

### File Organization
- Use the `@/*` alias for imports from `src/` directory
- Server components by default; add `'use client'` only when needed
- Group related components in feature folders (e.g., `components/builder/*`, `components/ui/*`)

### TypeScript Conventions
- Enable strict mode (already configured in `tsconfig.json`)
- Use explicit return types for utility functions and API routes
- Prefer interfaces over types for object shapes
- Use `as` type assertions sparingly; prefer Zod validation for runtime type safety

### Naming Conventions
- **Components**: PascalCase (e.g., `FormCard.tsx`, `PropertiesPanel.tsx`)
- **Hooks**: camelCase starting with `use` (e.g., `useConfirmDialog`)
- **Utilities**: PascalCase for exported functions (e.g., `toast.ts`)
- **Files**: kebab-case for non-component files (e.g., `auth.ts`, `prisma.ts`)

### Import Order (recommended)
1. Built-in Node/Next imports
2. External packages (react, next-auth, etc.)
3. Path alias imports (`@/lib/*`, `@/components/*`)
4. Relative imports (last resort)

```typescript
// Example import order
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { FormCard } from '@/components/FormCard'
```

### Component Patterns
- Use function components with explicit Props interfaces
- Keep client components at leaf nodes; prefer Server Components
- Use React Server Actions for mutations where applicable

### Error Handling
- Return `NextResponse.json({ error: '...' }, { status: 401 })` for API errors
- Use try/catch with meaningful error messages in database operations
- Display toast errors to users via `toast.error()` from `@/lib/toast`

### Database
- Get the client with `getDb()` from `src/db`
- Run `npm run db:generate` after a schema change and commit the migration

### Styling
- Use Tailwind CSS utility classes
- Follow the existing color palette (slate for neutrals, blue for primary actions)
- Use `hover:`, `focus:`, and transition utilities for interactive states

## Rules for the gate
- Whether a visitor may reach checkout is decided only by `evaluateGate`, on the server, from the recorded answers. Never store or trust a "passed" flag.
- Anything sent to the browser about a question goes through `publicQuestion`. Never send outcomes, rules or packages to a visitor who has not passed.
- A new route behind the gate starts with `passedIntake`. A new route behind payment starts with `findOrder` and `isUnlocked`.
- Add a case to `tests/flow.test.mjs` for each new way in.
