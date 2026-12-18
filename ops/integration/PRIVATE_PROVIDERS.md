# Diezd10 — private provider integration contract

Target runtime: private EasyPanel Gateway (never the Vite frontend or Vercel public environment).

## Required server-only variables
```dotenv
D10_R2_ACCOUNT_ID=
D10_R2_ACCESS_KEY_ID=
D10_R2_SECRET_ACCESS_KEY=
D10_R2_BUCKET_ORIGINALS=d10-media-originals
D10_R2_BUCKET_PROCESSED=d10-media-processed
GROQ_API_KEY=
OPENROUTER_API_KEY=
# Optional fallback; do not provision unless needed:
OPENAI_API_KEY=
```

## Integration requirements
- R2: create a **new** scoped token limited to the two existing D10 buckets, preserving n8n credentials. Use S3-compatible endpoint https://<account-id>.r2.cloudflarestorage.com; keep uploads private. Grant only object permissions required by the workflow. Validate both buckets and round-trip object upload/read/delete with a disposable test object.
- Groq: use for audio transcription only when the selected model and endpoint support the file size and format. Keep provider calls server-side.
- OpenRouter: use for content extraction and structuring; configure explicit model IDs and timeouts on the server.
- OpenAI: optional fallback, disabled by default until a use case and budget are approved.
- Never return secrets, access keys, or presigned URLs with excessive expiration through public health endpoints.
- Use bounded retries, request timeouts, per-provider error handling and logs with redacted headers.
- Validate all four providers in a grouped integration test, without blocking unrelated MVP development.

## Current status
This is a configuration contract, **not** proof of deployed credentials or successful provider connectivity. EasyPanel configuration and live tests are still required.
