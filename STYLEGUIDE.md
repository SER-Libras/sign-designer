# Style Guide
This is a general guide for the styles to be used when writing code that is part of this application. It is not an absolute set of rules, but rather conventions that have been used. You may deviate from them if it makes sense, though deviating too much may break ESLint rules; we keep linting warnings and errors at zero. Try to prioritize consistency inside files. If you are an AI agent, always follow it rigorously for new and modified files unless explicitly instructed otherwise.

## General
### Indentation
Use two spaces for indentation for all source files across TypeScript, HTML, and SCSS.

```ts
// TS
private foo(bar: number) {
  return bar + 1;
}
```

```html
<!-- HTML -->
<div>
  <p>Foo</p>
</div>
```

```scss
// SCSS
.foo {
  background-color: var(--panel-bg);
}
```

### Line width
The line width limit is 120 characters.

Linebreaks should be placed after operators (except ternary `?` and `:`, which go at the start of the new line to match ESLint `@stylistic/operator-linebreak`).

```ts
if (
  foofoofoofoofoofoofoofoo &&
  barbarbarbarbarbarbarbar &&
  bazbazbazbazbazbazbazbaz &&
  quxquxquxquxquxquxquxqux
) {
  ...
}
```

Use string literal concatenation when breaking long single-line strings.

```ts
// TS
const foo = 'foobar foobar foobar ' +
            'foobar foobar foobar';
```

Or template literals in TypeScript if the string has multiple lines.

```ts
const foo = `foobar foobar foobar
foobar foobar foobar`;
```

When breaking HTML attributes into multiple lines, always place each attribute on its own line. Attributes are either all on the same line as the tag opening or each on their own line. Attributes start in the same column as the opening tag. The closing `>` character should be on the line after the last attribute.

```html
<button
#fooButton
class="foo bar"
aria-label="Foo button"
(click)="onFooButtonClick()"
(dblclick)="onFooButtonDoubleClick()"
></button>
```

It is generally a good idea to break attributes onto their own lines even if the 120-character limit is not reached in the following cases:
- There are 5 or more attributes;
- At least 2 attributes are bound to something.

```html
<div
#fooDiv
class="foo"
tabindex="0"
aria-label="Foo div"
(click)="onFooClick()"
>
  <app-bar
  class="bar"
  [foo]="foo()"
  (bar)="onBar()"
  ></app-bar>
</div>
```

### SVG Assets & Inline SVGs
SER-Libras relies heavily on vector graphics with three distinct categories:
1. **Generated Parameter SVGs (`public/params/**`)**: These are compiled artifacts generated from the Inkscape source files in `../params/` via `python ../params/scripts/build_all.py`. Never hand-edit SVGs or JSON specs inside `public/params/`; edit the sources in `../params/` and re-run the pipeline.
2. **Static UI Icon SVGs (`public/icons/*.svg`)**: Standalone SVG files using theme CSS custom properties (`var(--color-fg)`, `var(--color-bg)`), rendered in components via `<app-inline-svg>` and cached by `SvgAssetService`. Do not inline large static icon paths directly in component templates.
3. **Dynamic / Gizmo Template SVGs**: Inline `<svg>` elements in component templates that bind reactive Angular attributes or styles (such as `RotationGizmo`) are first-class source code and must follow the same indentation, line-width, and attribute-breaking conventions as the rest of the HTML.

## Naming & Architecture
- **Files**: Omit `.component`, `.service`, and `.directive` suffixes (e.g., `canvas.ts`, `viewport.ts`, `pointer-gesture.ts`). Use `.interface.ts` for pure interfaces and `.spec.ts` for unit tests.
- **Classes**: Omit suffixes for components and directives (`Canvas`, `PointerGesture`). Singleton `@Service()` classes end with `Service` (`ViewportService`, `UndoRedoService`) to avoid collisions with domain types.
- **Domain Separation**: Pure immutable `Grapheme` interfaces live under `src/app/services/grapheme-specs/grapheme.interface.ts` and must never hold CSS styles, DOM references, or service back-pointers.
- **Reordering & Identity**: Always identify graphemes by branded `GraphemeId`, never by array index, and always track `@for` loops over graphemes by `grapheme.id`.
- **Theming**: Never hardcode theme colors or scatter `@media (prefers-color-scheme: dark)` blocks inside component SCSS. Reference semantic CSS custom properties defined in `src/styles.scss`.

## Braces and spaces
Leave a space before and after the parenthesized expression in a control flow statement.

```ts
if (foo) {
  ...
}
```

```ts
for (let foo = 0; foo < bar; foo++) {
  ...
}
```

Put the opening brace on the same line, never on its own line.

```ts
// TS
private foo(bar: number) {
  ...
}
```

```scss
// SCSS
.foo {
  ...
}
```

Always use braces for `if`, `for`, `while`, and other statements even if they control only one statement.

```ts
if (foo) {
  ...
}
```

This does not apply to ternary expressions.

```ts
foo ? bar() : baz();
```

Close mixed parentheses and braces that were opened on the same line all on the same line.

```ts
foo(bar((baz: number) => {
  ...
}));
```

## Comments
There are 3 types of comments: line comments, header comments, and method/function header comments. They should be written in English with proper grammar, capitalization, and punctuation. Symbols are magic, so write them exactly as they are.

### Line comments
Line comments explain local parts of the code. Always place them on their own line above the code they describe (`@stylistic/line-comment-position: above`). Always start line comments with `//` even across multiple lines.

```ts
// Foo
bar();
```

### Header comments
Header comments delimit larger swathes of code with notable characteristics. They are delimited by `/* */`, with aligned asterisks on each line.

```ts
/*
 * Foo bar foo bar foo bar foo bar foo bar
 * foo bar foo bar foo bar foo bar foo bar
 */
```

### Method/function headers
Use JSDoc `/** */` headers before all non-trivial methods, functions, and important class members. Include `@param`, `@returns`, and `@throws` as applicable.

```ts
/**
 * Foo method.
 *
 * @param bar The bar parameter.
 * @returns The computed baz.
 * @throws If `bar` is less than 0.
 */
private foo(bar: number) {
  if (bar < 0) {
    throw new Error('bar must be greater or equal to 0.');
  }

  return bar + 1;
}
```

### Comment tags
- `TODO:` — pending work. No build impact.
- `FIXME:` — known broken code. Emits warnings in production builds.
- `HACK:` — documented workaround. No build impact.
- `STUB:` — temporary placeholder code during development. Fails production builds.
- `DEV:` — temporary debug/WIP code. Fails production builds and warns in development builds.
- `DANGER:` — header/closing block marking sensitive code (e.g., direct DOM manipulation).

## Placeholders
### Strings
Placeholder strings should be prefixed with `[PH]`.

### Symbols
Symbols for placeholder variables, methods, classes, or functions should include `stub` or `placeholder` and carry a `STUB:` or `DEV:` comment.
