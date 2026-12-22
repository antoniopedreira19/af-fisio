import React from "react";
import { Text, View } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/stylesheet";
import Markdown from "react-markdown";

import { estilos } from "./estilos";

function Linha({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: Style;
}) {
  return (
    <Text style={style} wrap>
      {children}
    </Text>
  );
}

function ItemLista({
  marcador,
  children,
}: {
  marcador: string;
  children: React.ReactNode;
}) {
  return (
    <View style={estilos.markdownItemLista}>
      <Text style={estilos.markdownMarcador}>{marcador}</Text>
      <Text style={estilos.markdownConteudoItem}>{children}</Text>
    </View>
  );
}

export function MarkdownParaPdf({ corpo }: { corpo: string }) {
  const corpoTrim = (corpo ?? "").trim();
  if (corpoTrim.length === 0) return null;

  return (
    <View>
      <Markdown
        skipHtml
        components={{
          h1: ({ children }) => (
            <Linha style={estilos.markdownH1}>{children}</Linha>
          ),
          h2: ({ children }) => (
            <Linha style={estilos.markdownH2}>{children}</Linha>
          ),
          h3: ({ children }) => (
            <Linha style={estilos.markdownH3}>{children}</Linha>
          ),
          h4: ({ children }) => (
            <Linha style={estilos.markdownH3}>{children}</Linha>
          ),
          h5: ({ children }) => (
            <Linha style={estilos.markdownH3}>{children}</Linha>
          ),
          h6: ({ children }) => (
            <Linha style={estilos.markdownH3}>{children}</Linha>
          ),
          p: ({ children }) => (
            <Linha style={estilos.markdownParagrafo}>{children}</Linha>
          ),
          strong: ({ children }) => (
            <Text style={estilos.markdownNegrito}>{children}</Text>
          ),
          b: ({ children }) => (
            <Text style={estilos.markdownNegrito}>{children}</Text>
          ),
          em: ({ children }) => (
            <Text style={estilos.markdownItalico}>{children}</Text>
          ),
          i: ({ children }) => (
            <Text style={estilos.markdownItalico}>{children}</Text>
          ),
          code: ({ children }) => (
            <Text style={estilos.markdownCode}>{children}</Text>
          ),
          pre: ({ children }) => (
            <View>
              <Text style={estilos.markdownCode}>{children}</Text>
            </View>
          ),
          blockquote: ({ children }) => (
            <View style={estilos.markdownCitacao}>{children}</View>
          ),
          a: ({ children }) => <Text>{children}</Text>,
          ul: ({ children }) => <View>{children}</View>,
          ol: ({ children, start }) => {
            const items = React.Children.toArray(children);
            const inicio = typeof start === "number" ? start : 1;
            return (
              <View>
                {items.map((child, i) => {
                  if (
                    React.isValidElement<{ children?: React.ReactNode }>(child)
                  ) {
                    return (
                      <ItemLista key={i} marcador={`${inicio + i}.`}>
                        {child.props.children}
                      </ItemLista>
                    );
                  }
                  return null;
                })}
              </View>
            );
          },
          li: ({ children }) => (
            <ItemLista marcador="•">{children}</ItemLista>
          ),
          hr: () => (
            <View
              style={{
                borderBottomWidth: 0.5,
                borderBottomColor: "#e5e7eb",
                marginVertical: 4,
              }}
            />
          ),
          br: () => <Text>{"\n"}</Text>,
        }}
      >
        {corpoTrim}
      </Markdown>
    </View>
  );
}
