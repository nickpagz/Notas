# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The owner (Nick) publishing personal notes, and readers who arrive at a single note or the latest one and browse the rest through the sidebar, the way you flip through a notebook.

## Product Purpose

Notas is a WordPress block theme for a personal notes blog. It presents posts as notes in a two-pane, notes-app interface so short writing reads quickly and the whole archive stays one click away.

## Positioning

A blog that behaves like a notes app instead of a magazine: there is no homepage feed or hero. The latest note is open, every other note sits in a date-grouped list beside it, and moving between them doesn't reload the page.

## Operating Context

- Readers land on the index (newest-modified note open) or directly on a single note from a shared link.
- Desktop: a scrollable sidebar list and a scrollable reading pane side by side. Mobile: the list and the note are two screens with a slide transition and a "← Notes" back link.
- Posts are sorted by modified date and grouped into Today / Yesterday / Previous 7 Days / Previous 30 Days / Older.

## Capabilities and Constraints

- Pure block theme (WP 6.9+, theme.json v3) plus `functions.php` for AJAX search/infinite scroll, a parent-post meta field, and asset enqueueing.
- Sidebar list markup is rendered by PHP (`notas_search_posts_ajax`) with inline styles; AJAX post navigation swaps the reading pane.
- Light and dark style variations (`styles/light.json`, `styles/dark.json`) must both exist for any visual direction.
- Must keep: the sidebar + reading pane layout, date grouping, live search, AJAX navigation, and the mobile slide behavior.
- Web fonts are allowed.

## Brand Commitments

- Name: Notas. The Apple Notes model is the reference for layout and UX, not a visual identity to copy exactly.

## Evidence on Hand

- Real content is the owner's posts in the local Studio site (`/Users/nickp/Studio/notes`). No logos or brand assets exist.

## Product Principles

1. The note is the page: the reading pane gets the space and the attention.
2. The archive is always within reach: the list is navigation, never decoration.
3. Fast to scan, calm to read.
4. Familiar notes-app behavior; distinct notes-app identity.
