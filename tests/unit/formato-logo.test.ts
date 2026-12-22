import { describe, expect, it } from "vitest";

import { formatoDoPath } from "../../src/modules/clinic-config/server/carregar-logo-clinica";

describe("formatoDoPath", () => {
  it("detecta png", () => {
    expect(formatoDoPath("clinica/logo.png")).toBe("png");
  });

  it("detecta jpg e jpeg", () => {
    expect(formatoDoPath("clinica/logo.jpg")).toBe("jpg");
    expect(formatoDoPath("clinica/logo.jpeg")).toBe("jpg");
  });

  it("detecta webp", () => {
    expect(formatoDoPath("clinica/logo.webp")).toBe("webp");
  });

  it("case-insensitive", () => {
    expect(formatoDoPath("Clinica/Logo.PNG")).toBe("png");
    expect(formatoDoPath("clinica/logo.JPEG")).toBe("jpg");
  });

  it("retorna null para extensao desconhecida", () => {
    expect(formatoDoPath("clinica/logo.gif")).toBeNull();
    expect(formatoDoPath("clinica/logo")).toBeNull();
    expect(formatoDoPath("")).toBeNull();
  });

  it("retorna null para caminho sem extensao", () => {
    expect(formatoDoPath("clinica/logo.svg")).toBeNull();
  });
});
