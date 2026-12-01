#!/usr/bin/env python3
"""
Generate tag index pages from frontmatter tags.

Follows the 1→7 pattern: frontmatter tags are the single source of truth,
tag pages are derived/computed state for graph connectivity on Publish.

Run before publishing: python scripts/generate-tag-pages.py
"""

import argparse
import os
import re
import subprocess
import sys
import yaml
from pathlib import Path
from collections import defaultdict
from datetime import date

# Configuration
VAULT_ROOT = Path(__file__).parent.parent
TAGS_DIR = VAULT_ROOT / "tags"
EXCLUDED_DIRS = {".obsidian", "node_modules", ".git", "tags", ".claude", "forge", "projects", "archive", "scratchpad", "x"}  # Match Vitrum's index scope — only generate tags for documents visible in the graph

# Tag display names and descriptions (optional enhancement)
TAG_METADATA = {
    "sovereignty": {"symbol": "⊕", "desc": "Systems carry their own context; no external authority dependencies"},
    "overcomer": {"symbol": "∞→0", "desc": "The infinite placed at the humble point"},
    "irreducibility": {"symbol": "Σ→1", "desc": "Compress to the generative minimum"},
    "theology": {"symbol": "†", "desc": "Biblical and theological patterns"},
    "devops": {"symbol": "⚙", "desc": "Deployment, infrastructure, operations"},
    "flutter": {"symbol": "📱", "desc": "Flutter/Dart mobile development"},
    "web3": {"symbol": "⛓", "desc": "Ethereum, blockchain, decentralized systems"},
    "obsidian": {"symbol": "💎", "desc": "Obsidian configuration and workflows"},
    "claude-code": {"symbol": "🤖", "desc": "Claude Code tooling and patterns"},
    "latex": {"symbol": "📄", "desc": "LaTeX typesetting and documents"},
    "hooks": {"symbol": "🪝", "desc": "Claude Code hooks system"},
    "tooling": {"symbol": "🔧", "desc": "Development tools and utilities"},
    "local-first": {"symbol": "⊕", "desc": "Offline-capable, data sovereign applications"},
    "architecture": {"symbol": "≡", "desc": "System design and structure"},
    "patterns": {"symbol": "◇", "desc": "Reusable design patterns"},
}


def extract_frontmatter(filepath: Path) -> dict:
    """Extract YAML frontmatter from a markdown file."""
    try:
        content = filepath.read_text(encoding="utf-8")
        if not content.startswith("---"):
            return {}

        end_match = re.search(r"\n---\s*\n", content[3:])
        if not end_match:
            return {}

        yaml_content = content[3:end_match.start() + 3]
        return yaml.safe_load(yaml_content) or {}
    except Exception:
        return {}


def get_tags_from_frontmatter(frontmatter: dict) -> list[str]:
    """Extract tags from frontmatter, handling various formats."""
    tags = frontmatter.get("tags", [])

    if isinstance(tags, str):
        # Handle comma-separated or space-separated
        tags = [t.strip() for t in re.split(r"[,\s]+", tags) if t.strip()]
    elif isinstance(tags, list):
        tags = [str(t).strip() for t in tags if t]
    else:
        tags = []

    # Normalize: remove # prefix if present, lowercase
    return [t.lstrip("#").lower() for t in tags if t]


def scan_vault() -> dict[str, list[dict]]:
    """Scan vault and build tag -> documents mapping."""
    tag_docs = defaultdict(list)

    for root, dirs, files in os.walk(VAULT_ROOT):
        # Skip excluded directories
        dirs[:] = [d for d in dirs if d not in EXCLUDED_DIRS]

        for filename in files:
            if not filename.endswith(".md"):
                continue

            filepath = Path(root) / filename
            rel_path = filepath.relative_to(VAULT_ROOT)

            # Skip certain files
            if rel_path.name in ("CLAUDE.md", "DESKTOP-TAXONOMY.md"):
                continue

            frontmatter = extract_frontmatter(filepath)
            tags = get_tags_from_frontmatter(frontmatter)

            if tags:
                doc_info = {
                    "path": rel_path,
                    "name": filepath.stem,
                    "type": frontmatter.get("type", "unknown"),
                    "title": extract_title(filepath) or filepath.stem,
                }

                for tag in tags:
                    tag_docs[tag].append(doc_info)

    return tag_docs


