# Private preview deployment checklist
Do not enable production flags, send WhatsApp messages, charge Stripe live accounts, or activate knowledge automatically. Keep main untouched until the frontend deployment and grouped validation are agreed.

## Database
- Private scope and queue installed; storage capacity is scoped to the verified personal test workspace, separately from the Business test organization. The 300 MB allocation is not a plan-wide setting.
- Gateway RAG preference reads are scoped to enabled operators. Worker reservation and compression reads are scoped to preview jobs.
- Service-only metered queue RPC atomically creates work and calls the existing reserve_usage, including global free budget. Worker may consume only its running job's existing reservation; no release permission. Draft writes are tied to an active personal job, its reserved usage, and exact output identifiers. No update/delete/publish permissions. SQL function is documented in APPLIED-metered-enqueue.sql.
- Source candidates exist only as drafts, pending rights/knowledge consent and editorial review. No embeddings or active documents generated.

- Meta and Stripe test inbox RPCs installed and verified as SECURITY INVOKER, executable only by service_role (not anon/authenticated). No provider events sent or received; dedicated preview event namespaces prevent live reconciliation.

## Deployment order
1. Deploy the review branch to Vercel Preview. Keep private flags disabled. Check commit status and build.
2. Deploy EasyPanel private Gateway/PUB-02 (not Vercel for binary uploads) and Worker using the same review commit. Use root build context and Dockerfile.integration; Gateway uses its default command, Worker uses node --import tsx ops/integration/run-worker.ts and D10_INTEGRATION_WORKER_POLL=1. Keep all feature flags off at deployment. Both database connection URLs must use sslmode=verify-full. Keep FFmpeg internal and use existing authenticated bridge.
3. Run node --import tsx ops/integration/check-readiness.ts in each service to report missing env names without secrets or network calls; then confirm role access and private routes in the actual host. PUB-02 and Publish share private storage serialization and account for outstanding output capacity; scoped personal draft insert policies have been installed. Before enabling either, confirm the new commit is deployed on the actual Gateway and Worker with secure credentials. Speech can generate an editable creative draft without a place or editorial facts. Leave D10_SPEECH_FACTS_PREVIEW unset until its separate read permissions are authorized and verified; enrichment is optional. The existing metered draft/organization guards remain in force. Verify only the authorized personal organization can consume. No synthetic jobs against real providers at this stage.
4. Admin: existing WF26 must be published with only authenticated editorial invoker and real Exa credential; no public forms or auto-publishing.
5. KNOW-01/02/03: confirm adapted inputs, one authorized invoker, rights and consent on a concrete source. Activate only after editorial approval; lexical RAG has no provider cost.
6. Meta: register HTTPS test callback, configure original-body signature and test identifiers; no outbound messages or change to real number. Stripe: use test credentials, actual matching test price map, webhook test endpoint and subscription reconciliation before paid plans. Test events are stored as processed preview receipts only; no entitlement changes or delivery.
7. Deploy AI Studio frontend after reviewing integration branch changes and production gates. Run grouped functional testing only after these prerequisites.

A successful build or hosted preview is not evidence that workflows/credentials/real data are connected.

### Publish: borradores de texto incluidos
La cola privada admite descripción, hashtags y CTA opcionales por variante procesada, también en español para Free/personal_free. Se incluyen en la reserva de `processed_pieces`, no habilitan `commercial_assistant` ni voz, branding, publicación o permisos adicionales. El worker exige el original autorizado, la reserva exacta, el ámbito privado, la transcripción acotada y el journal duradero; devuelve texto de revisión únicamente en el resultado privado del trabajo. Los trabajos anteriores sin `commercial` conservan su comportamiento. Requiere Gateway y Worker actualizados al mismo commit y `D10_PUBLISH_QUEUE_PREVIEW=1`, además de las condiciones ya documentadas. No confundir pruebas de proveedor simulado con validación de EasyPanel.
