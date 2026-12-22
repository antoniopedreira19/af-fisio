import { StyleSheet } from "@react-pdf/renderer";

export const CORES = {
  textoPrimario: "#111827",
  textoSecundario: "#4b5563",
  textoFraco: "#9ca3af",
  divisoria: "#e5e7eb",
  marca: "#0f766e",
  fundoSutil: "#f9fafb",
  marcaDagua: "#d1d5db",
};

export const estilos = StyleSheet.create({
  pagina: {
    paddingTop: 100,
    paddingBottom: 72,
    paddingHorizontal: 40,
    fontFamily: "Helvetica",
    fontSize: 10,
    color: CORES.textoPrimario,
    lineHeight: 1.45,
  },
  cabecalho: {
    position: "absolute",
    top: 24,
    left: 40,
    right: 40,
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: CORES.divisoria,
    gap: 12,
  },
  cabecalhoLogo: {
    width: 56,
    height: 56,
    objectFit: "contain",
  },
  cabecalhoTextos: {
    flex: 1,
  },
  cabecalhoNomeClinica: {
    fontSize: 13,
    fontFamily: "Helvetica-Bold",
    color: CORES.textoPrimario,
  },
  cabecalhoLinha: {
    fontSize: 8.5,
    color: CORES.textoSecundario,
  },
  rodape: {
    position: "absolute",
    bottom: 20,
    left: 40,
    right: 40,
    borderTopWidth: 1,
    borderTopColor: CORES.divisoria,
    paddingTop: 6,
  },
  rodapeMarcaDagua: {
    fontSize: 7.5,
    color: CORES.marcaDagua,
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 2,
  },
  rodapeAssinatura: {
    fontSize: 8,
    color: CORES.textoSecundario,
    textAlign: "center",
  },
  rodapePagina: {
    fontSize: 7.5,
    color: CORES.textoFraco,
    textAlign: "center",
    marginTop: 2,
  },
  tituloSecao: {
    fontSize: 13,
    fontFamily: "Helvetica-Bold",
    color: CORES.marca,
    marginTop: 14,
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  tituloPaciente: {
    fontSize: 18,
    fontFamily: "Helvetica-Bold",
    marginBottom: 2,
  },
  subtituloPaciente: {
    fontSize: 9.5,
    color: CORES.textoSecundario,
    marginBottom: 10,
  },
  grid2: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  grid2Item: {
    width: "48%",
    marginBottom: 4,
  },
  campoRotulo: {
    fontSize: 7.5,
    color: CORES.textoFraco,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  campoValor: {
    fontSize: 10,
    color: CORES.textoPrimario,
  },
  placeholder: {
    fontSize: 9.5,
    fontStyle: "italic",
    color: CORES.textoFraco,
    paddingVertical: 4,
  },
  cardEvolucao: {
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: CORES.divisoria,
  },
  cardEvolucaoHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  cardEvolucaoData: {
    fontSize: 10,
    fontFamily: "Helvetica-Bold",
    color: CORES.textoPrimario,
  },
  cardEvolucaoFisio: {
    fontSize: 9,
    color: CORES.textoSecundario,
  },
  markdownH1: {
    fontSize: 13,
    fontFamily: "Helvetica-Bold",
    marginTop: 6,
    marginBottom: 3,
    color: CORES.textoPrimario,
  },
  markdownH2: {
    fontSize: 11.5,
    fontFamily: "Helvetica-Bold",
    marginTop: 5,
    marginBottom: 2,
    color: CORES.textoPrimario,
  },
  markdownH3: {
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    marginTop: 4,
    marginBottom: 2,
    color: CORES.textoPrimario,
  },
  markdownParagrafo: {
    fontSize: 10,
    marginBottom: 4,
    color: CORES.textoPrimario,
  },
  markdownNegrito: {
    fontFamily: "Helvetica-Bold",
  },
  markdownItalico: {
    fontFamily: "Helvetica-Oblique",
  },
  markdownCode: {
    fontFamily: "Courier",
    fontSize: 9,
    backgroundColor: CORES.fundoSutil,
    paddingHorizontal: 2,
  },
  markdownItemLista: {
    flexDirection: "row",
    marginBottom: 2,
  },
  markdownMarcador: {
    width: 14,
    fontSize: 10,
  },
  markdownConteudoItem: {
    flex: 1,
    fontSize: 10,
  },
  markdownCitacao: {
    borderLeftWidth: 2,
    borderLeftColor: CORES.divisoria,
    paddingLeft: 6,
    marginBottom: 4,
    fontStyle: "italic",
    color: CORES.textoSecundario,
  },
});