def extract_title(filepath: Path) -> str | None:
    """Extract first H1 heading as title."""
    try:
        content = filepath.read_text(encoding="utf-8")
        match = re.search(r"^#\s+(.+)$", content, re.MULTILINE)
        return match.group(1).strip() if match else None
    except Exception:
        return None


def generate_tag_page(tag: str, docs: list[dict]) -> str:
    """Generate markdown content for a tag index page."""
    meta = TAG_METADATA.get(tag, {})
    symbol = meta.get("symbol", "#")
    desc = meta.get("desc", f"Documents tagged with #{tag}")

    # Sort docs by type, then name
    type_order = {"knowledge": 0, "project": 1, "task": 2, "inbox": 3, "unknown": 9}
    docs_sorted = sorted(docs, key=lambda d: (type_order.get(d["type"], 5), d["name"]))

    # Group by type
    by_type = defaultdict(list)
    for doc in docs_sorted:
        by_type[doc["type"]].append(doc)

    lines = [
        "---",
        "type: tag-index",
        f"tag: {tag}",
        f"generated: {date.today().isoformat()}",
        "publish: true",
        "---",
        "",
        f"# {symbol} {tag.replace('-', ' ').title()}",
        "",
        f"*{desc}*",
        "",
        f"**{len(docs)} documents** with this tag.",
        "",
    ]

    # Add sections by type (iterate all found types, not just hardcoded list)
    type_labels = {
        "knowledge": "Knowledge",
        "project": "Projects",
        "task": "Tasks",
        "inbox": "Inbox",
        "reminder": "Reminders",
        "unknown": "Other",
    }

    # Preferred order, then any remaining types alphabetically
    preferred_order = ["knowledge", "project", "task", "inbox", "reminder"]
    ordered_types = [t for t in preferred_order if t in by_type]
    ordered_types += sorted(t for t in by_type if t not in preferred_order)

    for doc_type in ordered_types:
        type_docs = by_type[doc_type]
        if type_docs:
            lines.append(f"## {type_labels.get(doc_type, doc_type.title())}")
            lines.append("")
            for doc in type_docs:
                # Use the filename without extension for the wikilink
                link_name = doc["path"].stem
                lines.append(f"- [[{link_name}]]")
            lines.append("")

    # NOTE 2026-05-06: removed trailing footer line that included
    # `Last updated: <today>`. The daily-rotating date caused every tag
    # page to "change" on every run — fooling the content-equality check
    # below and producing ~1500-file no-op regen commits. The frontmatter
    # `generated:` field already records the date authoritatively.
    # See inbox/investigations/auto-commit-vs-bulk-regen-pipelines-context-overflow.md

    return "\n".join(lines)


