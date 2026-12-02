# Target-Model Guidance

Load when the request or environment names a target vendor or model. Model behavior changes with every release, so this file records where to look and how to apply it; the vendor's current docs supply the behavior.

## Lookup

1. Fetch the vendor's current guide at run time:
   - Anthropic (Claude): https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices. It links a page per model (for example, "Prompting Claude Opus 5.5"); open the one for the target model.
   - OpenAI reasoning models: https://developers.openai.com/api/docs/guides/reasoning-best-practices. Appending `.md` to the URL returns plain text.
   - OpenAI GPT models: https://developers.openai.com/api/docs/guides/prompt-engineering
   - Google (Gemini): https://ai.google.dev/gemini-api/docs/prompting-strategies. On 2026-12-01 it redirected to aistudio.google.com and returned no text to a plain fetch; use search when that happens.
   - When the prompt moves between model generations, also read the vendor's migration guide.
2. When a URL fails or renders empty, search for "<vendor> <model> prompting guide" and prefer results on the vendor's own domain.
3. Check that the page covers the target model. Guides lag releases; on 2026-12-01 the OpenAI reasoning guide still named o3 and o4-mini as its examples.
4. Apply what the guide documents for that model: API features that replace prompt text (structured outputs, tool definitions, message roles, effort or thinking settings) and the recommended prompting style.
5. Record in the deliverable's assumptions: vendor, model, URLs used, and date read.
6. Without web access or a usable guide, write model-agnostic contracts, say so, and label any model-specific advice as training knowledge that may be stale.

## Dated Example of Documented Behavior

Read 2026-12-01. These show the kind of guidance to look up; fetch fresh copies before relying on them.

- OpenAI's reasoning guide says these models "perform best with straightforward prompts", that prompting them to "think step by step" or "explain your reasoning" is unnecessary because they reason internally, and that reasoning models take developer messages in place of system messages. For an o-series target, drop rigid step-by-step scripts and required reasoning sections, and state constraints and success criteria plainly.
- Anthropic's guide says Claude Opus 4.5 and Claude Opus 4.6 are more responsive to the system prompt than earlier models, so prompts written to fight under-triggering "might now overtrigger". It recommends replacing "CRITICAL: You MUST use this tool when..." with "Use this tool when...".
