# Target-Model & Runtime Binding Protocol

Load when the request or accessible workspace config names a target vendor, model, API surface, or runtime optimization feature. This file is the **fast-moving runtime binding layer**: model conventions, template syntaxes, and API primitives evolve every release, so update or replace this file as platforms change while keeping `SKILL.md` timeless.

## 1. Runtime Target Resolution

1. **Identify the exact execution surface**: Capture vendor, model ID or family, and API surface (for example, chat vs. responses API, structured outputs, strict tool schemas, system/developer instruction roles, native reasoning/effort controls, and caching support) from the request or accessible workspace config.
2. **Consult primary vendor documentation at run time** (when web access exists):
   - Search the target vendor's own primary documentation domain for its current prompting guide, model-specific page, and migration guide (when upgrading between generations).
   - Verify that the page actually covers the named target model; guides frequently lag new releases.

## 2. Platform-Before-Prose & Anti-Crutch Calibration

- **Offload contract enforcement to native API controls**: Use Structured Outputs / JSON Schema, strict tool definitions, dedicated system/developer roles, and native reasoning/effort parameters before adding prose reminders. When a target runtime lacks a native feature, pair the prompt with an explicit external validation and bounded repair fallback.
- **Strip obsolete crutches**: Align style to documented target behavior — omit scripted step-by-step chain-of-thought or visible reasoning sections when the model reasons internally (unless an explicit audit trail is required), and replace emphatic phrasing or rigid choreography with direct outcome and boundary contracts.
- **Isolate model-specific patches**: If a named model requires a documented workaround, place it on its own labeled `COMP` line with the model ID and date rather than embedding it inside owner `SPEC`.

## 3. Conditional Runtime Conventions

- **Template slots**: Match the host's slot syntax (for example `{{variable}}`) for runtime-injected or genuinely unknown values; keep known one-off values concrete.
- **Prefix caching**: Placing stable rules, schemas, and examples before dynamic inputs can improve cache reuse *only* when the runtime supports prefix caching and prefixes repeat across calls. Never claim cache or latency gains without measurements, and do not add cache-driven architecture when the runtime does not support caching.

## 4. Provenance & Honest Fallback

- **Record verified assumptions**: State the target vendor, model, API assumptions, primary documentation URLs consulted, and date read.
- **No-web or missing-guide fallback**: Write clean, model-agnostic contracts, explicitly state that no primary guide was verified at run time, and label any model-specific adjustment as training knowledge that may be stale.
