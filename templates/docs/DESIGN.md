# DESIGN.md — {{PROJECT_NAME}}

Constitutional UI/UX specification for `prototype/` and `frontend/`.

## 1. Visual & Layout Principles

- **Framework:** React + Vite + TypeScript + Tailwind CSS v4 (`@tailwindcss/vite`, `@import "tailwindcss"`) for `fullstack` and Webview `desktop` shells (or native toolkit conventions from `docs/tech-stack.md` for Flutter / Qt / Iced)
- **Layout:** Shared `AppLayout` (header + optional sidebar), responsive desktop-first
- **Clarity:** High contrast, consistent spacing scale, no unstyled fallback HTML

## 2. Required UI States

Every data-driven page/component MUST implement:
- **Loading state** (skeleton or spinner)
- **Empty state** (clear message + primary CTA)
- **Error state** (actionable retry, never silent failure)

## 3. Accessibility & Navigation

- Semantic landmarks (`<main>`, `<nav>`, `<header>`) and `<h1..h3>` hierarchy
- Every route from `docs/pages-spec.md` reachable via navigation
- Keyboard-accessible forms and primary actions
