import { describe, it, expect } from "vitest";

import { sanitizarMarkdown } from "../../src/modules/clinical/domain/sanitizar-markdown";

describe("sanitizarMarkdown", () => {
  it("remove tags <script>", () => {
    expect(sanitizarMarkdown("ok <script>alert(1)</script> ok")).toBe("ok  ok");
  });

  it("remove tags <iframe>", () => {
    expect(sanitizarMarkdown("<iframe src=x></iframe>texto")).toBe("texto");
  });

  it("remove javascript: em href", () => {
    expect(sanitizarMarkdown("[clique](javascript:alert(1))")).toBe("[clique]()");
  });

  it("remove javascript: em src", () => {
    expect(sanitizarMarkdown('<img src="javascript:evil">')).toBe('<img src="">');
  });

  it("preserva markdown normal", () => {
    expect(sanitizarMarkdown("# Título\n**negrito** e *itálico*")).toBe(
      "# Título\n**negrito** e *itálico*",
    );
  });
});
