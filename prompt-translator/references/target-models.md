# Target-Model & Runtime Binding Protocol

Load when the request or environment names a target vendor, model, API surface, or runtime optimization feature. This file is the **fast-moving runtime binding layer**: model conventions, template syntaxes, and API capabilities evolve with every release, so update or replace this file as platforms change while keeping `SKILL.md` timeless.

## Lookup Protocol

1. **Identify the exact target**: Capture vendor, model ID or family, and API surface (for example, chat vs. responses API, structured outputs, tool calling, or native reasoning controls) from the request or accessible config.
2. **Consult primary vendor documentation at run time** (when web access exists):
   - Search the target vendor's own primary documentation domain for its current prompting guide, model-specific prompting page, and migration guide (when upgrading between generations).
   - Verify that the page actually covers the named target model; guides frequently lag new releases.
3. **Apply platform controls before prose**:
   - Offload format and contract enforcement to native API capabilities whenever available (JSON Schema structured outputs, strict tool schemas, dedicated system/developer instruction roles, thinking/effort parameters) instead of relying on prose reminders.
   - Align prompting style to the model's documented behavior: drop scripted step-by-step chain-of-thought or visible reasoning sections for models that reason internally unless the user explicitly requires an audit trail, and avoid aggressive emphasis phrasing for highly instruction-responsive models.
4. **Runtime conventions (conditional, not universal)**:
   - **Template slots**: Match the host's slot syntax (for example `{{variable}}`) for runtime-injected or genuinely unknown values; keep known one-off values concrete.
   - **Prefix caching**: Placing stable rules, schemas, and examples before dynamic `{{context}}` and `{{user_input}}` can improve cache reuse *only* when the runtime supports prefix caching and prefixes repeat across calls. Never claim cache or latency gains without measurements, and do not add cache-driven architecture when the runtime does not support caching.
5. **Record provenance in assumptions**: State the target vendor, model, API assumptions, primary documentation URLs consulted, and date read.
6. **No-web or missing-guide fallback**: Write clean, model-agnostic contracts, state that no primary guide was verified at run time, and label any model-specific adjustment as training knowledge that may be stale.
