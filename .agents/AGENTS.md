# [PH] SER-Libras Sign Designer

This is a modern Angular 22 zoneless application. Always follow the best practices documented in the installed skills, `llms-full.txt`, and available MCP tools. Do not write legacy Angular patterns (`NgModule`, `zone.js`, `standalone: true`, explicit `OnPush`, `@Input()`/`@Output()`, `@HostListener`, `ngClass`, `ngStyle`, constructor DI, or `ChangeDetectorRef.detectChanges()`).

## Angular & Architecture Conventions
- Use `@Service()` from `@angular/core` for singleton services and `inject()` for dependency injection.
- `standalone` and `ChangeDetectionStrategy.OnPush` are defaults in Angular 22; omit both from decorators.
- Use signals (`signal`, `computed`, `linkedSignal`, `effect`), `input()`, `output()`, `model()`, `viewChild()`, and `viewChildren()`.
- Keep domain `Grapheme` types pure and immutable (no CSS/DOM fields). Identify and track graphemes exclusively by branded `GraphemeId`.
- Never reintroduce `renderGrapheme()` / `renderAllGraphemes()`; derive all canvas/overlay/toolbar positions reactively with `computed()`.
- Keep all UI theme colors in `src/styles.scss` CSS custom properties managed by `ThemeService`.
- Asset pipeline: generated parameter SVGs and JSON specs live in `public/params/` and are produced by `python ../params/scripts/build_all.py`. Do not hand-edit `public/params/`.

## Style

Always follow `STYLEGUIDE.md`.

Do not try to break lines on your own to make them fit the 120-character line width limit. When breaking lines due to the line width limit rather than for other reasons, write long unbroken lines then pass them into the `analyze_line_lengths` MCP tool in the `line-checker` server to determine if you have to break them. If that tool is unavailable, write clear code and verify line lengths with `npm run lint`.

## Linting & Checks
- Lint files with `npm run lint` (`ng lint`). Keep errors and warnings at zero.
- Check forbidden comment tags (`STUB:`, `DEV:`, `FIXME:`) with `npm run check-comments:prod`.

## Testing
- Run unit tests once with `npx ng test --watch=false` (Vitest + jsdom).

## Build
- Build and prerender with `npm run build`.
