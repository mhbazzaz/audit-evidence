# Engineering decisions

These decisions describe the current implementation. See [architecture](ARCHITECTURE.md) for entry points and [roadmap](ENTERPRISE_ROADMAP.md) for future requirements.

| Decision | Reason and consequence |
| --- | --- |
| D1. Modular NestJS application | HTTP, workers and scheduled work share domain services and Prisma transactions. Adding API replicas also adds schedulers. Test coordination before scaling out. |
| D2. PostgreSQL for business state | Store review decisions, versions, event rows and embeddings together. Preserve object bytes separately. Rebuild search projections from retained chunks. |
| D3. Keycloak identity and application access | Resolve an active local user by subject. Apply role grants and record scope on the server. Directory changes alone do not assign application roles. |
| D4. Provider boundaries | Storage, OCR, embeddings, text generation and workflow execution have infrastructure-specific implementations. Verify actual provider capabilities before enforcing retention or relying on remote execution. |
| D5. Local workflow state | Local execution is the default. Evidence uses outbox events and the selected engine. A designer definition has its own engine. A local decision can exist without a remote start. |
| D6. Grounded AI | Retrieve authorized text and return citations. An unavailable model or insufficient source material should be visible to the user. A reviewer remains responsible for the decision. |
| D7. Transparent readiness | Divide active controls with current approved evidence by active controls. An empty denominator yields null. Report open findings separately. |
| D8. Retained review history | Evidence and documents support soft deletion. Pin versions on submission. A purge requires explicit policy and eligibility checks. Holds and associated records can prevent deletion. |
| D9. Test-only authentication | The JWT guard permits test tokens in test mode outside production. Keep shared deployments on Keycloak. |
| D10. In-app delivery | In-app notifications and outbox delivery work without a separate automation product. Investigate failed delivery before replaying a side effect. |
| D11. Repeatable demo setup | Apply migrations before seeding. A default start skips seeding when any organization exists. Explicit seeding runs transactionally and preserves existing role assignments. |
| D12. Search and browse | Ranked search is bounded. An empty query pages through scoped PostgreSQL chunks so clearing a failed search restores the full accessible list. |
