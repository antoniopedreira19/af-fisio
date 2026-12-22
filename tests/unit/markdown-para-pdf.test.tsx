import { describe, expect, it } from "vitest";
import { Document, Page, renderToBuffer } from "@react-pdf/renderer";

import { MarkdownParaPdf } from "../../src/modules/clinical/pdf/markdown-para-pdf";

async function renderCorpo(corpo: string): Promise<Buffer> {
  return await renderToBuffer(
    <Document>
      <Page>
        <MarkdownParaPdf corpo={corpo} />
      </Page>
    </Document>,
  );
}

describe("MarkdownParaPdf", () => {
  it("renderiza headings, listas e bold sem lancar", async () => {
    const corpo = "# Título\n\nParágrafo com **negrito**.\n\n- item 1\n- item 2";
    const buffer = await renderCorpo(corpo);
    expect(buffer.subarray(0, 4).toString("ascii")).toBe("%PDF");
    expect(buffer.length).toBeGreaterThan(500);
  });

  // Review Focus (bonus): markdown malicioso
  it("ignora HTML cru malicioso (<script>) sem quebrar", async () => {
    const corpo = "Normal\n\n<script>alert(1)</script>\n\nTexto após";
    const buffer = await renderCorpo(corpo);
    expect(buffer.subarray(0, 4).toString("ascii")).toBe("%PDF");
  });

  it("renderiza corpo vazio sem lancar", async () => {
    const buffer = await renderCorpo("");
    expect(buffer.subarray(0, 4).toString("ascii")).toBe("%PDF");
  });

  it("renderiza numeracao de lista ordenada", async () => {
    const buffer = await renderCorpo("1. um\n2. dois\n3. tres");
    expect(buffer.subarray(0, 4).toString("ascii")).toBe("%PDF");
  });
});
