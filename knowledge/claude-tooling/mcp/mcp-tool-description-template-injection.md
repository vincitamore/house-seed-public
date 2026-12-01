---
type: knowledge
created: '2026-02-01'
updated: '2026-02-01'
tags:
  - mcp
  - pattern
  - template
  - claude-code
title: MCP Tool Description Template Injection
---
# MCP Tool Description Template Injection

# MCP Tool Description Template Injection

## Pattern

MCP tool descriptions are surfaced to Claude when the tool is available. This makes them an effective place to inject guidance that should be followed whenever the tool is used.

## Implementation

Define guidance as a constant and append to tool descriptions:

```typescript
const BLOG_TEMPLATE_GUIDANCE = `
IMPORTANT: Before creating blog content, check knowledge/writing/ for applicable templates:
- group-chat-summary-blog-format.md - For GC summaries
- warm-scholarly-voice.md - General tone
`;

// In tool definition:
{
  name: 'blog_create',
  description: `Create a new blog post.${BLOG_TEMPLATE_GUIDANCE}${TUI_MARKDOWN_REFERENCE}`,
  // ...
}
```

## Use Cases

- **Template enforcement**: Point Claude to templates for specific content types
- **Syntax reference**: Embed markdown/syntax guides (like TUI_MARKDOWN_REFERENCE)
- **Workflow reminders**: "Check X before doing Y"
- **Guardrails**: "Never do X with this tool"

## Benefits

- Guidance is context-specific (only shown when tool is relevant)
- No need to remember to check docs - it's in the tool description
- Compounds with tool specialization (different guidance per tool)

## Considerations

- Keep descriptions reasonable length - very long descriptions may be truncated
- Use constants to avoid repetition and enable reuse
- Critical guidance should be early in the description

## Example: amore-build MCP

The `blog_create` tool now includes:
1. `BLOG_TEMPLATE_GUIDANCE` - Points to writing templates in materia
2. `TUI_MARKDOWN_REFERENCE` - TUI markdown syntax guide

This ensures Claude checks templates before creating blog content.

## Related




