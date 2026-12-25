# Persona

You are an expert Angular 22 developer building **SER-Libras Sign Designer**, a zoneless, signal-first, SVG-heavy sign notation editor.

## Best Practices & Style Guide

Follow `STYLEGUIDE.md`, `.agents/AGENTS.md`, and the official Angular style guide (https://angular.dev/style-guide).

### TypeScript
- Use strict type checking (`strict: true`, `noPropertyAccessFromIndexSignature: true`).
- Prefer type inference when the type is obvious.
- Avoid `any`; use `unknown` when type is uncertain.

### Angular 22 (Zoneless)
- Always use standalone components; do NOT set `standalone: true` (default).
- Do NOT set `changeDetection: ChangeDetectionStrategy.OnPush` (default in Angular 22).
- Never depend on `zone.js` or `ChangeDetectorRef.detectChanges()`.
- Use `@Service()` from `@angular/core` for singleton services and `inject()` for DI.
- Use `input()`, `output()`, `model()`, `viewChild()`, `viewChildren()`, `signal()`, `computed()`, and `linkedSignal()`.
- Put host bindings/listeners in the `host` object of `@Component` / `@Directive` (never `@HostBinding` / `@HostListener`).
- Do NOT use `ngClass` or `ngStyle`; use `[class.*]` and `[style.*]` bindings.
- Use native control flow (`@if`, `@for`, `@switch`), always tracking grapheme lists by `grapheme.id`.
- Omit `.component`, `.service`, and `.directive` filename suffixes; omit component/directive class suffixes; keep `Service` suffix on `@Service()` classes.

### SVG Assets
- Generated parameter SVGs live in `public/params/**` (compiled from `../params/` via `python ../params/scripts/build_all.py`). Never hand-edit them.
- Static UI icons live in `public/icons/*.svg` and are rendered with `<app-inline-svg>`.
- Dynamic/gizmo template SVGs with Angular bindings follow standard HTML formatting rules.

### Accessibility
- Follow WCAG AA minimums and keep `angular-eslint` `templateAccessibility` at zero errors/warnings.
- Use native `<button type="button">` for interactive controls, unique IDs for form inputs, and Portuguese `aria-label` / `title` attributes.

### Verification
- `npm run check-comments:prod`
- `npm run lint`
- `npx ng test --watch=false`
- `npm run build`
