import { writeFileSync } from "node:fs"

import { accountEmails } from "../packages/shared/src/email/templates.ts"

// Supabase's templates, to paste into its dashboard. See docs/AUTH.md.
for (const [name, { html }] of Object.entries(accountEmails)) {
  writeFileSync(new URL(`../supabase/templates/${name}.html`, import.meta.url), html)
  console.log(`supabase/templates/${name}.html`)
}
