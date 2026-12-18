# pacanele-be

Node.js, Express 5, strict TypeScript, PostgreSQL, Prisma 7 and AWS Cognito. This modular monolith serves the Romanian county and UAT map in `../pacanele-map`.

## Collaboration

- Explain decisions and trade-offs in Romanian. Use English identifiers. This is a learning project. For a review or a "how would I" question, explain with examples. For an implementation request, make and verify the change.
- Inspect the working tree first. Preserve unrelated edits. For a feature spanning both repositories, agree on the HTTP contract, failure cases and acceptance criteria before implementation. Check the sibling repository when available and flag assumptions when it is unavailable.
- Keep tasks focused. Delegate only when explicitly requested. Give parallel contributors separate ownership of files. Report changed behavior, checks run, existing failures and unverified cases separately.
- Never print or commit secrets, passwords, confirmation codes, tokens, private keys or database dumps. Use synthetic credentials in tests. Update these instructions when the workflow changes.

## Run and verify

- Use Node 24 and npm from this root. For a fresh checkout use `npm ci`, configure local environment files, then `npm run migrate:generate`. Node executes TypeScript directly. Keep ESM imports, explicit .ts extensions, type-only imports and erasable syntax.
- `npm run dev` loads .env.dev. `npm run prod` loads .env and can target a different environment. Check src/config/env.ts for required keys. Keep local secrets outside Git. Never assume an old RDS endpoint is available.
- src/app.ts configures and exports Express. Only src/server.ts listens (default port 3000). Local browser origin is http://localhost:5173.
- Run `npm run tsc`. Check baseline failures separately, including ignored files under src/scripts if present. The npm test script is a failing placeholder. The dbinit script references a path absent from this checkout.
- Smoke-test GET /health, GET /counties, GET /uats?countyId=<existing id> and GET /auth/me without credentials (401). Health alone does not verify database access. Test writes with isolated fixtures and cover invalid input, missing resources and denied access. Avoid live Cognito emails in automated checks.

## Application boundaries

- Follow src/modules/counties and uats. Routes mount middleware. Controllers validate untrusted input with Zod, translate HTTP and map response fields. Services enforce business rules and combine results. Repositories own Prisma queries. Use providers for external services. Keep Express request and response objects out of services.
- Translate known provider and database errors into application errors. Preserve unknown failures for the central error handler. Keep not-found and error middleware last. Avoid logging request bodies or raw exceptions containing credentials. Future logging improvement: introduce structured logs with request IDs, allowlisted fields and redaction of sensitive values.
- Preserve soft deletes and active-parent rules. Check create, reassignment, reads and aggregated counts for deleted records. Keep per-county statistics batched. Coordinate changes to the population threshold (currently >= 15000), status filters, null handling and JSON field names with the frontend.
- Public map reads and protected writes have different access requirements. Mount requireAuth then requirePermission() before mutation handlers. req.auth.userId currently holds the verified Cognito sub. The permission factory checks ADMIN_USER_ID. Local users, roles and permission tables are planned. Never grant admin rights on registration.
- Check src/modules/auth/auth.provider.ts before relying on auth behavior. Password reset returns 501 and login returns accessToken. Do not copy these patterns. Coordinate any breaking auth changes with clients.

## Database workflow

- Local development uses PostgreSQL 18 in Docker, typically romania-map-postgres18 at 127.0.0.1:15432. Verify the target before connecting. Runtime uses romania_map_app on romania_map. Keep TLS certificate verification enabled for remote hosts.
- prisma.config.ts loads .env.dev.migration. Check effective DATABASE_URL and SHADOW_DATABASE_URL without printing credentials. Use romania_map_migrator and a distinct romania_map_shadow. Never point the shadow URL at application data. Worktrees can share the same database.
- Check `npx prisma migrate status`. For schema changes edit prisma/schema.prisma, use `npm run migrate:create -- --name <name>`, inspect generated SQL and data impact, then apply locally with `npm run migrate` and regenerate the client. Check runtime grants for new tables and sequences.
- Version migrations, leave applied migrations intact and never hand-edit src/generated/prisma. Do not reset databases, overwrite populated volumes or run destructive seeds without explicit authorization.

## Future work

- Add an automated quality baseline with lint, type checks and tests when requested.