def commit_tag_changes(generated: int, orphans_removed: int) -> bool:
    """
    Stage and commit any changes under tags/ with a deterministic subject.

    Why this exists: a full regen produces hundreds-to-thousands of file
    changes in seconds, which overflows Mercury's auto-commit categorizer
    (gemma n_ctx 8192 vs ~30k tokens of stat header). Letting the
    pipeline own its own commit fixes the architectural mismatch — the
    pipeline knows exactly what it did and can write the perfect subject
    in one line. See inbox/investigations/auto-commit-vs-bulk-regen-pipelines-context-overflow.md
    (option 1 — implemented 2026-05-06).

    Returns True if a commit was created, False on noop or error.
    """
    try:
        status = subprocess.run(
            ["git", "status", "--porcelain", "--", "tags/"],
            cwd=VAULT_ROOT,
            capture_output=True,
            text=True,
            timeout=30,
        )
    except (OSError, subprocess.TimeoutExpired) as e:
        print(f"  [commit] git status failed: {e}", file=sys.stderr)
        return False

    if status.returncode != 0:
        print(f"  [commit] git status returned {status.returncode}: {status.stderr.strip()}", file=sys.stderr)
        return False

    if not status.stdout.strip():
        print("  [commit] no tag changes to commit (clean).")
        return False

    file_count = len(status.stdout.strip().splitlines())

    add = subprocess.run(
        ["git", "add", "--", "tags/"],
        cwd=VAULT_ROOT,
        capture_output=True,
        text=True,
        timeout=60,
    )
    if add.returncode != 0:
        print(f"  [commit] git add failed: {add.stderr.strip()}", file=sys.stderr)
        return False

    # Compose subject from what actually changed.
    parts = []
    if generated:
        parts.append(f"refresh {generated} pages")
    if orphans_removed:
        parts.append(f"prune {orphans_removed} orphans")
    if not parts:
        # Fallback if counters and porcelain disagree (shouldn't happen).
        parts.append(f"refresh {file_count} files")
    subject = f"tag-page-regen: {', '.join(parts)}"

    commit = subprocess.run(
        ["git", "commit", "-m", subject, "--", "tags/"],
        cwd=VAULT_ROOT,
        capture_output=True,
        text=True,
        timeout=120,
    )
    if commit.returncode != 0:
        print(f"  [commit] git commit failed: {commit.stderr.strip()}", file=sys.stderr)
        return False

    print(f"  [commit] {subject} ({file_count} files)")
    return True


def main():
    """Main entry point."""
    parser = argparse.ArgumentParser(description="Generate tag index pages from frontmatter tags.")
    parser.add_argument(
        "--commit",
        action="store_true",
        help="After regeneration, automatically `git add tags/ && git commit` with a deterministic subject. "
             "Used by Mercury's tag-page-regen dream action to bypass the auto-commit categorizer's "
             "context-overflow on bulk regens. Default off so interactive operator runs don't surprise-commit.",
    )
    args = parser.parse_args()

    print(f"Scanning vault: {VAULT_ROOT}")

    # Ensure tags directory exists
    TAGS_DIR.mkdir(exist_ok=True)

    # Scan vault for tags
    tag_docs = scan_vault()

    if not tag_docs:
        print("No tags found in vault.")
        return

    print(f"Found {len(tag_docs)} unique tags across {sum(len(docs) for docs in tag_docs.values())} tag usages")

    # Generate tag pages
    generated = 0
    for tag, docs in sorted(tag_docs.items()):
        tag_file = TAGS_DIR / f"{tag}.md"
        content = generate_tag_page(tag, docs)

        # Only write if content changed
        if tag_file.exists():
            existing = tag_file.read_text(encoding="utf-8")
            # Compare without the generated date line
            if existing.split("\n")[5:] == content.split("\n")[5:]:
                continue

        tag_file.write_text(content, encoding="utf-8")
        generated += 1
        print(f"  Generated: tags/{tag}.md ({len(docs)} docs)")

    # Clean up orphaned tag pages (tags no longer used)
    orphans_removed = 0
    for tag_file in TAGS_DIR.glob("*.md"):
        tag_name = tag_file.stem
        if tag_name not in tag_docs:
            tag_file.unlink()
            orphans_removed += 1
            print(f"  Removed orphan: tags/{tag_name}.md")

    print(f"\nDone. Generated/updated {generated} tag pages, removed {orphans_removed} orphan(s).")
    print(f"Tag pages are in: {TAGS_DIR}")

    if args.commit:
        commit_tag_changes(generated=generated, orphans_removed=orphans_removed)


if __name__ == "__main__":
    main()
